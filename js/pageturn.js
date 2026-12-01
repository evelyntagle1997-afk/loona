// Libro de verdad: cuando pasas de página (en el cuaderno o en el PDF) una hoja de papel gira sobre la página,
// con curvatura, sombra y brillo, como al pasar una hoja de un libro. Solo efecto visual: no cambia nada.
const lite = () => document.documentElement.classList.contains('lite') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export function attachPageTurn(scroller, pageSel) {
  if (!scroller || scroller._pt) return; scroller._pt = 1;
  let cur = -1, t = 0, busy = false;
  const current = () => {
    const pages = [...scroller.querySelectorAll(pageSel)]; if (!pages.length) return -1;
    const r0 = scroller.getBoundingClientRect(), mid = r0.top + r0.height * .45;
    let best = -1, bd = 1e9;
    pages.forEach((p, i) => { const r = p.getBoundingClientRect(); const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid)); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const flip = (dir, side = false) => {
    if (busy || lite()) return; busy = true;
    const host = scroller.parentElement; const r = scroller.getBoundingClientRect(), hr = host.getBoundingClientRect();
    const sheet = document.createElement('div');
    sheet.className = 'pt-sheet ' + (side ? 'side ' : '') + (dir > 0 ? 'fwd' : 'back');
    Object.assign(sheet.style, { left: (r.left - hr.left) + 'px', top: (r.top - hr.top) + 'px', width: r.width + 'px', height: r.height + 'px' });
    sheet.innerHTML = '<i class="pt-face"></i><i class="pt-shade"></i>';
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.append(sheet);
    setTimeout(() => { sheet.remove(); busy = false; }, 720);
  };
  let sideTurn = 0;
  scroller.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => { const c = current(); if (c < 0) return; if (cur >= 0 && c !== cur && Date.now() > sideTurn) flip(c > cur ? 1 : -1); cur = c; }, 90);
  }, { passive: true });
  // como un libro: deslizar de lado a lado (dedo, o dos dedos en el touchpad) pasa a la página siguiente o anterior
  const go = dir => {
    const pages = [...scroller.querySelectorAll(pageSel)]; const c = current(); const to = pages[c + dir];
    if (!to) return;
    sideTurn = Date.now() + 900; flip(dir, true);
    const sr = scroller.getBoundingClientRect(), r = to.getBoundingClientRect();
    scroller.scrollTo({ top: scroller.scrollTop + (r.top - sr.top) - 8, behavior: 'instant' });
    cur = c + dir;
  };
  const canSwipe = () => { const root = scroller.closest('[data-tool]'); if (!root || root.classList.contains('locked')) return false; return root.classList.contains('pen-only') || ['hand', 'select'].includes(root.dataset.tool); };
  let sx = 0, sy = 0, st = 0, sid = null;
  scroller.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !canSwipe()) { sid = null; return; } sid = e.pointerId; sx = e.clientX; sy = e.clientY; st = Date.now(); }, { capture: true, passive: true });
  const end = e => {
    if (e.pointerId !== sid) return; sid = null;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Date.now() - st < 700 && Math.abs(dx) > 70 && Math.abs(dx) > 2.2 * Math.abs(dy) && scroller.scrollWidth <= scroller.clientWidth + 4) go(dx < 0 ? 1 : -1);
  };
  scroller.addEventListener('pointerup', end, { capture: true, passive: true });
  let wx = 0, wt = 0;
  scroller.addEventListener('wheel', e => {
    if (e.ctrlKey || Math.abs(e.deltaX) < 2 * Math.abs(e.deltaY) || scroller.scrollWidth > scroller.clientWidth + 4) return;
    if (Date.now() - wt > 400) wx = 0; wt = Date.now(); wx += e.deltaX;
    if (Math.abs(wx) > 120 && Date.now() > sideTurn) { go(wx > 0 ? 1 : -1); wx = 0; }
  }, { passive: true });
  setTimeout(() => { cur = current(); }, 600);
}
