// Reproductor de YouTube flotante: música mientras estudias, con controles y se puede mover u ocultar.
import { h, icon, toast } from './ui.js';

let box = null, player = null, apiP = null, autoHide = null;
const KEY = 'ytLast';
function loadApi() {
  if (window.YT?.Player) return Promise.resolve();
  return apiP ||= new Promise((res, rej) => {
    window.onYouTubeIframeAPIReady = res;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { apiP = null; rej(new Error('Sin internet para YouTube')); }; document.head.append(s);
  });
}
// acepta enlaces de video, de lista o de YouTube Music
function parse(url) {
  try {
    const u = new URL(url.trim());
    const list = u.searchParams.get('list');
    let v = u.searchParams.get('v');
    if (!v && /youtu\.be$/.test(u.hostname)) v = u.pathname.slice(1);
    if (!v && /\/shorts\/|\/embed\/|\/live\//.test(u.pathname)) v = u.pathname.split('/').filter(Boolean)[1];
    return v || list ? { v, list } : null;
  } catch { return null; }
}
const save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { } };
const last = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

// ---------- control por voz (lo usa Loona) ----------
// cmd: pausar | reproducir | siguiente | anterior | subir | bajar | silencio | adelantar | atrasar | cerrar | buscar
export async function control(cmd, arg) {
  if (cmd === 'buscar') return playSearch(arg);
  if (radio && ['pausar', 'cerrar', 'silencio'].includes(cmd)) { stopStream(); if (!box) return true; }
  if (!box || !player?.getPlayerState) {
    if (cmd === 'reproducir') { radio_ = true; seed = null; if (arg) playSearch(arg); else playNextTaste(); return true; }   // «pon música»: radio con tu estilo
    return false;
  }
  const v = () => player.getVolume?.() ?? 50;
  switch (cmd) {
    case 'pausar': player.pauseVideo(); break;
    case 'reproducir': player.playVideo(); break;
    case 'siguiente': if (radio_) { playNextTaste(); break; } player.nextVideo(); break;
    case 'anterior': player.previousVideo(); break;
    case 'subir': player.unMute(); if (base != null) base = Math.min(100, base + (+arg || 20)); else fade(Math.min(100, v() + (+arg || 20)), 300); break;
    case 'bajar': if (base != null) base = Math.max(0, base - (+arg || 20)); else fade(Math.max(0, v() - (+arg || 20)), 300); break;
    case 'silencio': player.mute(); break;
    case 'adelantar': player.seekTo(player.getCurrentTime() + (+arg || 15), true); break;
    case 'atrasar': player.seekTo(Math.max(0, player.getCurrentTime() - (+arg || 15)), true); break;
    case 'cerrar': box.querySelector('[aria-label="Cerrar la música"]')?.click(); break;
    case 'video': box.classList.remove('novideo', 'mini'); box.classList.add('vonly'); break;
    case 'botones': box.classList.remove('vonly', 'mini'); break;
    default: return false;
  }
  return true;
}
// bajar la música mientras Loona habla o te escucha: el volumen se desliza suave (sin cortes feos)
let base = null, fadeRaf = 0; const why = new Set();
function fade(to, ms = 450) {
  cancelAnimationFrame(fadeRaf);
  const from = player.getVolume?.() ?? to, t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms), e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;   // curva suave
    try { player.setVolume(Math.round(from + (to - from) * e)); } catch { }
    if (k < 1) fadeRaf = requestAnimationFrame(step);
  };
  fadeRaf = requestAnimationFrame(step);
}
// cuánto baja la música mientras Loona habla (lo ajustas en Ajustes → IA → Loona)
const duckLevel = () => { try { const v = localStorage.getItem('musicaDuck'); return v == null ? .45 : Math.min(1, Math.max(.05, +v / 100)); } catch { return .45; } };
// ¿hay música sonando? (Loona baja su voz para no sonar por encima)
export const musicOn = () => base != null || player?.getPlayerState?.() === 1;
export function duck(on, reason = 'x') {
  if (!player?.getVolume) return;
  if (on) {
    if (player.getPlayerState?.() !== 1 && base == null) return;
    why.add(reason);
    if (base == null) base = player.getVolume();
    fade(Math.max(3, Math.round(base * duckLevel())), 400);   // baja menos: la voz y la música quedan parejas, sin saltos estridentes
  } else {
    why.delete(reason);
    if (!why.size && base != null) { const b = base; base = null; setTimeout(() => { if (base == null && !why.size) fade(b, 900); }, 250); }
  }
}
// poner un video por id o enlace
export function playUrl(url, { videoOnly = false } = {}) {
  const p = parse(url); if (!p) return false; save(p);
  if (box && startRef) { box.hidden = false; box.classList.remove('mini', 'novideo'); startRef(p); }
  else openMusic(p);   // abre el reproductor y pone esta canción (una sola vez)
  if (videoOnly) setTimeout(() => { box?.classList.remove('novideo', 'mini'); box?.classList.add('vonly'); }, 400);
  return true;
}
let startRef = null;
// respaldo seguro: radio lofi por audio directo (si YouTube no carga o el navegador lo bloquea)
const STREAM = 'https://stream.zeno.fm/f3wvbbqmdg8uv';
let radio = null;
export function playStream() {
  try {
    radio?.pause(); radio = new Audio(STREAM); radio.loop = true; radio.volume = .5;
    return radio.play().then(() => { toast('Música para estudiar sonando', 1800); return true; }).catch(() => { toast('Toca la pantalla una vez y vuelve a pedirme música (el navegador lo pide).', 4000); return false; });
  } catch { return Promise.resolve(false); }
}
export function stopStream() { radio?.pause(); radio = null; }
// si Loona elige sola: algo del estilo de Eve
const TASTE = ['Chris Grey', 'Arctic Monkeys', 'The Neighbourhood', 'Cigarettes After Sex', 'The 1975', 'Lana Del Rey', 'Mazzy Star', 'Deftones', 'Billie Eilish', 'Chase Atlantic', 'Lord Huron', 'Hozier', 'Mitski', 'Beach House', 'The Weeknd'];
export const pickTaste = () => TASTE[Math.floor(Math.random() * TASTE.length)] + ' official audio';
// radio con tu estilo: al terminar una canción viene otra (Chris Grey, Arctic Monkeys…), sin repetir las últimas
let radio_ = false, seed = null, lastArtist = '';
const PK = 'ytPlayed';
const played = () => { try { return JSON.parse(localStorage.getItem(PK)) || []; } catch { return []; } };
const markPlayed = id => { const a = played().filter(x => x !== id); a.unshift(id); try { localStorage.setItem(PK, JSON.stringify(a.slice(0, 150))); } catch { } };
export async function playNextTaste() {
  const pool = TASTE.filter(a => a !== lastArtist);
  const artist = seed && Math.random() < .35 && seed !== lastArtist ? seed : pool[Math.floor(Math.random() * pool.length)];
  lastArtist = artist;
  const ids = await searchYT(artist + (Math.random() < .5 ? ' official audio' : ' song'));
  const seen = new Set(played());
  const fresh = ids.filter(id => !seen.has(id));
  const id = (fresh.length ? fresh : ids)[Math.floor(Math.random() * Math.min(4, (fresh.length ? fresh : ids).length))];
  if (!id) return playStream();
  cands = ids.filter(x => x !== id && !seen.has(x)).slice(0, 4); markPlayed(id);
  return playUrl('https://www.youtube.com/watch?v=' + id);
}
// ¿existe ese video? (oEmbed de YouTube, sin clave)
async function exists(id) {
  try { const c = new AbortController(); const t = setTimeout(() => c.abort(), 3500);
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { signal: c.signal }); clearTimeout(t);
    return r.ok; } catch { return null; }   // null = no se pudo comprobar
}
// buscar una canción en YouTube sin gastar Gemini: lo hace el servidor de la app (/api/yt).
// Si ese video no se deja poner aquí, prueba el siguiente resultado.
let cands = [];
export async function searchYT(q) {
  try {
    const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000);
    const r = await fetch('/api/yt?q=' + encodeURIComponent(q), { signal: c.signal, cache: 'no-store' }); clearTimeout(t);
    if (r.ok && /json/.test(r.headers.get('content-type') || '')) { const j = await r.json(); return (j.items || []).map(x => x.id).filter(id => /^[\w-]{11}$/.test(id)); }
  } catch (e) { console.warn('yt', e); }
  return [];
}
async function geminiIds(q) {   // respaldo: le pregunto a Gemini (puede fallar si está en su límite)
  try {
    const db = await import('./db.js'); const s = await db.settings(); if (!s.geminiKey) return [];
    const L = await import('./loona.js');
    const txt = await L.aiText(s, `Dame hasta 4 enlaces de YouTube (https://www.youtube.com/watch?v=XXXXXXXXXXX) del video oficial de: "${q}". Solo los enlaces, uno por línea.`, { fast: true });
    return [...new Set([...txt.matchAll(/(?:v=|youtu\.be\/)([\w-]{11})/g)].map(m => m[1]))];
  } catch { return []; }
}
async function playSearch(q) {
  if (!q) return false;
  radio_ = true; seed = TASTE.find(a => q.toLowerCase().includes(a.toLowerCase())) || null;   // después sigue con canciones de tu estilo
  let ids = await searchYT(q), checked = true;
  if (!ids.length) { ids = await geminiIds(q); checked = false; }
  for (let i = 0; i < Math.min(ids.length, 4); i++) {
    const ok = checked ? true : await exists(ids[i]);
    if (ok !== false) { cands = ids.slice(i + 1, i + 6); markPlayed(ids[i]); return playUrl('https://www.youtube.com/watch?v=' + ids[i]); }
  }
  toast('No encontré «' + q + '»; te pongo música para estudiar.', 3500);
  return playStream();
}

export function openMusic(first) {
  if (box) { box.hidden = false; box.classList.remove('mini'); if (first && startRef) startRef(first); return; }
  const titleEl = h('b', {}, 'Música');
  const vid = h('div', { class: 'yt-video' }, h('div', { id: 'yt-frame' }));
  const inp = h('input', { class: 'field', type: 'url', placeholder: 'Pega un enlace de YouTube (canción o lista)', 'aria-label': 'Enlace de YouTube' });
  const ICONS = ['prev', 'next', 'play', 'pause'];
  const btn = (ic, label, fn, cls = '') => h('button', { class: cls, 'aria-label': label, title: label, html: ICONS.includes(ic) ? icon(ic, 18) : `<span class="yt-t">${ic}</span>`, onclick: fn });
  const playBtn = btn('play', 'Reproducir o pausar', () => { if (!player?.getPlayerState) return; player.getPlayerState() === 1 ? player.pauseVideo() : player.playVideo(); }, 'big');
  const seek = d => player?.seekTo && player.seekTo(Math.max(0, player.getCurrentTime() + d), true);
  const vol = d => { if (!player?.setVolume) return; const v = Math.max(0, Math.min(100, player.getVolume() + d)); player.unMute(); player.setVolume(v); toast('Volumen ' + v, 900); };
  const ctrl = h('div', { class: 'yt-ctrl' },
    btn('prev', 'Canción anterior', () => player?.previousVideo?.()),
    btn('−10', 'Atrasar 10 segundos', () => seek(-10)), playBtn, btn('+10', 'Adelantar 10 segundos', () => seek(10)),
    btn('next', 'Siguiente canción', () => player?.nextVideo?.()),
    btn('🔉', 'Bajar volumen', () => vol(-10)), btn('🔊', 'Subir volumen', () => vol(10)));
  const go = () => {
    const p = parse(inp.value);
    if (!p) return toast('Ese enlace no es de YouTube. Copia el enlace desde Compartir → Copiar enlace.', 4000);
    cands = []; radio_ = false; save(p); start(p);
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  const src = h('div', { class: 'yt-src' }, inp, h('button', { class: 'chip', onclick: go }, 'Poner'),
    h('a', { class: 'chip', href: 'https://www.youtube.com/results?search_query=reggaeton+mix', target: '_blank', rel: 'noopener' }, 'Buscar'));
  const head = h('div', { class: 'yt-head' }, h('span', { html: icon('music', 18) }), titleEl,
    h('button', { class: 'icbtn', 'aria-label': 'Mostrar u ocultar el video', title: 'Mostrar u ocultar el video', html: icon('image', 18), onclick: () => box.classList.toggle('novideo') }),
    h('button', { class: 'icbtn', 'aria-label': 'Solo el video', title: 'Solo el video (oculta los botones)', html: icon('full', 18), onclick: () => onlyVideo(true) }),
    h('button', { class: 'icbtn', 'aria-label': 'Minimizar', title: 'Minimizar (la música sigue)', html: icon('minus', 18), onclick: () => box.classList.add('mini') }),
    h('button', { class: 'icbtn', 'aria-label': 'Cerrar la música', title: 'Cerrar la música', html: icon('close', 18), onclick: close }),
    h('button', { class: 'yt-mini-ic', 'aria-label': 'Abrir el reproductor', html: icon('music', 22), onclick: e => { e.stopPropagation(); box.classList.remove('mini'); } }));
  // modo "solo video": se ocultan todos los botones; queda una pestañita casi invisible para volver y para mover el video
  const back = h('button', { class: 'yt-back', 'aria-label': 'Mostrar los botones', title: 'Mostrar los botones', html: icon('music', 16) });
  const onlyVideo = on => { box.classList.toggle('vonly', on); box.classList.remove('novideo'); try { localStorage.setItem('ytOnly', on ? '1' : ''); } catch { } };
  // esquina para cambiar el tamaño (arrastrar); el tamaño se recuerda
  const grip = h('div', { class: 'yt-grip', 'aria-label': 'Cambiar tamaño', title: 'Arrastra para cambiar el tamaño' });
  box = h('div', { class: 'yt leather-strip', role: 'region', 'aria-label': 'Reproductor de música' }, head, vid, ctrl, src, back, grip);
  try { const w = +localStorage.getItem('ytW'); if (w) box.style.width = Math.min(w, innerWidth - 8) + 'px'; } catch { }
  let gs = null;
  grip.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); gs = { x: e.clientX, w: box.offsetWidth, l: box.offsetLeft }; grip.setPointerCapture(e.pointerId); box.style.left = gs.l + 'px'; box.style.right = 'auto'; vid.style.pointerEvents = 'none'; });
  grip.addEventListener('pointermove', e => { if (!gs) return; const w = Math.max(200, Math.min(innerWidth - 8, gs.w + e.clientX - gs.x)); box.style.width = w + 'px'; box.style.left = Math.max(4, Math.min(gs.l, innerWidth - 4 - w)) + 'px'; });
  const gEnd = () => { if (!gs) return; gs = null; vid.style.pointerEvents = ''; try { localStorage.setItem('ytW', box.offsetWidth); } catch { } };
  grip.addEventListener('pointerup', gEnd); grip.addEventListener('pointercancel', gEnd);
  // la pestañita: un toque vuelve a mostrar los botones; arrastrar mueve el video
  let bst = null;
  back.addEventListener('pointerdown', e => { bst = { x: e.clientX, y: e.clientY, l: box.offsetLeft, t: box.offsetTop, m: false }; back.setPointerCapture(e.pointerId); });
  back.addEventListener('pointermove', e => { if (!bst) return; const dx = e.clientX - bst.x, dy = e.clientY - bst.y; if (!bst.m && Math.hypot(dx, dy) < 6) return; bst.m = true;
    Object.assign(box.style, { left: Math.max(4, Math.min(innerWidth - box.offsetWidth - 4, bst.l + dx)) + 'px', top: Math.max(4, Math.min(innerHeight - 60, bst.t + dy)) + 'px', right: 'auto' }); });
  back.addEventListener('pointerup', () => { const moved = bst?.m; bst = null; if (!moved) onlyVideo(false); });
  document.body.append(box);
  try { if (localStorage.getItem('ytOnly') === '1') box.classList.add('vonly'); } catch { }
  // los botones se esconden solos 4 s después de que empieza a sonar; al pasar el mouse (o tocar la notita) vuelven
  let idleT = 0; const playing = () => player?.getPlayerState?.() === 1;
  const arm = () => { clearTimeout(idleT); idleT = setTimeout(() => { if (box && playing() && !box.matches(':focus-within') && !box.classList.contains('mini')) box.classList.add('vonly'); }, 4000); };
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && box.classList.contains('vonly') && !localStorage.getItem('ytOnly')) box.classList.remove('vonly'); arm(); });
  box.addEventListener('pointerdown', arm);
  autoHide = arm;
  // arrastrar desde la cabecera
  let st = null;
  head.addEventListener('pointerdown', e => { if (e.target.closest('button') && !box.classList.contains('mini')) return; st = { x: e.clientX, y: e.clientY, l: box.offsetLeft, t: box.offsetTop, m: false }; head.setPointerCapture(e.pointerId); });
  head.addEventListener('pointermove', e => { if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (!st.m && Math.hypot(dx, dy) < 6) return; st.m = true;
    Object.assign(box.style, { left: Math.max(4, Math.min(innerWidth - box.offsetWidth - 4, st.l + dx)) + 'px', top: Math.max(4, Math.min(innerHeight - 60, st.t + dy)) + 'px', right: 'auto' }); });
  head.addEventListener('pointerup', e => { if (st?.m) { e.stopPropagation(); head.dataset.moved = 1; setTimeout(() => delete head.dataset.moved, 60); } st = null; });
  head.addEventListener('click', e => { if (head.dataset.moved) e.stopImmediatePropagation(); }, true);

  async function start(p) {
    try { await loadApi(); } catch (e) { return toast(e.message); }
    const opts = { playerVars: { playsinline: 1, rel: 0, modestbranding: 1, ...(p.list ? { listType: 'playlist', list: p.list } : {}) },
      events: { onError: () => { if (cands.length) { const n = cands.shift(); save({ v: n }); player.loadVideoById(n); ensureSound(); return; } toast('Ese video no se puede reproducir aquí. Prueba otro enlace.', 3500); }, onStateChange: ev => { if (ev.data === 0 && radio_ && !p.list) { playNextTaste(); return; } if (ev.data === 1) autoHide?.(); playBtn.innerHTML = icon(ev.data === 1 ? 'pause' : 'play', 20); const t = player.getVideoData?.().title; if (t) titleEl.textContent = t; } } };
    if (player?.loadVideoById) { if (p.list) player.loadPlaylist({ list: p.list, listType: 'playlist', index: 0 }); else player.loadVideoById(p.v); ensureSound(); return; }
    player = new YT.Player('yt-frame', { ...opts, videoId: p.v || undefined, height: '100%', width: '100%' });
    player.addEventListener?.('onReady', () => { ensureSound(); });
  }
  // que suene de verdad: volumen audible y, si el navegador bloquea el audio automático, lo arranca y avisa
  function ensureSound() {
    stopStream();
    try { player.unMute(); if ((player.getVolume?.() ?? 100) < 40 && base == null) player.setVolume(70); player.playVideo(); } catch { }
    setTimeout(() => {
      if (!player?.getPlayerState) return;
      if (player.getPlayerState() !== 1) {
        try { player.mute(); player.playVideo(); setTimeout(() => { try { player.unMute(); } catch { } }, 600); } catch { }
        setTimeout(() => { if (player?.getPlayerState?.() !== 1) { box?.classList.remove('vonly', 'mini'); toast('YouTube no arrancó; pongo música para estudiar mientras tanto. Toca ▶ si quieres el video.', 4500); playStream(); } }, 4000);
      }
    }, 1500);
  }
  startRef = start;
  const l = first || last(); if (l) start(l); else inp.focus();
  function close() { player?.destroy?.(); player = null; box.remove(); box = null; startRef = null; }
}
