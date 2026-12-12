import { readTags } from './metadata.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const norm = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fmt = value => {
  const n = Math.max(0, Math.floor(Number(value) || 0)), seconds = String(n % 60).padStart(2, '0');
  return n >= 3600 ? Math.floor(n / 3600) + ':' + String(Math.floor(n / 60) % 60).padStart(2, '0') + ':' + seconds : Math.floor(n / 60) + ':' + seconds;
};
const store = {
  get(key, fallback) { try { const s = localStorage.getItem(key); return s == null ? fallback : JSON.parse(s); } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
};
let toastTimer;
function toast(message, duration = 3200) {
  $('#toast').textContent = message; $('#toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('#toast').classList.remove('show'), duration);
}
const paths = {
  play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  plus: 'M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z',
  next: 'M5 5v14l10-7zm11 0h3v14h-3z', previous: 'M19 5v14L9 12zM5 5h3v14H5z',
  more: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z', down: 'M5.4 7.6 12 14.2l6.6-6.6L20 9l-8 8-8-8z',
  close: 'm6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z',
  search: 'M10 3a7 7 0 1 0 4.9 12L21 21l1-1-6-6A7 7 0 0 0 10 3m0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10',
  songs: 'M10 3v12.2A4.5 4.5 0 1 0 13 19V7h7V3z',
  albums: 'M4 4h16v16H4zm8 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10m0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4',
  lists: 'M3 5h14v2H3zm0 5h14v2H3zm0 5h9v2H3zm15-2v3h-3v2h3v3h2v-3h3v-2h-3v-3z',
  settings: 'M3 5h10v2H3zm14 0h4v2h-4zM13 3h4v6h-4zM3 11h4v2H3zm8 0h10v2H11zM7 9h4v6H7zM3 17h10v2H3zm14 0h4v2h-4zm-4-2h4v6h-4z',
  shuffle: 'M16 3h5v5l-2-2-4.5 4.5-1.4-1.4L17.6 4.6zM3 5h3l12 12 2-2v6h-6l2.5-2.5L5.2 7H3zm0 12h3l3-3 1.4 1.4L6.8 19H3z',
  repeat: 'm17 2 4 4-4 4V7H6v5H4V7a2 2 0 0 1 2-2h11zM7 22l-4-4 4-4v3h11v-5h2v5a2 2 0 0 1-2 2H7z',
  heart: 'M12 21 3.5 13C-2 7.5 6 0 12 6c6-6 14 1.5 8.5 7z',
  queue: 'M3 5h18v2H3zm0 5h18v2H3zm0 5h10v2H3zm14-1v7l6-3.5z',
  remove: 'M5 5h14v2H5zm2 4h10v12H7zm3-7h4v2h-4z',
  up: 'm5.4 16.4 6.6-6.6 6.6 6.6L20 15l-8-8-8 8z',
  clock: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2m0 2a8 8 0 1 1-8 8 8 8 0 0 1 8-8m-1 3h2v4.6l3.6 2.1-1 1.7-4.6-2.7z',
  download: 'M11 3h2v10l3.5-3.5 1.4 1.4-5.9 5.9-5.9-5.9 1.4-1.4L11 13zm-6 15h14v3H5z',
  upload: 'M11 21h2V11l3.5 3.5 1.4-1.4L12 7.2l-5.9 5.9 1.4 1.4L11 11zM5 3h14v3H5z',
  drag: 'M8 5h8v2H8zm0 6h8v2H8zm0 6h8v2H8z',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${paths[name] || paths.songs}"/></svg>`;
$$('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
function iconButton(name, label, handler) {
  const b = document.createElement('button'); b.className = 'icon-btn'; b.innerHTML = icon(name);
  b.setAttribute('aria-label', label); b.title = label; b.onclick = handler; return b;
}

// Keep the original database and records intact. No schema migration or audio re-analysis.
const db = (() => {
  let connection;
  const open = () => connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('cem-dj-movil', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('songs', { keyPath: 'id' });
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); connection = null; }; resolve(request.result); };
    request.onerror = () => { connection = null; reject(request.error); };
    request.onblocked = () => toast('Cierra las otras ventanas de CEM Música para abrir la biblioteca.', 6000);
  });
  async function transaction(mode, action) {
    const database = await open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction('songs', mode), request = action(tx.objectStore('songs'));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error || request.error);
    });
  }
  return { all: () => transaction('readonly', s => s.getAll()), put: record => transaction('readwrite', s => s.put(record)), del: id => transaction('readwrite', s => s.delete(id)) };
})();
const songs = new Map(), arts = new Map(), deletingIds = new Set();
const savedLists = store.get('cem.lists', []);
let lists = Array.isArray(savedLists) ? savedLists.filter(l => l && typeof l.id === 'string' && Array.isArray(l.ids)) : [];
const savedFavorites = store.get('cem.favorites', []);
const favorites = new Set(Array.isArray(savedFavorites) ? savedFavorites : []);
const settings = Object.assign({ sort: 'title', shuffle: false, repeat: 'off' }, store.get('cem.player', {}));
if (!['title', 'artist', 'recent'].includes(settings.sort)) settings.sort = 'title';
if (!['off', 'all', 'one'].includes(settings.repeat)) settings.repeat = 'off';
let currentView = 'songs', openAlbum = null, openList = null, importing = false;
let sleep = Object.assign({ mode: 'off', deadline: 0 }, store.get('cem.sleep', {}));
if (!['off', 'track', 'timer'].includes(sleep.mode) || sleep.mode === 'timer' && (!Number.isFinite(+sleep.deadline) || +sleep.deadline <= Date.now())) sleep = { mode: 'off', deadline: 0 };
const favoriteListId = '__cem_favorites';
function artUrl(song) {
  if (!song?.cover || !(song.cover instanceof Blob)) return 'logo.jpg';
  if (!arts.has(song.id)) arts.set(song.id, URL.createObjectURL(song.cover));
  return arts.get(song.id);
}
function image(song, className = 'cover') {
  const img = document.createElement('img'); img.className = className; img.alt = ''; img.loading = 'lazy'; img.src = artUrl(song);
  img.onerror = () => { img.onerror = null; img.src = 'logo.jpg'; }; return img;
}
const saveLists = () => { if (!store.set('cem.lists', lists)) toast('No se pudo guardar la lista. Revisa el espacio libre.'); };
const saveSettings = () => store.set('cem.player', settings);

// One persistent native element: no AudioContext, visibility handoff, silent audio or wake lock.
// Audio and MediaSession remain independent of rendering/animation and screen visibility.
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
const audio = $('#audio');
audio.setAttribute('webkit-playsinline', '');
const androidMedia = typeof window.CEMAndroid?.syncMedia === 'function' ? window.CEMAndroid : null;
const browserMedia = androidMedia ? null : navigator.mediaSession;
let audioUrl = null, playRequest = 0, pendingSeek = 0, lastSessionSave = 0;
const failedIds = new Set();
function shuffled(ids) {
  const result = ids.slice();
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]]; }
  return result;
}
const validIds = ids => [...new Set(ids)].filter(id => songs.has(id));
const player = {
  audio, queue: [], base: [], index: -1, currentId: null, shuffle: !!settings.shuffle, repeat: settings.repeat,
  get song() { return songs.get(this.currentId); },
  playIds(ids, startId) {
    this.base = validIds(ids); if (!this.base.length) { toast('Agrega canciones para reproducir.'); return; }
    const first = this.base.includes(startId) ? startId : this.base[0];
    this.queue = this.shuffle ? [first, ...shuffled(this.base.filter(id => id !== first))] : this.base.slice();
    failedIds.clear(); this.load(this.queue.indexOf(first), true);
  },
  load(index, autoplay = true, position = 0) {
    const song = songs.get(this.queue[index]); if (!song) return;
    this.index = index; this.currentId = song.id; ++playRequest;
    audio.pause(); const previousUrl = audioUrl;
    audioUrl = URL.createObjectURL(song.blob); pendingSeek = Math.max(0, +position || 0);
    audio.src = audioUrl; audio.load();
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    onSongChange(); saveSession();
    if (autoplay) this.play();
  },
  play() {
    if (!this.song) { this.playIds(filteredSongs().map(s => s.id)); return; }
    if (audio.ended) audio.currentTime = 0;
    const request = playRequest;
    const result = audio.play();
    if (result?.catch) result.catch(error => {
      if (request !== playRequest || error.name === 'AbortError' || error.name === 'NotSupportedError') return;
      onPlayState(); toast(error.name === 'NotAllowedError' ? 'Toca Reproducir para continuar el audio.' : 'No se pudo iniciar el audio. Intenta reproducir otra vez.');
    });
  },
  toggle() { if (audio.paused) this.play(); else audio.pause(); },
  next(automatic = false) {
    if (!this.queue.length) return;
    if (automatic && this.repeat === 'one') { audio.currentTime = 0; this.play(); return; }
    const nextIndex = this.index + 1;
    if (nextIndex < this.queue.length) this.load(nextIndex);
    else if (this.repeat === 'all') this.load(0);
    else { audio.pause(); onPlayState(); saveSession(); if (!automatic) toast('Llegaste al final de la cola.'); }
  },
  previous() {
    if (!this.song) return;
    if (audio.currentTime > 3 || this.index === 0 && this.repeat !== 'all') { audio.currentTime = 0; this.play(); }
    else this.load(this.index > 0 ? this.index - 1 : this.queue.length - 1);
  },
  setShuffle(on) {
    this.shuffle = !!on; settings.shuffle = this.shuffle;
    if (this.currentId) {
      this.queue = this.shuffle ? [this.currentId, ...shuffled(this.base.filter(id => id !== this.currentId))] : this.base.slice();
      this.index = this.queue.indexOf(this.currentId);
    }
    saveSettings(); syncModes(); saveSession();
  },
  setRepeat(mode) { this.repeat = ['off', 'all', 'one'].includes(mode) ? mode : 'off'; settings.repeat = this.repeat; saveSettings(); syncModes(); saveSession(); },
  seek(seconds) { if (Number.isFinite(audio.duration) && audio.duration > 0) { audio.currentTime = clamp(seconds, 0, audio.duration); updateProgress(); saveSession(); } },
  enqueue(id, next = false) {
    if (!songs.has(id)) return;
    if (!this.currentId) { this.base = [id]; this.queue = [id]; this.load(0, false); }
    else {
      // One occurrence per queue keeps shuffle/session identity unambiguous.
      if (id === this.currentId) { toast('Esta canción ya está sonando.'); return; }
      this.queue = this.queue.filter(i => i !== id); this.index = this.queue.indexOf(this.currentId);
      if (next) this.queue.splice(this.index + 1, 0, id); else this.queue.push(id);
      this.base = this.base.filter(i => i !== id);
      if (next) this.base.splice(this.base.indexOf(this.currentId) + 1, 0, id); else this.base.push(id);
      syncModes(); saveSession();
    }
    toast(next ? 'Se reproducirá a continuación.' : 'Agregada a la cola.');
  },
};
let sleepTimeout = 0;
function sleepText() {
  if (sleep.mode === 'track') return 'Al terminar';
  if (sleep.mode === 'timer') return Math.max(1, Math.ceil((sleep.deadline - Date.now()) / 60000)) + ' min';
  return 'Temporizador';
}
function updateSleepUi() {
  const label = sleepText();
  $('#sleepLabel').textContent = label;
  $('#sleepOpen').classList.toggle('on', sleep.mode !== 'off');
  $('#sleepSettings').classList.toggle('on', sleep.mode !== 'off');
  $('#sleepSettings').innerHTML = icon('clock') + (sleep.mode === 'off' ? 'Temporizador' : 'Temporizador · ' + label);
}
function scheduleSleep() {
  clearTimeout(sleepTimeout); sleepTimeout = 0;
  if (sleep.mode === 'timer') {
    const remaining = sleep.deadline - Date.now();
    if (remaining <= 0) { finishSleep(); return; }
    sleepTimeout = setTimeout(() => finishSleep(), Math.min(remaining, 2147483647));
  }
  store.set('cem.sleep', sleep); updateSleepUi();
}
function setSleep(mode, minutes = 0) {
  sleep = mode === 'track' ? { mode: 'track', deadline: 0 } : mode === 'timer' ? { mode: 'timer', deadline: Date.now() + minutes * 60000 } : { mode: 'off', deadline: 0 };
  scheduleSleep();
  toast(sleep.mode === 'off' ? 'Temporizador desactivado.' : sleep.mode === 'track' ? 'La música se detendrá al terminar esta canción.' : 'La música se detendrá en ' + minutes + ' minutos.');
}
function finishSleep() {
  if (sleep.mode === 'off') return;
  clearTimeout(sleepTimeout); sleepTimeout = 0; sleep = { mode: 'off', deadline: 0 }; store.set('cem.sleep', sleep);
  audio.pause(); updateSleepUi(); saveSession(); toast('Temporizador finalizado. Música en pausa.', 4500);
}
async function showSleepMenu() {
  const choice = await menu('Temporizador', [
    { label: sleep.mode === 'off' ? 'Desactivado ✓' : 'Desactivar', value: 'off', icon: 'close' },
    { label: sleep.mode === 'track' ? 'Al terminar la canción ✓' : 'Al terminar la canción', value: 'track', icon: 'songs' },
    ...[15, 30, 60].map(minutes => ({ label: sleep.mode === 'timer' && Math.abs(sleep.deadline - Date.now() - minutes * 60000) < 60000 ? minutes + ' minutos ✓' : minutes + ' minutos', value: String(minutes), icon: 'clock' })),
  ], sleep.mode === 'off' ? 'La música se pausará automáticamente.' : 'Activo: ' + sleepText());
  if (!choice) return;
  if (choice === 'off' || choice === 'track') setSleep(choice); else setSleep('timer', +choice);
}
audio.addEventListener('ended', () => { if (sleep.mode === 'track') finishSleep(); else player.next(true); });
for (const event of ['play', 'pause', 'playing']) audio.addEventListener(event, onPlayState);
audio.addEventListener('loadedmetadata', () => {
  if (pendingSeek) { audio.currentTime = Math.min(pendingSeek, Math.max(0, audio.duration - .1)); pendingSeek = 0; }
  const s = player.song;
  if (s && !deletingIds.has(s.id) && Number.isFinite(audio.duration) && audio.duration > 0 && Math.abs((s.dur || 0) - audio.duration) > .3) {
    s.dur = audio.duration; db.put({ ...s }).catch(() => {});
    $$('.song-row').forEach(row => { if (row.dataset.id === s.id) $('.song-duration', row).textContent = fmt(s.dur); });
  }
  updateProgress(); setPositionState();
});
audio.addEventListener('timeupdate', () => { if (sleep.mode === 'timer' && Date.now() >= sleep.deadline) finishSleep(); updateProgress(); if (Date.now() - lastSessionSave > 2000) saveSession(); });
audio.addEventListener('seeked', setPositionState);
audio.addEventListener('error', () => {
  const id = player.currentId; if (!id || !audio.error) return;
  failedIds.add(id);
  toast('No se puede reproducir «' + (player.song?.title || '') + '». Comprueba el formato del archivo.', 5000);
  const candidates = player.queue.map((candidate, i) => ({ candidate, i })).filter(x => !failedIds.has(x.candidate));
  const next = candidates.find(x => x.i > player.index) || (player.repeat === 'all' ? candidates[0] : null);
  if (next) player.load(next.i); else { audio.pause(); onPlayState(); }
});
function saveSession() {
  if (!player.currentId) return;
  lastSessionSave = Date.now();
  store.set('cem.player.session', { id: player.currentId, queue: player.queue, base: player.base, time: Math.round((pendingSeek || audio.currentTime || 0) * 1000) / 1000, wasPlaying: !audio.paused, savedAt: Date.now() });
  if (currentView === 'settings') renderResumeInfo();
}
function restoreSession() {
  let session = store.get('cem.player.session', null);
  if (!session) {
    const old = store.get('cem.session', null);
    const selectedDeck = old?.decks?.[old.xf > .5 ? 1 : 0];
    const deck = selectedDeck?.id ? selectedDeck : old?.decks?.find(d => d?.id);
    if (deck?.id) session = { id: deck.id, queue: deck.queue || [deck.id], time: deck.t };
  }
  if (!session || !songs.has(session.id)) return;
  player.base = validIds(Array.isArray(session.base) ? session.base : Array.isArray(session.queue) ? session.queue : [session.id]);
  if (!player.base.includes(session.id)) player.base.unshift(session.id);
  player.queue = validIds(Array.isArray(session.queue) ? session.queue : player.base);
  if (!player.queue.includes(session.id)) player.queue.unshift(session.id);
  player.load(player.queue.indexOf(session.id), false, session.time);
}
window.addEventListener('pagehide', saveSession);
window.addEventListener('beforeunload', saveSession);
window.addEventListener('beforeunload', saveSession);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveSession();
  else { updateProgress(); onPlayState(); }
  // Never pause or recreate the audio element here: locking the phone is not a stop command.
});

// Prevent the browser's pull-to-refresh gesture from reloading the player and cutting the audio.
// Normal upward/downward scrolling remains available whenever the active view can scroll.
let pullStartY = 0, pullStartedAtTop = false;
function activeScrollTop() {
  if (sheet.open) return sheet.scrollTop;
  if (!$('#np').hidden) return $('#np').scrollTop;
  return window.scrollY || document.documentElement.scrollTop || 0;
}
document.addEventListener('touchstart', event => {
  if (event.touches.length !== 1) { pullStartedAtTop = false; return; }
  pullStartY = event.touches[0].clientY;
  pullStartedAtTop = activeScrollTop() <= 0;
}, { passive: true });
document.addEventListener('touchmove', event => {
  if (pullStartedAtTop && event.touches.length === 1 && event.touches[0].clientY > pullStartY + 6) event.preventDefault();
}, { passive: false });
document.addEventListener('touchend', () => { pullStartedAtTop = false; }, { passive: true });
document.addEventListener('touchcancel', () => { pullStartedAtTop = false; }, { passive: true });
function availableSkipIndex(step) {
  if (!player.song || player.queue.length < 2) return -1;
  const index = player.index + step;
  if (index >= 0 && index < player.queue.length) return index;
  if (player.repeat === 'all') return (index + player.queue.length) % player.queue.length;
  return -1;
}
function skipFromSystem(step) {
  const index = availableSkipIndex(step);
  if (index !== -1) player.load(index, !audio.paused && !audio.ended);
}
function syncNativeMediaPlayback() {
  if (!androidMedia) return;
  const song = player.song;
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  try {
    androidMedia.syncMedia(JSON.stringify({
      active: !!song, playing: !!song && !audio.paused && !audio.ended,
      title: song?.title || '', artist: song?.artist || 'CEM SALTO', album: song?.album || '',
      previous: availableSkipIndex(-1) !== -1, next: availableSkipIndex(1) !== -1,
      duration: Math.round(duration * 1000),
      position: Math.round(clamp(audio.currentTime || 0, 0, duration) * 1000)
    }));
  } catch {}
}
function setPositionState() {
  syncNativeMediaPlayback();
  if (!browserMedia?.setPositionState) return;
  try {
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) browserMedia.setPositionState();
    else browserMedia.setPositionState({ duration: audio.duration, playbackRate: 1, position: clamp(audio.currentTime, 0, audio.duration) });
  } catch {}
}
function setMediaSession() {
  const song = player.song;
  if (browserMedia && window.MediaMetadata) {
    try { browserMedia.metadata = song ? new MediaMetadata({ title: song.title, artist: song.artist || 'Centro Evangélico Mundial · Salto', album: song.album || 'CEM Música', artwork: [{ src: new URL(artUrl(song), location.href).href }] }) : null; } catch {}
  }
  setPositionState();
}
const systemMediaCommands = {
  play: () => { if (player.song) player.play(); },
  pause: () => audio.pause(),
  stop: () => { audio.pause(); player.seek(0); },
  previoustrack: () => skipFromSystem(-1),
  nexttrack: () => skipFromSystem(1),
  seekto: ({ seekTime }) => { if (Number.isFinite(seekTime)) player.seek(seekTime); }
};
function setBrowserMediaAction(action, handler) {
  if (!browserMedia) return;
  try { browserMedia.setActionHandler(action, handler); } catch {}
}
for (const action of ['play', 'pause', 'stop', 'seekto']) setBrowserMediaAction(action, systemMediaCommands[action]);
function syncSystemSkipActions() {
  setBrowserMediaAction('previoustrack', availableSkipIndex(-1) === -1 ? null : systemMediaCommands.previoustrack);
  setBrowserMediaAction('nexttrack', availableSkipIndex(1) === -1 ? null : systemMediaCommands.nexttrack);
  syncNativeMediaPlayback();
}
if (androidMedia) window.CEMMediaController = {
  refresh: syncNativeMediaPlayback,
  command(action, positionMs) {
    if (Object.hasOwn(systemMediaCommands, action)) systemMediaCommands[action]({ seekTime: positionMs / 1000 });
  }
};
function onPlayState() {
  const playing = !!player.currentId && !audio.paused && !audio.ended;
  for (const id of ['miniPlay', 'npPlay']) { $('#' + id).innerHTML = icon(playing ? 'pause' : 'play'); $('#' + id).setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir'); }
  if (browserMedia) { try { browserMedia.playbackState = player.currentId ? playing ? 'playing' : 'paused' : 'none'; } catch {} }
  syncNativeMediaPlayback();
  markCurrent(); saveSession();
}
function onSongChange() {
  const s = player.song; $('#mini').hidden = !s; document.body.classList.toggle('has-player', !!s);
  if (!s) { syncSystemSkipActions(); onPlayState(); setMediaSession(); return; }
  for (const id of ['miniTitle', 'npTitle']) $('#' + id).textContent = s.title;
  for (const id of ['miniArtist', 'npArtist']) $('#' + id).textContent = s.artist || 'Artista desconocido';
  for (const id of ['miniArt', 'npArt']) { const img = $('#' + id); img.src = artUrl(s); img.onerror = () => { img.onerror = null; img.src = 'logo.jpg'; }; }
  $('#npArt').alt = 'Carátula de ' + s.title;
  updateProgress(); syncModes(); onPlayState(); setMediaSession();
}
let seeking = false;
function updateProgress() {
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : player.song?.dur || 0;
  const time = pendingSeek || audio.currentTime || 0, ratio = duration ? clamp(time / duration, 0, 1) : 0;
  if (!seeking) $('#seek').value = Math.round(ratio * 1000);
  $('#seek').disabled = !duration; $('#seek').setAttribute('aria-valuetext', fmt(time) + ' de ' + fmt(duration));
  $('#miniProgress').style.width = ratio * 100 + '%'; $('#seek').style.setProperty('--progress', ratio * 100 + '%'); $('#currentTime').textContent = fmt(time); $('#totalTime').textContent = fmt(duration);
}
$('#seek').oninput = event => {
  seeking = true; const duration = Number.isFinite(audio.duration) ? audio.duration : player.song?.dur || 0;
  $('#currentTime').textContent = fmt(duration * event.target.value / 1000); $('#seek').style.setProperty('--progress', event.target.value / 10 + '%');
};
$('#seek').onchange = event => { seeking = false; player.seek(audio.duration * event.target.value / 1000); };
$('#seek').addEventListener('pointercancel', () => { seeking = false; updateProgress(); });
function syncModes() {
  $('#npShuffle').classList.toggle('on', player.shuffle); $('#npShuffle').setAttribute('aria-pressed', String(player.shuffle));
  $('#npShuffle').setAttribute('aria-label', player.shuffle ? 'Desactivar aleatorio' : 'Activar aleatorio');
  $('#npRepeat').classList.toggle('on', player.repeat !== 'off');
  $('#npRepeat').innerHTML = icon('repeat') + (player.repeat === 'one' ? '<span class="repeat-one">1</span>' : '');
  $('#npRepeat').setAttribute('aria-label', 'Repetir: ' + ({ off: 'desactivado', all: 'toda la cola', one: 'esta canción' })[player.repeat]);
  $('#queueCount').textContent = player.queue.length;
  syncSystemSkipActions();
  const favorite = favorites.has(player.currentId);
  $('#npFavorite').classList.toggle('on', favorite); $('#npFavorite').setAttribute('aria-pressed', String(favorite));
  $('#npFavorite').setAttribute('aria-label', favorite ? 'Quitar de favoritos' : 'Agregar a favoritos');
  updateSleepUi();
}
function markCurrent() { $$('.song-row').forEach(row => { const current = row.dataset.id === player.currentId; row.classList.toggle('is-current', current); $('.song-main', row).setAttribute('aria-current', current ? 'true' : 'false'); }); }
for (const id of ['miniPlay', 'npPlay']) $('#' + id).onclick = () => player.toggle();
for (const id of ['miniNext', 'npNext']) $('#' + id).onclick = () => player.next();
$('#npPrev').onclick = () => player.previous();
$('#npShuffle').onclick = () => { player.setShuffle(!player.shuffle); toast(player.shuffle ? 'Aleatorio activado' : 'Aleatorio desactivado', 1500); };
$('#npRepeat').onclick = () => { player.setRepeat(player.repeat === 'off' ? 'all' : player.repeat === 'all' ? 'one' : 'off'); toast(({ off: 'Sin repetir', all: 'Repetir toda la cola', one: 'Repetir esta canción' })[player.repeat], 1600); };
function toggleFavorite(id) {
  if (favorites.has(id)) favorites.delete(id); else favorites.add(id);
  store.set('cem.favorites', [...favorites]); syncModes(); if (currentView === 'lists') renderLists();
}
$('#npFavorite').onclick = () => { if (player.song) toggleFavorite(player.currentId); };

function setNp(open, fromHistory = false) {
  if (open && !player.song || $('#np').hidden === !open) return;
  $('#np').hidden = !open; document.body.classList.toggle('np-open', open);
  $('#main').inert = open; $('.app-header').inert = open; $('.bottom-tabs').inert = open; $('#mini').inert = open;
  if (open) { if (!fromHistory) history.pushState({ cemNp: true }, ''); $('#npClose').focus(); updateProgress(); }
  else { if (!fromHistory && history.state?.cemNp) history.back(); $('#miniMain').focus(); }
}
$('#miniMain').onclick = () => setNp(true);
$('#npClose').onclick = () => setNp(false);
window.addEventListener('popstate', () => { if (!$('#np').hidden) setNp(false, true); else if (openList) { openList = null; renderLists(); } else if (openAlbum) { openAlbum = null; renderAlbums(); } });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#sheet').open && !$('#np').hidden) setNp(false); });

// A single accessible sheet for menus, questions and queue; all user text uses textContent.
const sheet = $('#sheet');
let resolveSheet = null, sheetValue = null;
function finishSheet(value = null) { sheetValue = value; const done = resolveSheet; resolveSheet = null; if (sheet.open) sheet.close(); done?.(value); }
function openSheet(title, build) {
  if (sheet.open) finishSheet();
  $('#sheetTitle').textContent = title; $('#sheetBody').replaceChildren(); $('#sheetActions').replaceChildren(); sheetValue = null;
  const promise = new Promise(resolve => { resolveSheet = resolve; });
  build?.($('#sheetBody'), $('#sheetActions'));
  sheet.showModal(); return promise;
}
sheet.addEventListener('close', () => { if (!sheet.open) { const done = resolveSheet; resolveSheet = null; done?.(sheetValue); } });
sheet.addEventListener('cancel', event => { event.preventDefault(); finishSheet(); });
$('#sheetClose').onclick = () => finishSheet();
sheet.addEventListener('click', event => { if (event.target === sheet) { const r = sheet.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) finishSheet(); } });
function paragraph(parent, text, cls = '') { const p = document.createElement('p'); p.textContent = text; p.className = cls; parent.appendChild(p); return p; }
function action(parent, label, handler, primary = false) {
  const b = document.createElement('button'); b.className = primary ? 'primary-btn' : 'secondary-btn'; b.textContent = label; b.onclick = handler; parent.appendChild(b); return b;
}
function menu(title, options, description) {
  return openSheet(title, body => {
    if (description) paragraph(body, description, 'muted');
    const box = document.createElement('div'); box.className = 'sheet-list'; body.appendChild(box);
    options.forEach(option => { const b = document.createElement('button'); b.className = 'sheet-option'; b.innerHTML = icon(option.icon || 'more'); const span = document.createElement('span'); span.textContent = option.label; b.appendChild(span); b.onclick = () => finishSheet(option.value); box.appendChild(b); });
  });
}
function askName(title, initial = '') {
  return openSheet(title, (body, actions) => {
    const label = document.createElement('label'); label.className = 'sheet-field'; label.textContent = 'Nombre de la lista';
    const input = document.createElement('input'); input.type = 'text'; input.maxLength = 60; input.value = initial; input.autocomplete = 'off'; label.appendChild(input); body.appendChild(label);
    const submit = () => { const value = input.value.trim(); if (value) finishSheet(value); else { input.setCustomValidity('Escribe un nombre'); input.reportValidity(); } };
    input.oninput = () => input.setCustomValidity(''); input.onkeydown = event => { if (event.key === 'Enter') { event.preventDefault(); submit(); } };
    action(actions, 'Cancelar', () => finishSheet()); action(actions, 'Guardar', submit, true);
  });
}
async function confirm(title, description) {
  return openSheet(title, (body, actions) => { paragraph(body, description); action(actions, 'Cancelar', () => finishSheet(false)); action(actions, 'Eliminar', () => finishSheet(true), true); });
}
async function newList() {
  const name = await askName('Nueva lista'); if (!name) return null;
  const list = { id: uid(), name, ids: [] }; lists.push(list); saveLists(); renderLists(); return list;
}
async function addToList(id) {
  let selected = await menu('Agregar a una lista', [...lists.map(l => ({ value: l.id, label: l.name, icon: 'lists' })), { value: '__new', label: 'Nueva lista…', icon: 'plus' }]);
  if (!selected) return;
  if (selected === '__new') selected = (await newList())?.id;
  const list = lists.find(l => l.id === selected); if (!list) return;
  if (list.ids.includes(id)) { toast('La canción ya está en esa lista.'); return; }
  list.ids.push(id); saveLists(); renderLists(); toast('Agregada a «' + list.name + '».');
}
async function songMenu(song, listId) {
  const list = lists.find(l => l.id === listId);
  const options = [
    { label: favorites.has(song.id) ? 'Quitar de favoritos' : 'Agregar a favoritos', icon: 'heart', value: 'favorite' },
    { label: 'Reproducir a continuación', icon: 'next', value: 'next' },
    { label: 'Agregar a la cola', icon: 'queue', value: 'queue' },
    { label: 'Agregar a una lista…', icon: 'lists', value: 'list' },
  ];
  if (list) options.push({ label: 'Subir en la lista', icon: 'up', value: 'up' }, { label: 'Bajar en la lista', icon: 'down', value: 'down' }, { label: 'Quitar de esta lista', icon: 'close', value: 'remove' });
  options.push({ label: 'Información', icon: 'songs', value: 'info' }, { label: 'Eliminar de la biblioteca', icon: 'remove', value: 'delete' });
  const choice = await menu(song.title, options, song.artist || 'Artista desconocido');
  if (choice === 'favorite') toggleFavorite(song.id);
  else if (choice === 'next' || choice === 'queue') player.enqueue(song.id, choice === 'next');
  else if (choice === 'list') await addToList(song.id);
  else if (choice === 'remove' && list) { list.ids = list.ids.filter(id => id !== song.id); saveLists(); renderLists(); }
  else if ((choice === 'up' || choice === 'down') && list) {
    const from = list.ids.indexOf(song.id), to = from + (choice === 'up' ? -1 : 1);
    if (to >= 0 && to < list.ids.length) { [list.ids[from], list.ids[to]] = [list.ids[to], list.ids[from]]; saveLists(); renderLists(); }
  } else if (choice === 'info') await openSheet('Información de la canción', body => {
    for (const line of [song.title, song.artist || 'Artista desconocido', song.album || 'Sin álbum', song.name, fmt(song.dur) + ' · ' + ((song.size || song.blob.size) / 1048576).toFixed(1) + ' MB']) paragraph(body, line);
  });
  else if (choice === 'delete' && await confirm('¿Eliminar esta canción?', 'Se quitará de la biblioteca y las listas de este navegador. El archivo original del teléfono no se toca.')) await deleteSong(song.id);
}
async function deleteSong(id) {
  if (deletingIds.has(id)) return;
  deletingIds.add(id);
  try { await db.del(id); } catch { deletingIds.delete(id); toast('No se pudo eliminar. La biblioteca no se ha modificado.'); return; }
  const current = player.currentId === id, wasPlaying = !audio.paused, nextId = player.queue[player.index + 1] || player.queue[player.index - 1];
  songs.delete(id); lists.forEach(list => { list.ids = list.ids.filter(i => i !== id); }); saveLists(); favorites.delete(id); store.set('cem.favorites', [...favorites]);
  player.queue = player.queue.filter(i => i !== id); player.base = player.base.filter(i => i !== id);
  if (current) {
    if (nextId && songs.has(nextId)) player.load(player.queue.indexOf(nextId), wasPlaying);
    else { ++playRequest; audio.pause(); audio.removeAttribute('src'); audio.load(); if (audioUrl) URL.revokeObjectURL(audioUrl); audioUrl = null; player.currentId = null; player.index = -1; store.set('cem.player.session', null); setNp(false); onSongChange(); }
  } else player.index = player.queue.indexOf(player.currentId);
  if (arts.has(id)) { URL.revokeObjectURL(arts.get(id)); arts.delete(id); }
  render(); syncModes(); saveSession(); toast('Canción eliminada de esta biblioteca.');
}
$('#npMore').onclick = () => { if (player.song) songMenu(player.song); };
function commitQueueOrder(box) {
  const order = $$('.queue-row', box).map(row => row.dataset.id).filter(id => songs.has(id));
  if (order.length !== player.queue.length || !order.includes(player.currentId)) return;
  player.queue = order; player.base = order.slice(); player.index = order.indexOf(player.currentId);
  player.shuffle = false; settings.shuffle = false; saveSettings(); saveSession(); syncModes();
}
function enableQueueDrag(row, handle, box) {
  let dragging = false;
  const move = event => {
    if (!dragging) return;
    event.preventDefault();
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.queue-row');
    if (!target || target === row || target.parentElement !== box) return;
    const rect = target.getBoundingClientRect();
    box.insertBefore(row, event.clientY > rect.top + rect.height / 2 ? target.nextSibling : target);
  };
  const end = event => {
    if (!dragging) return;
    dragging = false; row.classList.remove('queue-dragging');
    try { handle.releasePointerCapture(event.pointerId); } catch {}
    commitQueueOrder(box);
  };
  handle.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true; row.classList.add('queue-dragging'); handle.setPointerCapture(event.pointerId); event.preventDefault();
  });
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  handle.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const target = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
    if (!target) return;
    if (event.key === 'ArrowUp') box.insertBefore(row, target); else box.insertBefore(target, row);
    commitQueueOrder(box); handle.focus();
  });
  row.draggable = true;
  row.addEventListener('dragstart', event => { row.classList.add('queue-dragging'); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', row.dataset.id); });
  row.addEventListener('dragover', event => {
    event.preventDefault(); const source = $('.queue-row.queue-dragging', box); if (!source || source === row) return;
    const rect = row.getBoundingClientRect(); box.insertBefore(source, event.clientY > rect.top + rect.height / 2 ? row.nextSibling : row);
  });
  row.addEventListener('dragend', () => { row.classList.remove('queue-dragging'); commitQueueOrder(box); });
}
async function showQueue() {
  if (!player.queue.length) { toast('La cola está vacía.'); return; }
  await openSheet('Cola de reproducción · ' + player.queue.length, body => {
    paragraph(body, 'Mantén presionado ≡ y arrastra para cambiar el orden.', 'queue-help muted');
    const box = document.createElement('div'); box.className = 'sheet-list'; body.appendChild(box);
    player.queue.forEach(id => {
      const song = songs.get(id); if (!song) return;
      const row = document.createElement('div'); row.className = 'queue-row' + (id === player.currentId ? ' is-current' : ''); row.dataset.id = id;
      const drag = iconButton('drag', 'Arrastrar ' + song.title, () => {}); drag.classList.add('queue-drag'); row.append(drag, image(song));
      const b = document.createElement('button'); b.textContent = song.title; b.onclick = () => { finishSheet(); player.load(player.queue.indexOf(id)); }; row.appendChild(b);
      if (id !== player.currentId) row.appendChild(iconButton('close', 'Quitar de la cola: ' + song.title, () => {
        player.queue = player.queue.filter(i => i !== id); player.base = player.base.filter(i => i !== id); player.index = player.queue.indexOf(player.currentId);
        row.remove(); $('#sheetTitle').textContent = 'Cola de reproducción · ' + player.queue.length; saveSession(); syncModes();
      }));
      box.appendChild(row); enableQueueDrag(row, drag, box);
    });
  });
}
$('#queueOpen').onclick = showQueue;
$('#sleepOpen').onclick = $('#sleepSettings').onclick = showSleepMenu;

function sortedSongs() {
  return [...songs.values()].sort((a, b) => settings.sort === 'recent' ? (b.addedAt || 0) - (a.addedAt || 0) || b.id.localeCompare(a.id) : String(settings.sort === 'artist' ? a.artist || '' : a.title).localeCompare(String(settings.sort === 'artist' ? b.artist || '' : b.title), 'es', { numeric: true }) || a.title.localeCompare(b.title, 'es'));
}
function filteredSongs() { const query = norm($('#search').value.trim()); return sortedSongs().filter(song => !query || norm([song.title, song.artist, song.album].join(' ')).includes(query)); }
function empty(parent, title, detail, add = false) {
  const box = document.createElement('div'); box.className = 'empty'; const h = document.createElement('h2'); h.textContent = title; box.appendChild(h); paragraph(box, detail);
  if (add) action(box, 'Agregar canciones', pickFiles, true); parent.appendChild(box);
}
function renderRows(parent, arr, listId) {
  parent.replaceChildren(); if (!arr.length) { empty(parent, 'No hay canciones', songs.size ? 'Agrega canciones a esta lista desde el menú ⋮ de tu biblioteca.' : 'Agrega música de tu teléfono para empezar.', !songs.size); return; }
  const ids = arr.map(s => s.id), fragment = document.createDocumentFragment();
  for (const song of arr) {
    const row = document.createElement('div'); row.className = 'song-row'; row.dataset.id = song.id;
    const main = document.createElement('button'); main.className = 'song-main'; main.appendChild(image(song));
    const copy = document.createElement('span'); copy.className = 'song-copy';
    const title = document.createElement('strong'); title.textContent = song.title;
    const artist = document.createElement('small'); artist.textContent = song.artist || 'Artista desconocido'; copy.append(title, artist); main.appendChild(copy);
    main.setAttribute('aria-label', 'Reproducir ' + song.title); main.onclick = () => player.playIds(ids, song.id);
    const duration = document.createElement('small'); duration.className = 'song-duration'; duration.textContent = song.dur ? fmt(song.dur) : '—';
    const more = iconButton('more', 'Opciones de ' + song.title, () => songMenu(song, listId)); more.classList.add('song-more');
    row.append(main, duration, more); fragment.appendChild(row);
  }
  parent.appendChild(fragment); markCurrent();
}
function renderSongs() {
  const arr = filteredSongs(); $('#songCount').textContent = songs.size + (songs.size === 1 ? ' canción' : ' canciones');
  renderRows($('#songList'), arr);
  if (!arr.length && songs.size) { $('#songList').replaceChildren(); empty($('#songList'), 'Sin resultados', 'Prueba otro título, artista o álbum.'); }
  $('#libNote').textContent = $('#search').value.trim() ? arr.length + ' resultado(s)' : 'Tu música, guardada en este equipo.';
  $('#playAll').disabled = $('#shuffleAll').disabled = !arr.length;
}
function albumGroups() {
  const groups = new Map();
  for (const song of sortedSongs()) {
    const name = song.album?.trim() || 'Sin álbum', key = norm(name);
    if (!groups.has(key)) groups.set(key, { key, name, songs: [] }); groups.get(key).songs.push(song);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
function renderAlbums() {
  const groups = albumGroups(), grid = $('#albumGrid'); grid.replaceChildren();
  groups.forEach(album => {
    const b = document.createElement('button'); b.className = 'album-card'; b.appendChild(image(album.songs.find(s => s.cover) || album.songs[0]));
    const name = document.createElement('strong'); name.textContent = album.name; const count = document.createElement('small'); count.textContent = album.songs.length + ' canciones'; b.append(name, count);
    b.onclick = () => { openAlbum = album.key; renderAlbums(); window.scrollTo(0, 0); }; grid.appendChild(b);
  });
  if (!groups.length) empty(grid, 'Tus álbumes aparecerán aquí', 'Se organizan con la información incluida en cada archivo.', true);
  const album = groups.find(a => a.key === openAlbum); $('#albumsHome').hidden = !!album; $('#albumDetail').hidden = !album;
  if (album) {
    $('#albumName').textContent = album.name; $('#albumInfo').textContent = album.songs.length + ' canciones'; renderRows($('#albumSongs'), album.songs);
    $('#albumPlay').onclick = () => playCollection(album.songs, false); $('#albumShuffle').onclick = () => playCollection(album.songs, true);
  }
}
function listSongs(listId) { const ids = listId === favoriteListId ? [...favorites] : lists.find(l => l.id === listId)?.ids || []; return ids.map(id => songs.get(id)).filter(Boolean); }
function renderLists() {
  const cards = $('#listCards'); cards.replaceChildren();
  const all = [{ id: favoriteListId, name: 'Favoritos', ids: [...favorites] }, ...lists];
  for (const list of all) {
    const arr = listSongs(list.id), b = document.createElement('button'); b.className = 'list-card'; b.appendChild(image(arr.find(s => s.cover) || arr[0]));
    const copy = document.createElement('div'), title = document.createElement('strong'), count = document.createElement('small'); title.textContent = list.name; count.textContent = arr.length + ' canciones'; copy.append(title, count); b.appendChild(copy);
    if (list.id === favoriteListId) { const heart = document.createElement('span'); heart.className = 'on'; heart.innerHTML = icon('heart'); b.appendChild(heart); }
    b.onclick = () => { openList = list.id; renderLists(); window.scrollTo(0, 0); }; cards.appendChild(b);
  }
  const list = all.find(l => l.id === openList); $('#listsHome').hidden = !!list; $('#listDetail').hidden = !list;
  if (list) {
    const arr = listSongs(list.id); $('#listName').textContent = list.name; $('#listInfo').textContent = arr.length + ' canciones'; $('#listMore').hidden = list.id === favoriteListId;
    renderRows($('#listSongs'), arr, list.id); $('#listPlay').disabled = $('#listShuffle').disabled = !arr.length;
    $('#listPlay').onclick = () => playCollection(arr, false); $('#listShuffle').onclick = () => playCollection(arr, true);
  }
}
function playCollection(arr, shuffle) { player.setShuffle(shuffle); player.playIds(arr.map(s => s.id), shuffle && arr.length ? arr[Math.floor(Math.random() * arr.length)].id : arr[0]?.id); }
$('#playAll').onclick = () => playCollection(filteredSongs(), false);
$('#shuffleAll').onclick = () => playCollection(filteredSongs(), true);
$('#search').oninput = renderSongs;
$('#sortSelect').value = settings.sort; $('#sortSelect').onchange = event => { settings.sort = event.target.value; saveSettings(); renderSongs(); };
$('#newList').onclick = async () => { const list = await newList(); if (list) { openList = list.id; renderLists(); } };
$('#listBack').onclick = () => { openList = null; renderLists(); };
$('#albumBack').onclick = () => { openAlbum = null; renderAlbums(); };
$('#listMore').onclick = async () => {
  const list = lists.find(l => l.id === openList); if (!list) return;
  const choice = await menu(list.name, [{ label: 'Cambiar nombre', value: 'rename', icon: 'lists' }, { label: 'Eliminar lista', value: 'delete', icon: 'remove' }]);
  if (choice === 'rename') { const name = await askName('Cambiar nombre', list.name); if (name) { list.name = name; saveLists(); renderLists(); } }
  else if (choice === 'delete' && await confirm('¿Eliminar «' + list.name + '»?', 'Solo se elimina la lista. Las canciones permanecen en la biblioteca.')) { lists = lists.filter(l => l.id !== list.id); openList = null; saveLists(); renderLists(); }
};
function showView(view) {
  if (!['songs', 'albums', 'lists', 'settings'].includes(view)) return;
  if (currentView === view) { if (view === 'lists') openList = null; if (view === 'albums') openAlbum = null; }
  currentView = view; $$('.view').forEach(section => { section.hidden = section.id !== 'v-' + view; });
  $$('[data-view]').forEach(b => { const active = b.dataset.view === view; b.classList.toggle('active', active); if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (view === 'lists') renderLists(); if (view === 'albums') renderAlbums(); if (view === 'settings') renderStorage(); window.scrollTo(0, 0);
}
$$('[data-view]').forEach(b => { b.onclick = () => showView(b.dataset.view); });
function render() { renderSongs(); renderAlbums(); renderLists(); renderStorage(); }

function pickFiles() { if (importing) { toast('Espera a que termine la importación.'); return; } $('#fileIn').click(); }
$('#addBtn').onclick = $('#settingsAdd').onclick = pickFiles;
$('#fileIn').onchange = async event => {
  const files = [...event.target.files]; event.target.value = ''; if (!files.length) return;
  importing = true; $('#addBtn').disabled = true;
  let added = 0, duplicates = 0, errors = 0;
  const fingerprints = new Set([...songs.values()].map(s => s.name + ':' + s.size));
  try { navigator.storage?.persist?.().catch(() => {}); } catch {}
  for (const file of files) {
    if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|aac|wav|flac|ogg|opus)$/i.test(file.name)) continue;
    const key = file.name + ':' + file.size; if (fingerprints.has(key)) { duplicates++; continue; }
    toast('Agregando ' + (added + errors + 1) + ' de ' + files.length + '…', 20000);
    const tags = await readTags(file);
    const song = { id: uid(), blob: file, name: file.name, size: file.size, title: tags.title || file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), artist: tags.artist || '', album: tags.album || '', cover: tags.cover, dur: 0, addedAt: Date.now(), tagv: 3, metaVersion: 1 };
    try { await db.put(song); songs.set(song.id, song); fingerprints.add(key); added++; }
    catch (error) { errors++; if (error?.name === 'QuotaExceededError') { toast('No queda espacio para guardar más canciones. Las anteriores se conservaron.', 6500); break; } }
  }
  importing = false; $('#addBtn').disabled = false; render();
  toast(`${added} canción(es) agregada(s)` + (duplicates ? ` · ${duplicates} ya estaban` : '') + (errors ? ` · ${errors} no se pudieron guardar` : ''), 5000);
  scanMetadata();
};
let scanning = false;
async function scanMetadata() {
  if (scanning) return; scanning = true;
  try {
    for (const song of songs.values()) {
      if (song.metaVersion === 1 || !song.blob || !songs.has(song.id) || deletingIds.has(song.id)) continue;
      // Only tags: never decode an entire long instrumental or modify old BPM/LUFS data.
      const tags = await readTags(song.blob);
      if (!songs.has(song.id) || deletingIds.has(song.id)) continue;
      song.title = tags.title || song.title || song.name; song.artist = tags.artist || song.artist || ''; song.album = tags.album || song.album || '';
      if (!song.cover && tags.cover) song.cover = tags.cover;
      song.metaVersion = 1;
      try { await db.put({ ...song }); } catch { /* Existing records remain usable even if storage is full. */ }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  } finally { scanning = false; render(); if (player.song) onSongChange(); }
}
const humanBytes = bytes => {
  const value = Math.max(0, Number(bytes) || 0);
  if (value >= 1073741824) return (value / 1073741824).toFixed(value >= 10737418240 ? 0 : 1) + ' GB';
  return (value / 1048576).toFixed(value >= 104857600 ? 0 : 1) + ' MB';
};
function renderResumeInfo() {
  const session = store.get('cem.player.session', null), song = player.song || songs.get(session?.id), time = player.song ? pendingSeek || audio.currentTime : +session?.time || 0;
  $('#resumeInfo').textContent = song ? 'Continuar: «' + song.title + '» desde ' + fmt(time) + '. La posición y la cola quedan guardadas.' : 'Todavía no hay una reproducción para continuar.';
}
async function renderStorage() {
  const bytes = [...songs.values()].reduce((total, s) => total + (s.size || s.blob?.size || 0), 0);
  $('#storageInfo').textContent = songs.size + ' canciones · ' + humanBytes(bytes) + ' de música · ' + lists.length + ' listas';
  renderResumeInfo();
  let estimate = null, persistent = false;
  try { estimate = await navigator.storage?.estimate?.(); persistent = !!(await navigator.storage?.persisted?.()); } catch {}
  const usage = +estimate?.usage || bytes, quota = +estimate?.quota || 0, percent = quota ? clamp(usage / quota * 100, 0, 100) : 0, free = Math.max(0, quota - usage);
  $('#storageBar').style.width = percent + '%'; $('.storage-meter').setAttribute('aria-valuenow', String(Math.round(percent)));
  $('#storageDetail').textContent = quota ? humanBytes(free) + ' disponibles para este navegador · ' + Math.round(percent) + '% utilizado' : 'El teléfono no informó cuánto espacio queda disponible.';
  const low = quota && (percent >= 85 || free < 250 * 1048576), warning = $('#storageWarning'); warning.hidden = !low;
  warning.textContent = low ? 'Queda poco espacio. Conserva una copia de los archivos originales y elimina música que ya no uses.' : '';
  $('#storageStatus').textContent = persistent ? 'Almacenamiento persistente activo. Los archivos no se suben a internet.' : 'Los archivos se guardan en este navegador. No se suben a internet ni sustituyen una copia de seguridad.';
}

function trackRef(song) { return { id: song.id, name: song.name || '', size: song.size || song.blob?.size || 0, title: song.title || '', artist: song.artist || '', album: song.album || '' }; }
function buildBackup() {
  return {
    format: 'cem-salto-backup', version: 1, createdAt: new Date().toISOString(),
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    settings: { sort: settings.sort, shuffle: player.shuffle, repeat: player.repeat },
    lists: lists.map(list => ({ name: list.name, tracks: list.ids.map(id => songs.get(id)).filter(Boolean).map(trackRef) })),
    favorites: [...favorites].map(id => songs.get(id)).filter(Boolean).map(trackRef),
  };
}
async function exportBackup() {
  const contents = JSON.stringify(buildBackup(), null, 2), name = 'CEM-SALTO-copia-' + new Date().toISOString().slice(0, 10) + '.json';
  const file = new File([contents], name, { type: 'application/json' });
  try {
    if (navigator.share && navigator.canShare?.({ files: [file] })) { await navigator.share({ title: 'Copia de CEM SALTO', text: 'Listas y ajustes de CEM SALTO', files: [file] }); toast('Copia compartida. Guárdala en un lugar seguro.'); return; }
    const url = URL.createObjectURL(file), link = document.createElement('a'); link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); toast('Copia exportada: ' + name);
  } catch (error) { if (error?.name !== 'AbortError') toast('No se pudo exportar la copia.'); }
}
function songMatcher() {
  const byId = new Map(), byFile = new Map(), byTitle = new Map();
  for (const song of songs.values()) {
    byId.set(song.id, song.id); byFile.set(norm(song.name) + '|' + (+song.size || 0), song.id);
    const key = norm(song.title) + '|' + norm(song.artist); if (!byTitle.has(key)) byTitle.set(key, song.id);
  }
  return ref => byId.get(String(ref?.id || '')) || byFile.get(norm(ref?.name) + '|' + (+ref?.size || 0)) || byTitle.get(norm(ref?.title) + '|' + norm(ref?.artist)) || null;
}
function validateBackup(data) {
  if (!data || data.format !== 'cem-salto-backup' || +data.version !== 1 || !Array.isArray(data.lists) || !Array.isArray(data.favorites)) throw new Error('Formato de copia no reconocido');
  return data;
}
function restoreBackup(data, mode = 'merge') {
  validateBackup(data); const match = songMatcher(); let matched = 0, missing = 0;
  const idsFor = refs => [...new Set((Array.isArray(refs) ? refs : []).slice(0, 5000).map(ref => { const id = match(ref); if (id) matched++; else missing++; return id; }).filter(Boolean))];
  const restored = data.lists.slice(0, 200).filter(item => item && typeof item.name === 'string').map(item => ({ id: uid(), name: item.name.trim().slice(0, 60) || 'Lista restaurada', ids: idsFor(item.tracks) }));
  if (mode === 'replace') lists = restored;
  else for (const incoming of restored) {
    const existing = lists.find(list => norm(list.name) === norm(incoming.name));
    if (existing) existing.ids = [...new Set([...existing.ids, ...incoming.ids])]; else lists.push(incoming);
  }
  const restoredFavorites = idsFor(data.favorites);
  if (mode === 'replace') favorites.clear(); restoredFavorites.forEach(id => favorites.add(id));
  if (data.settings && ['title', 'artist', 'recent'].includes(data.settings.sort)) settings.sort = data.settings.sort;
  if (data.settings && ['off', 'all', 'one'].includes(data.settings.repeat)) player.setRepeat(data.settings.repeat);
  if (data.settings && typeof data.settings.shuffle === 'boolean') player.setShuffle(data.settings.shuffle);
  if (data.theme === 'light' || data.theme === 'dark') applyTheme(data.theme);
  saveSettings(); saveLists(); store.set('cem.favorites', [...favorites]); $('#sortSelect').value = settings.sort; render();
  return { matched, missing, lists: restored.length };
}
async function importBackupFile(file) {
  if (!file || file.size > 2 * 1048576) { toast('La copia no es válida o es demasiado grande.'); return; }
  let data;
  try {
    const contents = file.text ? await file.text() : await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsText(file); });
    data = validateBackup(JSON.parse(contents));
  } catch { toast('No se pudo leer esta copia de CEM SALTO.'); return; }
  const mode = await menu('Importar copia', [{ label: 'Combinar con mis listas', value: 'merge', icon: 'plus' }, { label: 'Reemplazar listas y ajustes', value: 'replace', icon: 'upload' }], 'Las canciones no se borrarán. Agrega primero los mismos archivos para que la copia pueda encontrarlos.');
  if (!mode) return;
  const result = restoreBackup(data, mode), message = result.lists + ' lista(s) restaurada(s) · ' + result.matched + ' coincidencias' + (result.missing ? ' · ' + result.missing + ' canciones no encontradas' : '');
  $('#backupStatus').textContent = message; toast(message, 6000);
}
$('#exportBackup').onclick = exportBackup;
$('#importBackup').onclick = () => $('#backupIn').click();
$('#backupIn').onchange = event => { const file = event.target.files[0]; event.target.value = ''; importBackupFile(file); };

// Explicit choice only. Never read prefers-color-scheme or follow the device theme.
function applyTheme(theme) {
  const value = theme === 'dark' ? 'dark' : 'light'; document.documentElement.dataset.theme = value;
  try { localStorage.setItem('cem.theme', value); } catch {}
  $('#themeSelect').value = value; $('meta[name="theme-color"]').content = value === 'dark' ? '#131411' : '#fffdf8';
}
$('#themeSelect').onchange = event => applyTheme(event.target.value);
$('#backgroundHelp').onclick = () => openSheet('Escuchar con la pantalla bloqueada', body => {
  paragraph(body, 'Inicia la música tocando Reproducir. Luego puedes bloquear la pantalla o abrir otra app. No cierres ni fuerces la detención del reproductor.');
  paragraph(body, 'Usa Anterior y Siguiente en los controles de reproducción de la pantalla bloqueada o del panel superior. Las flechas aparecen cuando hay otra canción en ese sentido.');
  paragraph(body, 'Android: si el sistema corta el audio, revisa que Chrome o la app instalada tengan permitido trabajar en segundo plano y que no estén restringidos por el ahorro de batería.');
  paragraph(body, 'iPhone: abre con Safari y usa Compartir → Añadir a pantalla de inicio. Los controles y el avance con la pantalla bloqueada pueden variar según iOS.');
});
let installEvent = null, updateReady = false, serviceWorkerRegistration = null;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
if (isIOS) { $('#installHelp').textContent = 'En Safari: Compartir → Añadir a pantalla de inicio. MP3 y M4A ofrecen la mayor compatibilidad entre Android y iPhone.'; $('#backgroundHelp').textContent = 'Ayuda para Android y iPhone'; }
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installEvent = event; $('#installBtn').hidden = false; });
$('#installBtn').onclick = async () => { if (!installEvent) return; await installEvent.prompt(); await installEvent.userChoice; installEvent = null; $('#installBtn').hidden = true; };
window.addEventListener('appinstalled', () => { installEvent = null; $('#installBtn').hidden = true; });
$('#updateBtn').onclick = async () => {
  if (!audio.paused) { toast('Pausa la música antes de actualizar para no interrumpirla.'); return; }
  if (updateReady) { saveSession(); location.reload(); return; }
  if (!serviceWorkerRegistration) { toast('La instalación y el modo sin conexión requieren abrir la app desde su enlace HTTPS.'); return; }
  try { await serviceWorkerRegistration.update(); toast('Comprobación realizada. Si hay una versión nueva, aparecerá el aviso.'); } catch { toast('Sin conexión. Puedes seguir usando la versión guardada.'); }
};
async function registerOffline() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  try {
    serviceWorkerRegistration = await navigator.serviceWorker.register('sw.js');
    let controlled = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!controlled) { controlled = true; return; }
      updateReady = true; $('#updateBtn').textContent = 'Aplicar actualización'; toast('Actualización lista. Aplícala desde Ajustes cuando pauses la música.', 6500);
    });
  } catch { $('#installHelp').textContent += ' No se pudo preparar el modo sin conexión; comprueba tu conexión y vuelve a abrir la app.'; }
}
(async function start() {
  applyTheme(document.documentElement.dataset.theme); syncModes();
  try {
    for (const record of await db.all()) { if (record?.id && record.blob instanceof Blob) songs.set(record.id, { ...record, title: record.title || record.name || 'Sin título', artist: record.artist || '' }); }
  } catch { toast('No se pudo abrir la biblioteca. No borres los datos del navegador; vuelve a abrir la app.', 7000); }
  render(); restoreSession(); scheduleSleep(); registerOffline();
  if (new URLSearchParams(location.search).get('qa') === '1') globalThis.CEM_TEST = { songs, player, db, render, showView, scanMetadata, buildBackup, restoreBackup, setSleep, getSleep: () => ({ ...sleep }), commitQueueOrder };
  scanMetadata();
})();
setInterval(() => { if (sleep.mode === 'timer') { if (Date.now() >= sleep.deadline) finishSleep(); else updateSleepUi(); } }, 30000);
