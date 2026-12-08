(function installMassesTravels(payload) {
  const key = '__MASSES_TRAVELS_THEME__';
  const revision = 'sanctum-1';
  const root = document.documentElement;
  const existing = window[key];
  if (existing?.version === payload.version && existing.revision === revision && existing.root === root) {
    existing.configure(payload);
    return;
  }
  existing?.remove();

  const style = document.createElement('style');
  style.id = 'masses-travels-theme';
  style.textContent = payload.css;
  let config = payload;
  let queued = false;
  let removed = false;
  let hooks = {};

  // Markers and decorations written by one refresh. Anything the next refresh
  // does not write again is removed: React recycles nodes for other roles.
  let markers = new Map();
  let nextMarkers;
  const decorations = new Map();
  let wantedDecorations;

  const MORE = /^(?:展开显示|显示更多|收起|show (?:more|less)|see (?:more|all))/i;
  const NEW_CHAT_ANY = /^(?:新(?:聊天|对话|会话|任务)|new[ -]?(?:chat|thread|conversation|task))$/i;
  // Wheel-and-crosshair sigil under a halo, with two cobalt wing strokes.
  const MARK = '<svg viewBox="-12 -12 24 24" width="18" height="18" aria-hidden="true"><ellipse cx="0" cy="-9.6" rx="6.4" ry="1.7" fill="none" stroke="currentColor" stroke-width="1.1"/><circle r="6" fill="none" stroke="currentColor" stroke-width="1.3"/><circle r="1.8" fill="currentColor"/><path d="M0-10V9M-10 0H10M-4.2-4.2L4.2 4.2M4.2-4.2L-4.2 4.2" stroke="currentColor" stroke-width=".9"/><path d="M-11.5 7.4L-3.6 4.4M11.5 7.4L3.6 4.4M-10.4 10.2L-3.6 6.8M10.4 10.2L3.6 6.8" stroke="var(--mt-cobalt)" stroke-width="1.5"/></svg>';

  function setAttribute(element, name, value) {
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }

  function mark(element, name, value) {
    if (!element) return;
    setAttribute(element, name, value);
    if (!nextMarkers.has(element)) nextMarkers.set(element, new Map());
    nextMarkers.get(element).set(name, value);
  }

  function decorate(parent, kind, content, first = false) {
    if (!parent) return null;
    let entries = decorations.get(parent);
    if (!entries) { entries = new Map(); decorations.set(parent, entries); }
    let node = entries.get(kind);
    if (!node) {
      node = document.createElement('div');
      node.setAttribute('data-mt-decoration', kind);
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = content;
      entries.set(kind, node);
    }
    if (node.parentElement !== parent) { if (first) parent.prepend(node); else parent.append(node); }
    wantedDecorations.add(node);
    return node;
  }

  function visible(element) {
    return element.getClientRects().length > 0;
  }

  // A stable operation code for the open conversation, in the event's MT-n style.
  function operation(title) {
    let h = 2166136261;
    for (const c of title || '') { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const n = h % 14;
    return n < 10 ? `MT-${n + 1}` : `MT-ST-${n - 9}`;
  }

  function decorateChrome(found) {
    for (const menu of document.querySelectorAll('[role="menubar"]')) {
      const bar = menu.parentElement;
      if (!bar?.matches('[class*="ApplicationMenuTopBar_"],[class*="ApplicationMenuTopBar-"],[data-app-shell-frame][data-app-shell-application-menu-bar] > *')) continue;
      found.chrome = true;
      mark(bar, 'data-mt-chrome', 'true');
      decorate(bar, 'brand', `<i>${MARK}</i><strong>LATERANO</strong><em>众生行记</em>`, true);
      decorate(bar, 'project', 'THE MASSES’ TRAVELS · SIDESTORY · A JOURNEY TOWARDS THE LIGHT');
      decorate(bar, 'client', '<b>RECORD·06</b>Codex');
    }
  }

  // Empty pages can share the same header. Only pair a header with a visible
  // workspace that actually has conversation turns.
  function decorateThreadHeader(found, mains) {
    if (!mains.length) return;
    const selected = document.querySelector('[data-app-action-sidebar-thread-selected="true"]');
    const code = operation(selected?.getAttribute('data-app-action-sidebar-thread-title') || location.hash || location.pathname);
    for (const header of document.querySelectorAll('header[data-app-shell-titlebar]:is([data-app-shell-header-layout="thread-edge-scroll"],[data-app-shell-application-menu-bar])')) {
      const rect = header.getBoundingClientRect();
      if (!rect.width) continue;
      const page = header.closest('[data-app-shell-active-page]');
      const main = mains.find(element => {
        if (page) return element.closest('[data-app-shell-active-page]') === page;
        const r = element.getBoundingClientRect();
        return r.width && Math.abs(r.x - rect.x) < 8 && Math.abs(r.width - rect.width) < 8;
      });
      const content = main?.querySelector('[class*="_WorkspaceContent_"],[class*="WorkspaceContent-"]');
      const inset = content || main?.querySelector(':scope > div > [data-app-shell-main-content-layout]')?.parentElement;
      if (!inset) continue;
      found.channel = true;
      mark(header, 'data-mt-titlebar', 'true');
      mark(inset, 'data-mt-content', 'true');
      const band = decorate(header, 'channel', '<span><b>OPERATION</b><i></i><strong data-op></strong><em>行迹 · THE ROUTE</em></span><span>FAITH · ORDER · FREEDOM<span data-xy></span></span>');
      const op = band.querySelector('[data-op]');
      if (op.textContent !== code) {
        op.textContent = code;
        let h = 0; for (const c of code) h = (h * 31 + c.charCodeAt(0)) % 997;
        band.querySelector('[data-xy]').textContent = `X ${String(100 + h % 900).padStart(4, '0')} · Y ${String(100 + (h * 7) % 900).padStart(4, '0')}`;
      }
    }
  }

  function decorateSettings(groups) {
    for (const group of groups) {
      // Desktop omits data-settings-mobile-header; the settings group itself
      // identifies the real, opaque scrollport.
      mark(group.closest('.scrollbar-stable') || group.parentElement, 'data-mt-surface', 'settings');
      for (const heading of group.querySelectorAll('h1')) mark(heading, 'data-mt-heading', heading.textContent.trim());
    }
    // The page title sits in a header row above the settings group.
    if (groups.length) for (const heading of document.querySelectorAll('main [class*="headerRow-"] h1,main [class*="titleContent-"] h1')) mark(heading, 'data-mt-heading', heading.textContent.trim());
  }

  // Station artwork: 220 x 112 drawn 16px from the left and 18px from the
  // bottom of the conversation list. It is paint only, so the native list
  // keeps its full height. Shown at full strength only when the rows end
  // above it; otherwise it falls back to a faint watermark behind the rows.
  function stationRoom(scroll) {
    const box = scroll.getBoundingClientRect();
    if (scroll.scrollHeight > scroll.clientHeight + 1) return false;
    let bottom = box.top;
    const pending = [...scroll.children];
    while (pending.length) {
      const child = pending.pop();
      const r = child.getBoundingClientRect();
      if (r.height) bottom = Math.max(bottom, r.bottom);
      else if (getComputedStyle(child).display === 'contents') pending.push(...child.children);
    }
    const width = Math.min(220, box.width - 32);
    return box.bottom - bottom >= width * 112 / 220 + 34;
  }

  // The outer aside wraps both the application rail and the navigation. Only
  // the native launch entry is restyled (paint only), never a virtualized
  // conversation row, even one titled "New chat".
  function decorateLauncher(found) {
    for (const sidebar of document.querySelectorAll('aside.app-shell-left-panel')) {
      const native = '[data-codex-tab-conversation-drop-target] > button.sidebar-item,[data-sidebar-destination="new-chat"]';
      const action = [...sidebar.querySelectorAll(`${native},button.sidebar-item`)].find(element => {
        if (element.closest('[data-app-action-sidebar-scroll],[data-app-action-sidebar-thread-row],[data-app-navigation-rail]')) return false;
        return element.matches(native) || NEW_CHAT_ANY.test(element.textContent.trim());
      });
      if (action) { found.launcher = true; mark(action, 'data-mt-part', 'new-chat'); }
      // Section titles become numbered archive headings; "show more" rows
      // become quiet cobalt links. Paint only.
      let index = 0;
      for (const toggle of sidebar.querySelectorAll('[data-app-action-sidebar-section-toggle]')) mark(toggle, 'data-mt-section', String(++index).padStart(2, '0'));
      for (const more of sidebar.querySelectorAll('[data-app-action-sidebar-scroll] [role="listitem"] > button')) {
        if (MORE.test(more.textContent.trim())) mark(more, 'data-mt-part', 'more');
      }
      const scroll = sidebar.querySelector('[data-app-action-sidebar-scroll]');
      if (scroll && visible(scroll) && !sidebar.closest('[data-app-shell-sidebar-open="false"]')) mark(scroll, 'data-mt-station', stationRoom(scroll) ? 'full' : 'faint');
    }
  }

  function refresh() {
    queued = false;
    if (removed) return;
    if (!style.isConnected) (document.head || root).append(style);
    nextMarkers = new Map();
    wantedDecorations = new Set();
    const found = {chrome: false, channel: false, launcher: false, composer: false};

    const settingsGroups = [...document.querySelectorAll('[class~="group/settings"]')].filter(visible);
    const mains = [...document.querySelectorAll('main[data-app-shell-main-surface]')];
    for (const element of mains) mark(element, 'data-mt-surface', 'main');
    const threadMains = settingsGroups.length ? [] : mains.filter(main =>
      visible(main) && main.querySelector('[data-content-search-turn-key],[data-message-author-role]')
    );
    decorateChrome(found);
    decorateThreadHeader(found, threadMains);
    decorateSettings(settingsGroups);
    decorateLauncher(found);
    for (const editor of document.querySelectorAll('.ProseMirror')) {
      const composer = editor.closest('[data-composer-surface-variant],form,[data-composer-root]');
      if (composer) { found.composer = true; mark(composer, 'data-mt-composer', 'true'); }
    }

    for (const [element, names] of markers) {
      for (const name of names.keys()) if (!nextMarkers.get(element)?.has(name)) element.removeAttribute(name);
    }
    markers = nextMarkers;
    for (const [parent, entries] of decorations) {
      for (const [kind, node] of entries) if (!wantedDecorations.has(node)) { node.remove(); entries.delete(kind); }
      if (!entries.size) decorations.delete(parent);
    }

    // The dial animates only on the empty new-chat page. Thread and settings
    // pages show the still plate, which saves the per-frame repaint. The
    // system "reduce motion" request always wins.
    const route = settingsGroups.length ? 'settings' : threadMains.length ? 'thread' : 'chat';
    const reduced = root.getAttribute('data-reduced-motion') === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    setAttribute(root, 'data-mt-enabled', String(config.enabled));
    setAttribute(root, 'data-mt-route', route);
    setAttribute(root, 'data-mt-motion', config.motion && !reduced && route === 'chat' ? 'on' : 'off');
    hooks = found;
  }

  function schedule() {
    // A hidden window never runs animation frames; the timer keeps markers
    // current while the client starts minimised or behind other windows.
    if (!queued && !removed) {
      queued = true;
      const run = () => { if (queued) refresh(); };
      requestAnimationFrame(run); setTimeout(run, 250);
    }
  }

  function verify() {
    const settings = document.querySelector('[data-mt-surface="settings"]');
    const main = [...document.querySelectorAll('main[data-app-shell-main-surface]')].find(visible);
    // A hook is missing when its native anchor exists but no selector matched,
    // which usually means a client update renamed an internal class.
    const expected = {
      chrome: !!document.querySelector('[role="menubar"]'),
      channel: root.getAttribute('data-mt-route') === 'thread',
      // Settings replace the navigation list, so there is no launch entry.
      launcher: !!document.querySelector('aside.app-shell-left-panel') && root.getAttribute('data-mt-route') !== 'settings',
      composer: !!document.querySelector('.ProseMirror')
    };
    return {
      enabled: config.enabled,
      stylePresent: style.isConnected,
      route: root.getAttribute('data-mt-route'),
      motion: root.getAttribute('data-mt-motion'),
      settingsPainted: !!settings && getComputedStyle(settings).backgroundImage !== 'none',
      mainPresent: !!main,
      sidebarPresent: !!document.querySelector('aside.app-shell-left-panel'),
      composerPresent: expected.composer,
      design: 'sanctum',
      hooks: {...hooks},
      missingHooks: Object.keys(expected).filter(name => expected[name] && !hooks[name])
    };
  }

  function remove() {
    removed = true;
    domObserver.disconnect();
    window.removeEventListener('resize', schedule);
    style.remove();
    for (const [element, names] of markers) for (const name of names.keys()) element.removeAttribute(name);
    markers.clear();
    for (const entries of decorations.values()) for (const node of entries.values()) node.remove();
    decorations.clear();
    for (const name of ['data-mt-enabled', 'data-mt-route', 'data-mt-motion']) root.removeAttribute(name);
    delete window[key];
  }

  const domObserver = new MutationObserver(schedule);
  domObserver.observe(root, {
    childList: true, characterData: true, subtree: true, attributes: true,
    attributeFilter: ['data-app-shell-header-layout', 'data-content-search-turn-key', 'data-message-author-role', 'aria-label', 'data-sidebar-destination', 'data-codex-tab-conversation-drop-target', 'data-app-action-sidebar-thread-row', 'data-app-action-sidebar-thread-selected', 'data-app-action-sidebar-section-collapsed', 'data-app-shell-sidebar-open', 'data-composer-surface-variant', 'data-reduced-motion', 'data-theme']
  });
  window.addEventListener('resize', schedule);
  window[key] = {
    version: payload.version,
    revision,
    root,
    configure(next) { config = next; style.textContent = next.css; refresh(); },
    setEnabled(value) { config = {...config, enabled: value === true}; refresh(); },
    verify,
    remove
  };
  (document.head || root).append(style);
  refresh();
})
