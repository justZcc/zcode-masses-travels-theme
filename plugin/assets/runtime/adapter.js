/* ZCode 宿主适配器：把 Codex 主题期望的钩子打到 ZCode 的真实 DOM 上。
   主题文件（theme.css / renderer.js）保持原样，这里只补宿主差异。

   性能原则：
   - 只对「侧栏 / header / 输入框 / 设置页」子树的变化做重算，滚动时主区里的
     hidden/style/进度条 class 变化一律忽略；
   - sync 内部不做 getBoundingClientRect/getClientRects，避免强制同步布局；
   - 主区只在出现新的助手消息时补标记，不再全文档扫 <p>。 */
(function () {
  const KEY = '__ZCODE_MT_ADAPTER__'
  const root = document.documentElement
  const ZMT = window.__ZMT || {}
  const qa = (sel, el = document) => Array.from(el.querySelectorAll(sel))
  const set = (el, k, v) => {
    if (el && el.getAttribute(k) !== v) el.setAttribute(k, v)
  }
  const unset = (el, k) => {
    if (el && el.hasAttribute(k)) el.removeAttribute(k)
  }
  const cls = (el, c) => {
    if (el && !el.classList.contains(c)) el.classList.add(c)
  }

  if (window[KEY] && window[KEY].observer) window[KEY].observer.disconnect()

  // 主题总开关关闭时不要再改 DOM：品牌、chrome、rail 都不应残留。
  if (ZMT.enabled === false) {
    window[KEY] = {
      sync() {},
      schedule() {},
      observer: null,
      stats: { syncs: 0, skipped: true },
    }
    return
  }

  const stats = { syncs: 0, invalidations: 0, syncMsMax: 0, syncMsLast: 0, mainRuns: 0, roleWrites: 0, regions: { sidebar: 0, header: 0, settings: 0, composer: 0, main: 0, full: 0 } }
  const dirty = { sidebar: true, header: true, main: true, composer: true, settings: true, full: true }
  const REGION_SIDEBAR = 'aside[data-testid="sidebar"]'
  const REGION_HEADER = 'header[data-testid="workspace-header"]'
  const REGION_COMPOSER = '[data-testid="v4-composer"]'
  const REGION_SETTINGS = '[data-testid="settings-page"]'
  const OWN_NODES = '#zmt-chrome,[data-zmt-brand],[data-composer-utility-rail]'
  const TURN_SELECTOR = '[data-testid^="v4-row-"], [data-testid^="chat-assistant-history-content-"], [data-testid^="chat-user-history-content-"], [data-testid^="user-message"]'
  const GREETING_SELECTOR = '[class*="v4-draft-greeting-font-size"]'
  const ROUTE_SELECTOR = TURN_SELECTOR + ', ' + GREETING_SELECTOR

  function syncTheme() {
    const dark = root.classList.contains('theme-zai-dark') || root.classList.contains('dark')
    set(root, 'data-theme', dark ? 'dark' : 'light')
  }

  function sidebar() {
    const side = document.querySelector(REGION_SIDEBAR)
    if (!side) return
    cls(side, 'app-shell-left-panel')
    const panel = side.parentElement
    if (panel && panel.tagName === 'ASIDE') cls(panel, 'app-shell-left-panel')

    const nav = side.querySelector('[data-testid="sidebar-primary-navigation"]')
    set(nav, 'data-sidebar-navigation-root', 'true')

    const newBtn = side.querySelector('[data-testid="task-new-button"]')
    if (newBtn) {
      set(newBtn, 'data-sidebar-destination', 'new-chat')
      cls(newBtn, 'sidebar-item')
    }

    const list = side.querySelector('[data-testid="sidebar-task-list-region"]')
    set(list, 'data-app-action-sidebar-scroll', 'true')

    for (const toggle of qa('div[class*="ml-2"][class*="h-7"] > button[aria-expanded]', side)) {
      set(toggle, 'data-app-action-sidebar-section-toggle', 'true')
    }

    // 项目视图的项目行 → 项目节点（六边形）
    for (const row of qa('[data-testid="virtual-project-row"]', side)) {
      const toggle = row.querySelector('[data-testid="virtual-project-toggle"]')
      set(row, 'data-app-action-sidebar-project-row', 'true')
      if (toggle) {
        set(row, 'aria-expanded', toggle.getAttribute('aria-expanded') || 'false')
        set(toggle.querySelector('span'), 'data-sidebar-project-drop-zone', 'project-icon')
        const label = [...toggle.querySelectorAll('span')].find((s) => s.textContent.trim() && !s.querySelector('svg'))
        set(label, 'data-marquee-content', 'true')
      }
    }

    // 分组视图的组头 → 分区大标题（§ 编号 + 横线 + 中文衬线）
    for (const group of qa('[data-testid="task-group-menu"]', side)) {
      unset(group, 'data-app-action-sidebar-project-row')
      unset(group.querySelector('[data-sidebar-project-drop-zone]'), 'data-sidebar-project-drop-zone')
      set(group, 'data-app-action-sidebar-section-toggle', 'true')
      set(group, 'aria-expanded', 'true')
      // 组名是 flex-1 里的那个 button（文本节点直接在 button 上，没有 span）
      const title = group.querySelector(':scope > div > button')
      set(title, 'data-mt-grouptitle', 'true')
    }

    // 任务行在两种视图里标签不同（li / div 都有），按 testid 统一处理
    for (const row of qa('[data-testid^="task-item-"]', side)) {
      set(row, 'data-app-action-sidebar-thread-row', 'true')
      const selected =
        row.classList.contains('bg-selected') ||
        row.getAttribute('data-state') === 'open' ||
        row.getAttribute('aria-selected') === 'true' ||
        row.getAttribute('aria-current') === 'page'
      set(row, 'data-app-action-sidebar-thread-selected', selected ? 'true' : 'false')
      const title = row.querySelector('[data-task-title-copy="original"]')
      if (title) set(row, 'data-app-action-sidebar-thread-title', title.textContent.trim())
    }

    // 侧栏顶部补上 ZCode 品牌（Codex 原版这里是 "Codex"）
    const strip = [...side.children].find((c) => c.className && String(c.className).includes('h-12'))
    if (strip && !strip.querySelector('[data-zmt-brand]')) {
      const brand = document.createElement('div')
      brand.setAttribute('data-zmt-brand', 'true')
      brand.textContent = 'ZCode'
      strip.appendChild(brand)
    }
  }

  // 全宽 chrome：Codex 原版是窗口最上面一条 36px 的条，
  // 下面是侧栏/标题行。ZCode 没有这条，自己补一条并接管原生左上角按钮与窗口按钮。
  function chrome() {
    let bar = document.getElementById('zmt-chrome')
    if (!bar) {
      bar = document.createElement('div')
      bar.id = 'zmt-chrome'
      document.body.appendChild(bar)
    }
    set(document.body, 'data-app-shell-frame', 'true')
    set(document.body, 'data-app-shell-application-menu-bar', 'true')

    // 主题靠 menubar 找 chrome 条；这里只留一个隐藏锚点，不再显示"文件/编辑/视图/帮助"
    if (!bar.querySelector('#zmt-drag')) {
      const drag = document.createElement('div')
      drag.id = 'zmt-drag'
      bar.appendChild(drag)
    }
    if (!bar.querySelector('[role="menubar"]')) {
      const menu = document.createElement('div')
      menu.setAttribute('role', 'menubar')
      menu.setAttribute('data-zc-mt-bar', 'true')
      menu.style.cssText = 'display:none;'
      bar.appendChild(menu)
    }

    // 原生左上角与窗口按钮不移动 DOM，交给 overrides.css 用 position:fixed 贴到 chrome 上；
    // React 重渲染时不会因为节点被搬走而删掉它们。

    // 标题行只做 titlebar，不再承担 chrome
    const header = document.querySelector(REGION_HEADER)
    if (header) {
      set(header, 'data-app-shell-titlebar', 'true')
      set(header, 'data-app-shell-application-menu-bar', 'true')
    }
    for (const s of qa('section[data-workspace-conversation-frame]')) {
      unset(s, 'data-app-shell-frame')
      unset(s, 'data-app-shell-application-menu-bar')
    }
    // 原生有两份窗口按钮（header 内 / 主框架）；只固定 header 那份，避免设置页双份错位。
    for (const ctl of qa('[data-testid="desktop-window-controls"]')) {
      set(ctl, 'data-zmt-window-controls', ctl.closest(REGION_HEADER) ? 'header' : 'frame')
    }

    // Codex → ZCode（主题的 client 装饰是 renderer 生成的，这里改文字）
    for (const client of qa('[data-mt-decoration="client"]')) {
      if (client.textContent.includes('Codex')) {
        const b = client.querySelector('b')
        client.innerHTML = (b ? b.outerHTML : '<b>RECORD·06</b>') + 'ZCode'
      }
    }
  }

  function main() {
    for (const m of qa('main')) set(m, 'data-app-shell-main-surface', 'default')
    for (const m of qa('main[data-app-shell-main-surface]')) {
      const layer = m.querySelector(':scope > div') || m
      cls(layer, '_WorkspaceContent_')
      set(layer, 'data-app-shell-main-content-layout', 'true')
      // renderer 靠 main 里存在 data-message-author-role 判断 route；逐条消息上的
      // 属性会被 React 重渲染剥掉，这里在稳定的内容层上放一个角色标记。
      // 新聊天页有问候语，会话页没有。只量问候语一个元素（不扫上千个虚拟化 turn），
      // 避免进入长会话时 getClientRects 把主线程锁死。
      const greetingEl = m.querySelector(GREETING_SELECTOR)
      const hasGreeting = !!greetingEl && greetingEl.getClientRects().length > 0
      const hasTurn = !hasGreeting && !!m.querySelector(TURN_SELECTOR)
      if (hasTurn) set(layer, 'data-message-author-role', 'assistant')
      else unset(layer, 'data-message-author-role')
    }
    // 只找问候语这一种 <p>，不再遍历正文所有段落
    for (const p of qa('main [class*="v4-draft-greeting-font-size"]')) cls(p, 'heading-xl')
    // 真正的 Markdown 容器是 v4-row 里的 space-y-4/whitespace-normal 包装层；
    // 标题、段落都在这里，不在 chat-assistant-history-content 那个折叠头上。
    // role 已放在稳定的内容层上；逐条消息写 data-message-author-role 会触发
    // renderer 观察器，滚动时被 React 剥掉再补会形成长任务，这里不再写。
    for (const el of qa('main [data-testid^="v4-row-"] [class*="space-y-4"][class*="whitespace-normal"]')) {
      cls(el, 'MarkdownRoot-zc')
    }
  }

  // 新聊天问候：文案和定位都挂在 ZCode 原生问候 <p> 上（CSS 用 ::after 覆写），
  // 这样它天然跟随页面出现/消失，不依赖 JS 异步创建或移除覆盖层。
  function greeting() {
    const p = document.querySelector('main p[class*="v4-draft-greeting-font-size"]')
    if (!p) return
    const main = document.querySelector('main[data-app-shell-main-surface]')
    if (!main) return
    const r = main.getBoundingClientRect()
    // 主题 chat 路由的星盘背景：background-size:min(820px, 100% - 96px)，position:center 46%
    const img = Math.min(820, Math.max(0, r.width - 96))
    const cx = Math.round(r.left + r.width / 2)
    const cy = Math.round(r.top + (r.height - img) * 0.46 + img / 2 - img * 0.05)
    if (p._zmtX !== cx) {
      p.style.setProperty('--zmt-greet-x', cx + 'px')
      p._zmtX = cx
    }
    if (p._zmtY !== cy) {
      p.style.setProperty('--zmt-greet-y', cy + 'px')
      p._zmtY = cy
    }
    // 清掉旧版本注入的覆盖层
    document.getElementById('zmt-greeting')?.remove()
  }

  // 新聊天页：原版是问候居中、输入区贴底；ZCode 原生把输入区居中，会挡住星盘。
  function chatLayout() {
    const region = document.querySelector(REGION_COMPOSER)
    if (!region) return
    let dock = region
    for (let i = 0; i < 5 && dock; i++) {
      const c = String(dock.className || '')
      if (c.includes('pointer-events-none') && c.includes('justify-center')) break
      dock = dock.parentElement
    }
    if (!dock || !String(dock.className || '').includes('pointer-events-none')) return
    set(dock, 'data-zmt-composer-dock', 'true')
    const col = dock.parentElement
    if (col) set(col, 'data-zmt-chat-col', 'true')
  }

  function composer() {
    const region = document.querySelector(REGION_COMPOSER)
    if (!region) return
    set(region, 'data-composer-surface-variant', 'default')
    // 主题的 renderer 会在 React 重渲染后清掉这个标记；适配器自己钉住，
    // 否则输入框会退回原生 16px 圆角，和 rail 之间看起来是断开的。
    set(region, 'data-mt-composer', 'true')
    const input = region.querySelector('[data-testid="v4-composer-input"]')
    if (input) cls(input, 'ProseMirror')
    const surface = region.querySelector('.chat-composer-input-surface')
    if (!surface) return

    // 真正可见的白色面板是内层 rounded-2xl 容器；外层只是定位壳。
    const inner = surface.querySelector('div.rounded-2xl') || surface
    unset(surface, 'data-composer-body')
    set(inner, 'data-composer-body', 'true')

    // 项目按钮搬走后，外层顶部那条行会留下空隙。这里不量尺寸（避免强制布局）：
    // 只有在「没有其他子节点、也没有文字」时才收掉；内容出现时恢复。
    const topRow = surface.firstElementChild
    if (topRow && topRow !== inner) {
      const others = [...topRow.children].filter((k) => k.getAttribute('data-testid') !== 'composer-edit-project')
      const empty = others.length === 0 && !topRow.textContent.trim()
      topRow.style.display = empty ? 'none' : ''
    }

    const parent = surface.parentElement
    if (parent && !parent.querySelector(':scope > [data-composer-utility-rail]')) {
      const rail = document.createElement('div')
      rail.setAttribute('data-composer-utility-rail', '')
      rail.style.cssText = 'position:relative;'
      parent.insertBefore(rail, surface)
    }
    const rail = parent?.querySelector(':scope > [data-composer-utility-rail]')
    if (!rail) return

    // React 重渲染会生成新的项目按钮；只保留 DOM 里最新的那个，旧的隐藏。
    const rows = []
    for (const trigger of qa('[data-testid="composer-workspace-trigger"]', region)) {
      let row = trigger
      while (row && row.parentElement && !String(row.className || '').includes('group/workspace-chip')) row = row.parentElement
      row = row || trigger
      if (!rows.includes(row)) rows.push(row)
    }
    const live = rows[rows.length - 1]
    for (const row of rows) row.style.display = row === live ? '' : 'none'
    if (live && live.parentElement !== rail) rail.append(live)
  }

  function settings() {
    const page = document.querySelector(REGION_SETTINGS)
    if (!page) return
    const active = page.getAttribute('data-active-section') || ''
    for (const b of qa('[data-settings-section-nav]', page)) {
      const slug = b.getAttribute('data-settings-section-nav')
      set(b, 'data-settings-panel-slug', slug)
      if (slug === active) set(b, 'aria-current', 'page')
      else unset(b, 'aria-current')
    }
    for (const c of [...page.children]) {
      if (c.tagName === 'ASIDE') continue
      c.classList.remove('group/settings')
    }
    const section = [...page.children].find((c) => c.tagName === 'SECTION')
    const main = section?.querySelector('main')
    if (!main) return
    cls(main, 'scrollbar-stable')
    const wrapper = main.querySelector(':scope > div') || main
    cls(wrapper, 'group/settings')
    const title = [...wrapper.children].find(
      (el) => el.tagName === 'DIV' && el.textContent.trim().length > 0 && el.textContent.trim().length <= 12,
    )
    if (title) set(title, 'data-mt-heading', title.textContent.trim())
  }

  function regionOf(node) {
    const el = node && node.nodeType === 1 ? node : node?.parentElement
    if (!el || !el.closest) return null
    if (el.closest(OWN_NODES)) return 'own'
    if (el.closest(REGION_SIDEBAR)) return 'sidebar'
    if (el.closest(REGION_HEADER)) return 'header'
    if (el.closest(REGION_SETTINGS)) return 'settings'
    if (el.closest(REGION_COMPOSER)) return 'composer'
    return null
  }

  function addedAssistant(nodes) {
    for (const n of nodes) {
      if (n.nodeType !== 1) continue
      if (n.matches?.('[data-testid^="chat-assistant-history-content-"]')) return true
      if (n.querySelector?.('[data-testid^="chat-assistant-history-content-"]')) return true
    }
    return false
  }

  function containsMain(nodes) {
    for (const n of nodes) {
      if (n.nodeType !== 1) continue
      if (n.matches?.('main')) return true
      if (n.querySelector?.('main')) return true
    }
    return false
  }

  function turnsTouched(nodes) {
    for (const n of nodes) {
      if (n.nodeType !== 1) continue
      if (n.matches?.(ROUTE_SELECTOR)) return true
      if (n.querySelector?.(ROUTE_SELECTOR)) return true
    }
    return false
  }

  let scheduled = false
  function schedule() {
    if (scheduled) return
    scheduled = true
    const run = () => {
      if (!scheduled) return
      scheduled = false
      try {
        sync()
      } catch (err) {
        console.error('[zcode-mt-adapter]', err)
      }
    }
    requestAnimationFrame(run)
    setTimeout(run, 180)
  }

  function invalidate(records) {
    let any = false
    for (const r of records) {
      if (r.type === 'attributes') {
        const name = r.attributeName
        if (name === 'data-mt-route' || name === 'data-theme' || name === 'data-mt-enabled') {
          dirty.full = true
          stats.regions.full++
          any = true
          continue
        }
        // 只关心会影响主题标记的 class / 展开态 / 设置页当前分区
        if (name !== 'class' && name !== 'aria-expanded' && name !== 'data-active-section') continue
      }
      const region = regionOf(r.target)
      if (!region) {
        if (r.type === 'childList' && (containsMain(r.addedNodes) || addedAssistant(r.addedNodes) || turnsTouched(r.addedNodes) || turnsTouched(r.removedNodes))) {
          dirty.main = true
          stats.regions.main++
          any = true
        }
        continue
      }
      if (region === 'own') continue
      if (region === 'sidebar') { dirty.sidebar = true; stats.regions.sidebar++ }
      else if (region === 'header') { dirty.header = true; stats.regions.header++ }
      else if (region === 'settings') { dirty.settings = true; stats.regions.settings++ }
      else if (region === 'composer') { dirty.composer = true; stats.regions.composer++ }
      else if (r.type === 'childList' && (containsMain(r.addedNodes) || addedAssistant(r.addedNodes) || turnsTouched(r.addedNodes) || turnsTouched(r.removedNodes))) { dirty.main = true; stats.regions.main++ }
      any = true
    }
    if (any) {
      stats.invalidations++
      schedule()
    }
  }

  function sync(force = false) {
    const t0 = performance.now()
    stats.syncs++
    const all = force || dirty.full
    if (all || dirty.main) stats.mainRuns++
    syncTheme()
    if (all || dirty.sidebar) sidebar()
    if (all || dirty.header) chrome()
    if (all || dirty.main) main()
    if (all || dirty.composer) composer()
    if (all || dirty.header || dirty.composer) chatLayout()
    if (all || dirty.main || dirty.sidebar || dirty.header) greeting()
    if (all || dirty.settings) settings()
    dirty.sidebar = dirty.header = dirty.main = dirty.composer = dirty.settings = dirty.full = false
    stats.syncMsLast = Math.round((performance.now() - t0) * 10) / 10
    stats.syncMsMax = Math.max(stats.syncMsMax, stats.syncMsLast)
  }

  const observer = new MutationObserver(invalidate)
  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'aria-expanded', 'data-active-section', 'data-mt-route', 'data-theme', 'data-mt-enabled'],
  })
  window.addEventListener('resize', () => { dirty.full = true; schedule() })
  sync(true)
  window[KEY] = { sync, schedule, observer, stats }
})()
