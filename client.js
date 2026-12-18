// Review overlay: click any element to comment; comments show as bubbles pinned where they were left.
// Theme via --rv-* custom properties on :root. Loaded by boot.js.

const STYLE = `
.rv-hover, .rv-target { outline: 2px dashed var(--rv-focus, #f5b400) !important; outline-offset: 2px; cursor: crosshair; }
.rv-target { outline-style: solid !important; }
.rv-layer { position: absolute; inset: 0 auto auto 0; z-index: var(--rv-z, 2147483000); }
.rv-ui { font: 400 14px/1.35 var(--rv-font, system-ui, sans-serif); color: var(--rv-fg, #f7f7f7); background: var(--rv-bg, #1d2433); box-shadow: 0 8px 28px #0006; }
.rv-ui button { padding: 4px 12px; border: 0; border-radius: 999px; font: inherit; color: var(--rv-on-accent, #111); background: var(--rv-accent, #f5b400); cursor: pointer; }
.rv-ui .rv-quiet { color: inherit; background: none; }
.rv-ui .rv-quiet:hover { background: var(--rv-hover, #ffffff1f); }
.rv-bar { position: fixed; inset: auto 16px 16px auto; z-index: var(--rv-z, 2147483000); display: flex; gap: 12px; align-items: center; max-width: calc(100vw - 32px); padding: 8px 12px; border-radius: 12px; }
.rv-ui.rv-pin { position: absolute; width: 2rem; height: 2rem; padding: 0; font-weight: 600; border: 2px solid var(--rv-on-accent, #111); border-radius: 999px 999px 999px 0; translate: 0 -100%; }
.rv-pin:hover { scale: 1.1; }
.rv-pop { position: absolute; width: 300px; max-width: calc(100vw - 16px); padding: 12px; border-radius: 12px; box-sizing: border-box; }
form.rv-pop { display: grid; gap: 8px; }
.rv-pop p { margin: 4px 0 0; white-space: pre-wrap; }
.rv-pop small { opacity: 0.75; }
.rv-pop textarea, .rv-pop input { padding: 8px; border: 0; border-radius: 4px; font: inherit; color: var(--rv-field-fg, #111); background: var(--rv-field-bg, #fff); }
form.rv-pop div { display: flex; gap: 8px; justify-content: flex-end; }
.rv-ui .rv-icon { display: grid; place-items: center; width: 2.25rem; height: 2.25rem; padding: 0; }
.rv-icon svg { width: 1.15rem; height: 1.15rem; fill: none; stroke: currentColor; stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
`;

const ICONS = { check: 'M20 6 9 17l-5-5', x: 'M18 6 6 18M6 6l12 12' };

// Readable, querySelector-valid CSS path, anchored at the nearest id
function describe(el) {
  const parts = [];
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.id) return [`#${CSS.escape(n.id)}`, ...parts].join(' > ');
    const cls = [...n.classList].filter((c) => !c.startsWith('rv-')).slice(0, 2);
    const same = n.parentElement ? [...n.parentElement.children].filter((s) => s.tagName === n.tagName) : [];
    const nth = same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : '';
    parts.unshift(n.tagName.toLowerCase() + cls.map((c) => `.${CSS.escape(c)}`).join('') + nth);
  }
  return ['body', ...parts].join(' > ');
}

function find(selector) {
  try {
    const el = document.querySelector(selector);
    return el?.getClientRects().length ? el : null; // hidden at this breakpoint or tab
  } catch {
    return null;
  }
}

// Component file:line; Astro adds these attributes in dev only
function source(el) {
  const s = el.closest('[data-astro-source-file]')?.dataset;
  return s ? `${s.astroSourceFile}:${s.astroSourceLoc}` : '';
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
}

/** Shows the overlay; returns stop(), which removes it. Exit calls onExit. */
export function start({ key, prefix, endpoint = '/api/feedback/', onExit }) {
  const NAME_KEY = `${prefix}-reviewer`;
  const off = new AbortController();
  const signal = off.signal;
  const style = h('style', { textContent: STYLE });
  document.head.append(style);
  const api = (init) =>
    fetch(`${endpoint}?page=${encodeURIComponent(location.pathname)}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...(key && { 'x-review-key': key }) },
    });
  const ui = (n) => n instanceof Element && !!n.closest('.rv-ui');
  let hovered = null;

  // Pins and popovers live in document coordinates so they scroll with the page
  const layer = h('div', { className: 'rv-layer' });
  const status = h('span');
  const showName = () => (status.textContent = `Commenting as ${localStorage.getItem(NAME_KEY) ?? '…'}. Click anything. Alt to use the site.`);
  const exit = h('button', { type: 'button', textContent: 'Exit', onclick: onExit });
  const bar = h('div', { className: 'rv-ui rv-bar' }, status, exit);
  document.body.append(layer, bar);
  showName();

  // Popover (new comment form or comment card) placed at a page point, kept inside the viewport
  function popover(el, pageX, pageY, target) {
    closePopover();
    el.classList.add('rv-ui', 'rv-pop');
    el.style.left = `${Math.max(scrollX + 8, Math.min(pageX, scrollX + innerWidth - 316))}px`;
    el.style.top = `${pageY + 8}px`;
    target.classList.add('rv-target');
    el.dataset.target = describe(target);
    layer.append(el);
  }
  function closePopover() {
    const open = layer.querySelector('.rv-pop');
    if (open) find(open.dataset.target)?.classList.remove('rv-target');
    open?.remove();
    return !!open;
  }

  const pins = [];
  const point = (c, t) => {
    const r = t.getBoundingClientRect();
    return [r.left + scrollX + (c.x ?? 1) * r.width, r.top + scrollY + (c.y ?? 0) * r.height];
  };
  function layout() {
    for (const { c, el } of pins) {
      const t = find(c.target);
      el.hidden = !t;
      if (!t) continue;
      const [x, y] = point(c, t);
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
    }
  }
  function addPin(c) {
    const el = h('button', { type: 'button', className: 'rv-ui rv-pin', textContent: (c.reviewer || '?')[0].toUpperCase(), title: `#${c.id} ${c.reviewer}` });
    el.onclick = () => {
      const t = find(c.target);
      if (!t) return;
      const [x, y] = point(c, t);
      const when = new Date(c.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
      popover(h('div', {}, h('strong', {}, c.reviewer || 'Anonymous'), h('small', {}, ` · #${c.id} · ${when}`), h('p', {}, c.note)), x, y, t);
    };
    layer.append(el);
    pins.push({ c, el });
    layout();
  }

  api()
    .then((r) => (r.ok ? r.json() : []))
    .then((cs) => cs.forEach(addPin));
  let queued = 0;
  const relayout = () => (queued ||= requestAnimationFrame(() => ((queued = 0), layout())));
  const resized = new ResizeObserver(relayout);
  resized.observe(document.body);
  const toggled = new MutationObserver(relayout); // tabs show and hide targets
  toggled.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', relayout, { signal });
  addEventListener('load', relayout, { signal });
  document.addEventListener('transitionend', relayout, { signal }); // reveal animations move targets

  document.addEventListener('mouseover', (e) => {
    hovered?.classList.remove('rv-hover');
    hovered = e.altKey || ui(e.target) ? null : e.target;
    hovered?.classList.add('rv-hover');
  }, { signal });

  document.addEventListener(
    'click',
    (e) => {
      if (e.altKey || ui(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      // Like Canva/Notion: a click outside an open popover only dismisses it
      if (!closePopover()) compose(e.target, e.pageX, e.pageY);
    },
    { capture: true, signal },
  );

  function compose(target, pageX, pageY) {
    target.classList.remove('rv-hover');
    const r = target.getBoundingClientRect();
    const x = (pageX - scrollX - r.left) / r.width;
    const y = (pageY - scrollY - r.top) / r.height;
    const note = h('textarea', { rows: 3, placeholder: 'Add a comment', required: true });
    // Name is asked once, then remembered in this browser
    const name = localStorage.getItem(NAME_KEY) ? null : h('input', { placeholder: 'Your name', required: true });
    const save = h('button', { type: 'submit', className: 'rv-icon', title: 'Comment (⌘/Ctrl+Enter)', ariaLabel: 'Comment' }, icon('check'));
    const cancel = h('button', { type: 'button', className: 'rv-icon rv-quiet', title: 'Cancel (Esc)', ariaLabel: 'Cancel', onclick: closePopover }, icon('x'));
    const form = h('form', {}, note, ...(name ? [name] : []), h('div', {}, cancel, save));
    form.onkeydown = (e) => {
      if (e.key === 'Escape') closePopover();
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) form.requestSubmit();
    };

    form.onsubmit = async (e) => {
      e.preventDefault();
      save.disabled = true;
      if (name) localStorage.setItem(NAME_KEY, name.value.trim());
      showName();
      const res = await api({
        method: 'POST',
        body: JSON.stringify({
          page: location.pathname,
          target: describe(target),
          snippet: target.innerText?.trim().replace(/\s+/g, ' ').slice(0, 120),
          source: source(target),
          viewport: `${innerWidth}x${innerHeight}`,
          reviewer: localStorage.getItem(NAME_KEY),
          note: note.value,
          x,
          y,
        }),
      }).catch(() => null);
      if (!res?.ok) {
        status.textContent = `Not saved: ${res ? await res.text() : 'network error'}`;
        save.disabled = false;
        return;
      }
      closePopover();
      addPin(await res.json());
    };
    popover(form, pageX, pageY, target);
    note.focus();
  }

  return () => {
    off.abort();
    resized.disconnect();
    toggled.disconnect();
    cancelAnimationFrame(queued);
    closePopover();
    hovered?.classList.remove('rv-hover');
    for (const el of [style, layer, bar]) el.remove();
  };
}
