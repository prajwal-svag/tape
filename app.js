import { db } from './db.js';
import { readTags } from './meta.js';
import { inbox, checkInbox, listInbox, fetchSong, removeSong, resetHistory, originalName, uploadLog } from './inbox.js';
import { dlog, logText } from './debuglog.js';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = (sec) => {
  if (!isFinite(sec) || sec < 0) sec = 0;
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
};
const fmtLong = (sec) => {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h} hr ${m} min` : `${m} min`;
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const SHORTCUT_NAME = 'Add to Tape';

const PATHS = {
  play: '<path class="f" d="M8 5.6v12.8a1 1 0 0 0 1.52.86l10.2-6.4a1 1 0 0 0 0-1.72L9.52 4.74A1 1 0 0 0 8 5.6z"/>',
  pause: '<g class="f"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></g>',
  next: '<g class="f"><path d="M5 5.3v13.4a.8.8 0 0 0 1.25.66L16 12.66a.8.8 0 0 0 0-1.32L6.25 4.64A.8.8 0 0 0 5 5.3z"/><rect x="16.5" y="5" width="2.6" height="14" rx="1"/></g>',
  prev: '<g class="f"><path d="M19 5.3v13.4a.8.8 0 0 1-1.25.66L8 12.66a.8.8 0 0 1 0-1.32l9.75-6.7A.8.8 0 0 1 19 5.3z"/><rect x="4.9" y="5" width="2.6" height="14" rx="1"/></g>',
  shuffle: '<path d="M16 4h4v4M4 20 20 4M20 16v4h-4M14.5 14.5 20 20M4 4l5 5"/>',
  repeat: '<path d="m17 2 3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="m7 22-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  repeat1: '<path d="m17 2 3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="m7 22-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/><path d="M11 10.5 12.5 9.5V15"/>',
  heart: '<path d="M19.5 5.2a4.9 4.9 0 0 0-7 0L12 5.7l-.5-.5a4.9 4.9 0 0 0-7 7l.5.5L12 19.7l7-7 .5-.5a4.9 4.9 0 0 0 0-7z"/>',
  heartF: '<path class="f" d="M19.5 5.2a4.9 4.9 0 0 0-7 0L12 5.7l-.5-.5a4.9 4.9 0 0 0-7 7l.5.5L12 19.7l7-7 .5-.5a4.9 4.9 0 0 0 0-7z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  more: '<g class="f"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></g>',
  back: '<path d="m15 18-6-6 6-6"/>',
  queue: '<path d="M3 6h14M3 12h14M3 18h8"/><path class="f" d="M15 15.2v5.6a.6.6 0 0 0 .9.5l4.4-2.8a.6.6 0 0 0 0-1l-4.4-2.8a.6.6 0 0 0-.9.5z"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  files: '<path d="M4 6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sort: '<path d="M4 6h16M7 12h10M10 18h4"/>',
};
const ic = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;

/* ---------- state ---------- */
const S = { songs: new Map(), playlists: new Map() };
const stacks = { home: [{ v: 'home' }], search: [{ v: 'search' }], library: [{ v: 'library' }] };
let tab = 'home';
let lists = {};
let searchQ = '';
let libFilter = localStorage.getItem('tape.lib') || 'playlists';
let songSort = localStorage.getItem('tape.sort') || 'added';

const allSongs = () => [...S.songs.values()];
const newestFirst = (arr) => arr.sort((a, b) => b.addedAt - a.addedAt);
function sortSongs(arr, mode) {
  if (mode === 'title') return arr.sort((a, b) => collator.compare(a.title, b.title));
  if (mode === 'artist') return arr.sort((a, b) => collator.compare(a.artist, b.artist) || collator.compare(a.title, b.title));
  return newestFirst(arr);
}
function artistList() {
  const m = new Map();
  for (const s of S.songs.values()) {
    if (!m.has(s.artist)) m.set(s.artist, []);
    m.get(s.artist).push(s);
  }
  return [...m].map(([name, songs]) => ({ name, songs })).sort((a, b) => b.songs.length - a.songs.length || collator.compare(a.name, b.name));
}
const likedIds = () => allSongs().filter((s) => s.liked).sort((a, b) => (b.likedAt || 0) - (a.likedAt || 0)).map((s) => s.id);
const totalDur = (ids) => ids.reduce((t, id) => t + (S.songs.get(id)?.duration || 0), 0);
const saveSong = (s) => db.put('songs', s);
const savePlaylist = (p) => { p.updatedAt = Date.now(); return db.put('playlists', p); };

/* ---------- artwork ---------- */
const coverUrls = new Map();
const coverLoading = new Set();
function coverImg(id, cls = '') {
  const s = S.songs.get(id);
  if (!s?.hasCover) return `<span class="art ph ${cls}" style="--c:${s?.color || '#2a2a2e'}">${ic('music')}</span>`;
  const url = coverUrls.get(id);
  if (!url) loadCover(id);
  return `<img class="art ${cls}" data-cover="${id}" src="${url || BLANK}" alt="">`;
}
async function loadCover(id) {
  if (coverLoading.has(id)) return;
  coverLoading.add(id);
  const rec = await db.get('covers', id);
  if (rec) {
    const url = URL.createObjectURL(new Blob([rec.buf], { type: rec.type }));
    coverUrls.set(id, url);
    $$(`img[data-cover="${id}"]`).forEach((img) => { img.src = url; img.classList.add('loaded'); });
  }
  coverLoading.delete(id);
}
function collArt(ids, cls = '') {
  const withArt = [...new Set(ids.filter((id) => S.songs.get(id)?.hasCover))];
  if (withArt.length >= 4) return `<span class="art mosaic ${cls}">${withArt.slice(0, 4).map((id) => coverImg(id)).join('')}</span>`;
  if (withArt.length) return coverImg(withArt[0], cls);
  return `<span class="art ph ${cls}">${ic('music')}</span>`;
}
const likedArt = (cls = '') => `<span class="art liked ${cls}">${ic('heartF')}</span>`;

/* ---------- navigation ---------- */
const cur = () => stacks[tab][stacks[tab].length - 1];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
// Screen changes slide like an iOS navigation stack (push/pop) or cross-fade (tabs). See motion.css.
function navigate(kind, change) {
  const run = () => { change(); stagger(kind === 'fade'); };
  if (document.visibilityState === 'hidden' || reduceMotion.matches) return run();
  // Very tall pages: a snapshot of the whole page is heavy on a phone, so just slide the new page in.
  const tall = document.documentElement.scrollHeight > innerHeight * 3;
  if (!document.startViewTransition || tall) {
    run();
    if (kind !== 'fade') {
      const from = kind === 'push' ? 'translateX(28%)' : 'translateX(-12%)';
      $('#view').animate([{ transform: from, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' });
    }
    return;
  }
  document.documentElement.dataset.nav = kind;
  const t = document.startViewTransition(run);
  t.finished.finally(() => { delete document.documentElement.dataset.nav; });
}
// Rows and cards rise in one after another (only when a tab opens, not on every refresh).
let staggerTimer;
function stagger(on) {
  const v = $('#view');
  v.classList.remove('stagger');
  clearTimeout(staggerTimer);
  if (!on) return;
  let i = 0;
  $$('.tile, .card, .row, .browse-tile, .shelf h2, .card-box, .guide li, .empty > *', v).forEach((el) => {
    el.style.setProperty('--i', Math.min(i++, 14));
  });
  void v.offsetWidth;
  v.classList.add('stagger');
  staggerTimer = setTimeout(() => v.classList.remove('stagger'), 1100);
}
function go(route) {
  cur().y = window.scrollY;
  navigate('push', () => { stacks[tab].push(route); render(); window.scrollTo(0, 0); });
}
function back() {
  if (stacks[tab].length < 2) return;
  navigate('pop', () => { stacks[tab].pop(); render(); window.scrollTo(0, cur().y || 0); });
}
function switchTab(t) {
  if (t === tab && stacks[t].length === 1) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  navigate('fade', () => {
    if (t === tab) stacks[t].length = 1;
    else cur().y = window.scrollY;
    tab = t;
    render();
    window.scrollTo(0, t === tab && stacks[t].length > 1 ? 0 : cur().y || 0);
  });
}

/* ---------- views ---------- */
const backBar = () => `<div class="backbar"><button class="icon-btn" data-a="back" aria-label="Back">${ic('back')}</button></div>`;
const shelf = (title, inner) => `<section class="shelf"><h2>${title}</h2><div class="hscroll">${inner}</div></section>`;

function register(key, ids, ctx) { lists[key] = { ids, ctx }; }

function row(s, key, i, extra = '') {
  const playing = s.id === currentId();
  return `<div class="row${playing ? ' playing' : ''}" data-id="${s.id}">
    <button class="row-main" data-a="play-in" data-list="${key}" data-i="${i}">
      ${coverImg(s.id, 'sm')}
      <span class="row-txt"><span class="t">${esc(s.title)}</span><span class="s">${s.liked ? ic('heartF', 'tiny acc') : ''}${esc(s.artist)}</span></span>
    </button>
    <button class="icon-btn row-more" data-a="song-menu" data-id="${s.id}" ${extra} aria-label="More options">${ic('more')}</button>
  </div>`;
}
function songRows(ids, key, ctx, extra = '') {
  register(key, ids, ctx);
  return `<div class="list">${ids.map((id, i) => row(S.songs.get(id), key, i, extra)).join('')}</div>`;
}
function cards(songs, key, ctx) {
  register(key, songs.map((s) => s.id), ctx);
  return songs.map((s, i) => `<button class="card" data-a="play-in" data-list="${key}" data-i="${i}">${coverImg(s.id)}<span class="t">${esc(s.title)}</span><span class="s">${esc(s.artist)}</span></button>`).join('');
}

function collection({ title, kind, sub, art, ids, ctx, menu = '', extra = '', empty = 'Nothing here yet.', color }) {
  register('main', ids, ctx);
  const isCurrent = P.ctx.key === ctx.key && !audio.paused && !isSilent();
  const hdr = color || ids.map((id) => S.songs.get(id)?.color).find(Boolean) || '#444';
  return `${backBar()}
  <header class="coll" style="--hdr:${hdr}">
    <div class="coll-art">${art}</div>
    <p class="kind">${kind}</p>
    <h1>${esc(title)}</h1>
    <p class="meta">${sub}</p>
    <div class="coll-actions">
      ${menu}
      <span class="grow"></span>
      ${ids.length ? `<button class="icon-btn mode${P.shuffle ? ' on' : ''}" data-a="shuffle-list" data-list="main" aria-label="Shuffle play">${ic('shuffle')}</button>
      <button class="play-big" data-a="play-list" data-list="main" aria-label="Play">${ic(isCurrent ? 'pause' : 'play')}</button>` : ''}
    </div>
  </header>
  ${ids.length ? songRows(ids, 'main', ctx, extra) : `<p class="muted pad">${empty}</p>`}`;
}

function vHome() {
  const songs = allSongs();
  if (!songs.length) {
    return `<header class="top"><h1>Tape</h1></header>
    <div class="empty">
      <div class="empty-art">${ic('music')}</div>
      <h2>Your library is empty</h2>
      <p>Save songs from YouTube once and they live here: offline, on the lock screen, in your playlists.</p>
      <button class="btn pri" data-a="go" data-v="add">${ic('plus')}Add music</button>
      <button class="btn" data-a="import">${ic('files')}Import downloaded songs</button>
      <button class="btn ghost" data-a="go" data-v="guide">First-time setup</button>
    </div>`;
  }
  const h = new Date().getHours();
  const greet = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const pls = [...S.playlists.values()].sort((a, b) => (b.playedAt || b.updatedAt) - (a.playedAt || a.updatedAt));
  const allIds = newestFirst(songs.slice()).map((s) => s.id);
  const tiles = [
    `<button class="tile" data-a="go" data-v="liked">${likedArt()}<span>Liked Songs</span></button>`,
    `<button class="tile" data-a="go" data-v="songs">${collArt(allIds)}<span>All songs</span></button>`,
    ...pls.slice(0, 4).map((p) => `<button class="tile" data-a="go" data-v="playlist" data-id="${p.id}">${collArt(p.songIds)}<span>${esc(p.name)}</span></button>`),
  ];
  const recent = songs.filter((s) => s.lastPlayedAt).sort((a, b) => b.lastPlayedAt - a.lastPlayedAt).slice(0, 12);
  const added = newestFirst(songs.slice()).slice(0, 12);
  const artists = artistList().slice(0, 12);
  return `<header class="top"><h1>${greet}</h1><div class="top-actions">
      <button class="import-pill" data-a="import" aria-label="Import downloaded songs">${ic('files')}Import</button>
      <button class="icon-btn" data-a="go" data-v="add" aria-label="Add music">${ic('plus')}</button></div></header>
    <div class="tiles">${tiles.join('')}</div>
    ${recent.length ? shelf('Recently played', cards(recent, 'recent', { key: 'recent', label: 'Recently played' })) : ''}
    ${shelf('Recently added', cards(added, 'added', { key: 'added', label: 'Recently added' }))}
    ${artists.length > 1 ? shelf('Your artists', artists.map((a) => `<button class="card artist" data-a="go" data-v="artist" data-name="${esc(a.name)}">${coverImg((a.songs.find((s) => s.hasCover) || a.songs[0]).id, 'round')}<span class="t">${esc(a.name)}</span><span class="s">${plural(a.songs.length, 'song')}</span></button>`).join('')) : ''}`;
}

function vSearch() {
  return `<header class="top"><h1>Search</h1></header>
  <label class="search-box">${ic('search')}<input id="q" type="search" placeholder="Songs, artists or playlists" value="${esc(searchQ)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label>
  <div id="results">${searchResults()}</div>`;
}
function searchResults() {
  const q = searchQ.trim().toLowerCase();
  if (!q) {
    const artists = artistList();
    if (!artists.length) return `<p class="muted pad">Add some music first, then search it here.</p>`;
    return `<h2 class="sub-h">Browse artists</h2><div class="browse">${artists.map((a) => {
      const c = a.songs.find((s) => s.color)?.color || '#3a3a40';
      return `<button class="browse-tile" style="--c:${c}" data-a="go" data-v="artist" data-name="${esc(a.name)}"><span>${esc(a.name)}</span>${coverImg((a.songs.find((s) => s.hasCover) || a.songs[0]).id)}</button>`;
    }).join('')}</div>`;
  }
  const match = (t) => t.toLowerCase().includes(q);
  const songs = sortSongs(allSongs().filter((s) => match(s.title) || match(s.artist) || match(s.album || '')), 'title');
  const artists = artistList().filter((a) => match(a.name));
  const pls = [...S.playlists.values()].filter((p) => match(p.name));
  if (!songs.length && !artists.length && !pls.length) return `<p class="muted pad">No results for “${esc(searchQ.trim())}”.</p>`;
  let html = '';
  if (artists.length || pls.length) {
    html += `<div class="list">${artists.map((a) => libItem(coverImg((a.songs.find((s) => s.hasCover) || a.songs[0]).id, 'sm round'), a.name, `Artist · ${plural(a.songs.length, 'song')}`, `data-v="artist" data-name="${esc(a.name)}"`)).join('')}
      ${pls.map((p) => libItem(collArt(p.songIds, 'sm'), p.name, `Playlist · ${plural(p.songIds.length, 'song')}`, `data-v="playlist" data-id="${p.id}"`)).join('')}</div>`;
  }
  if (songs.length) html += `<h2 class="sub-h">Songs</h2>${songRows(songs.map((s) => s.id), 'search', { key: 'search', label: 'Search' })}`;
  return html;
}

const libItem = (art, title, sub, attrs) => `<button class="row item" data-a="go" ${attrs}><span class="row-main">${art}<span class="row-txt"><span class="t">${esc(title)}</span><span class="s">${esc(sub)}</span></span></span></button>`;

function vLibrary() {
  const chips = ['playlists', 'artists', 'songs'].map((f) => `<button class="chip${libFilter === f ? ' on' : ''}" data-a="lib-filter" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`).join('');
  let body = '';
  if (libFilter === 'playlists') {
    const pls = [...S.playlists.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    body = `<div class="list">
      ${libItem(likedArt('sm'), 'Liked Songs', `Playlist · ${plural(likedIds().length, 'song')}`, 'data-v="liked"')}
      ${pls.map((p) => libItem(collArt(p.songIds, 'sm'), p.name, `Playlist · ${plural(p.songIds.length, 'song')}`, `data-v="playlist" data-id="${p.id}"`)).join('')}
      <button class="row item" data-a="new-playlist"><span class="row-main"><span class="art ph sm">${ic('plus')}</span><span class="row-txt"><span class="t">Create playlist</span></span></span></button>
    </div>`;
  } else if (libFilter === 'artists') {
    const artists = artistList();
    body = artists.length
      ? `<div class="list">${artists.map((a) => libItem(coverImg((a.songs.find((s) => s.hasCover) || a.songs[0]).id, 'sm round'), a.name, `Artist · ${plural(a.songs.length, 'song')}`, `data-v="artist" data-name="${esc(a.name)}"`)).join('')}</div>`
      : `<p class="muted pad">No artists yet.</p>`;
  } else {
    const ids = sortSongs(allSongs(), songSort).map((s) => s.id);
    const sorts = { added: 'Recently added', title: 'Title', artist: 'Artist' };
    body = `<button class="sort-btn" data-a="sort">${ic('sort', 'tiny')}${sorts[songSort]}</button>
      ${ids.length ? songRows(ids, 'lib', { key: 'songs', label: 'Your library' }) : `<p class="muted pad">No songs yet.</p>`}`;
  }
  return `<header class="top"><h1>Your Library</h1><div class="top-actions">
      <button class="icon-btn" data-a="go" data-v="add" aria-label="Add music">${ic('download')}</button>
      <button class="icon-btn" data-a="new-playlist" aria-label="New playlist">${ic('plus')}</button></div></header>
    <div class="chips">${chips}</div>${body}<p class="storage muted" id="storage"></p>`;
}

function vPlaylist(r) {
  const p = S.playlists.get(r.id);
  if (!p) { stacks[tab].pop(); return (VIEWS[cur().v] || vHome)(cur()); }
  const ids = p.songIds.filter((id) => S.songs.has(id));
  return collection({
    title: p.name, kind: 'Playlist', art: collArt(ids, 'xl'), ids,
    sub: ids.length ? `${plural(ids.length, 'song')} · ${fmtLong(totalDur(ids))}` : 'Empty playlist',
    ctx: { key: 'pl:' + p.id, label: p.name },
    menu: `<button class="icon-btn" data-a="add-songs" data-id="${p.id}" aria-label="Add songs">${ic('plus')}</button><button class="icon-btn" data-a="pl-menu" data-id="${p.id}" aria-label="Playlist options">${ic('more')}</button>`,
    extra: `data-pl="${p.id}"`,
    empty: `<button class="btn" data-a="add-songs" data-id="${p.id}">${ic('plus')}Add songs</button>`,
  });
}
function vLiked() {
  const ids = likedIds();
  return collection({
    title: 'Liked Songs', kind: 'Playlist', art: likedArt('xl'), ids,
    sub: ids.length ? `${plural(ids.length, 'song')} · ${fmtLong(totalDur(ids))}` : '',
    ctx: { key: 'liked', label: 'Liked Songs' },
    color: '#8a2b6e',
    empty: 'Songs you like will appear here. Tap the heart on any song.',
  });
}
function vArtist(r) {
  const ids = sortSongs(allSongs().filter((s) => s.artist === r.name), 'title').map((s) => s.id);
  if (!ids.length) { stacks[tab].pop(); return (VIEWS[cur().v] || vHome)(cur()); }
  const coverId = ids.find((id) => S.songs.get(id).hasCover) || ids[0];
  return collection({
    title: r.name, kind: 'Artist', art: coverImg(coverId, 'xl round'), ids,
    sub: `${plural(ids.length, 'song')} · ${fmtLong(totalDur(ids))}`,
    ctx: { key: 'artist:' + r.name, label: r.name },
  });
}
function vSongs() {
  const ids = newestFirst(allSongs()).map((s) => s.id);
  return collection({
    title: 'All songs', kind: 'Library', art: collArt(ids, 'xl'), ids,
    sub: `${plural(ids.length, 'song')} · ${fmtLong(totalDur(ids))}`,
    ctx: { key: 'songs', label: 'Your library' },
  });
}

function vAdd() {
  return `${backBar()}
  <header class="top"><h1>Add music</h1></header>
  <div class="card-box">
    <h3><span class="step">1</span>Download from YouTube</h3>
    <p class="muted">Easiest: in YouTube or YouTube Music tap <b>Share → ${SHORTCUT_NAME}</b>. Or paste a link here:</p>
    <div class="link-row">
      <input id="yt-link" type="url" inputmode="url" placeholder="https://music.youtube.com/watch?v=…" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="btn sm" data-a="paste">Paste</button>
    </div>
    <button class="btn pri wide" data-a="run-shortcut">${ic('download')}Download</button>
  </div>
  ${inbox.token ? `<div class="card-box">
    <h3><span class="step">${ic('check')}</span>Auto-import is on</h3>
    <p class="muted">Downloaded songs appear here by themselves when you open Tape. Tap <b>Connect a-Shell</b> once after saving the key.</p>
    <button class="btn wide" data-a="sync-now">Check for new songs</button>
    <button class="btn ghost wide" data-a="send-log">Send debug log</button>
    <button class="btn wide" data-a="connect-ashell">Connect a-Shell</button>
    <button class="btn ghost wide" data-a="inbox-off">Turn off auto-import</button>
  </div>` : `<div class="card-box">
    <h3><span class="step">2</span>Turn on auto-import</h3>
    <p class="muted">Skip the Import step: songs go to your private <b>tape-inbox</b> on GitHub and Tape adds them by itself. One-time setup:</p>
    <ol class="mini-steps">
      <li><a href="${TOKEN_URL}" target="_blank" rel="noopener">Make a GitHub key</a>. Under <b>Repository access</b> pick <b>Only select repositories → tape-inbox</b>. Under <b>Permissions</b> set <b>Contents</b> to <b>Read and write</b>. Then <b>Generate</b> and copy it.</li>
      <li>Paste it here and tap Save.</li>
    </ol>
    <div class="link-row">
      <input id="inbox-key" type="password" placeholder="github_pat_…" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button class="btn sm" data-a="save-key">Save</button>
    </div>
  </div>`}
  <div class="card-box">
    <h3>${inbox.token ? '' : '<span class="step">3</span>'}Import by hand</h3>
    <p class="muted">For songs that are already in <b>On My iPhone → a-Shell → Music</b>. Songs you already have are skipped.</p>
    <button class="btn ${inbox.token ? '' : 'pri '}wide" data-a="import">${ic('files')}Import songs</button>
  </div>
  <button class="btn ghost wide" data-a="go" data-v="guide">First time? Set up the downloader</button>`;
}

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new?name=Tape%20inbox&description=Lets%20Tape%20import%20songs%20from%20tape-inbox&contents=write';
const SCRIPT_URL = new URL('addtotape.py', location.href).href;
// a-Shell runs one command per line ("&&" and ";" don't work), so each step is its own command.
const CMD_INSTALL = 'pip install -U yt-dlp mutagen';
const CMD_FOLDER = `curl -fsSL ${SCRIPT_URL} -o ~/Documents/addtotape.py`;
// Runs the newest script from this site every time, so fixes reach the phone by themselves.
const CMD_DL_FULL = `python3 -c "import urllib.request as u;exec(u.urlopen('${SCRIPT_URL}').read())" ""`;
const CMD_DL_SIMPLE ='yt-dlp -f "ba[ext=m4a]" --no-playlist -o "%(artist,uploader)s - %(title)s.%(ext)s"';
const code = (c) => `<div class="code"><code>${esc(c)}</code><button class="icon-btn" data-a="copy" data-text="${esc(c)}" aria-label="Copy">${ic('copy')}</button></div>`;

function vGuide() {
  return `${backBar()}
  <header class="top"><h1>Setup</h1></header>
  <p class="muted lead">One-time setup, about 5 minutes. After this, adding a song is just: Share → ${SHORTCUT_NAME}.</p>
  <ol class="guide">
    <li><h3>Install a-Shell</h3><p>Free app on the App Store, by Nicolas Holzschuch. It runs the downloader on your iPhone.</p></li>
    <li><h3>Install the downloader</h3><p>Open a-Shell and run these two commands (tap to copy, paste, press return):</p>${code(CMD_INSTALL)}${code(CMD_FOLDER)}
      <p>Then turn on auto-import in <b>Add music</b> and paste its a-Shell setup too.</p></li>
    <li><h3>Make the Shortcut</h3>
      <p>Open <b>Shortcuts</b> → <b>+</b>. Name it <b>${SHORTCUT_NAME}</b> (exact name, so the Download button here can find it).</p>
      <p>Tap the <b>ⓘ</b> → turn on <b>Show in Share Sheet</b>. At the top set it to receive <b>URLs</b> and <b>Text</b>; if there's no input, <b>Get Clipboard</b>.</p>
      <p>Add a-Shell's <b>Execute Long Command</b> action (it runs in the app, which the downloader needs). <b>Copy</b> this command and <b>paste</b> it into the command box. Don't type it: iOS turns the quotes and <code class="inline">--</code> into curly quotes and dashes, which breaks it.</p>
      ${code(CMD_DL_FULL)}
      <p>Right before the last quote, insert the <b>Shortcut Input</b> variable, so the end reads <code class="inline">"Shortcut Input"</code>.</p></li>
    <li><h3>Try it</h3><p>In YouTube Music, open a song → <b>Share</b> → <b>${SHORTCUT_NAME}</b>, or paste a link in <b>Add music</b> and tap Download. When it finishes, iOS may ask to let the shortcut output text: either answer is fine. Come back to Tape and the song is there (with auto-import off: <b>Import</b>).</p></li>
  </ol>
  <div class="card-box">
    <h3>If something fails</h3>
    <p class="muted">YouTube changes often. First update the downloader in a-Shell:</p>${code(CMD_INSTALL)}
    <p class="muted">If it complains about ffmpeg or thumbnails, use this simpler line instead (no cover art, title and artist still come from the file name):</p>${code(CMD_DL_SIMPLE)}
  </div>
  <div class="card-box">
    <h3>Install Tape on your Home Screen</h3>
    <p class="muted">Open this page in Safari → <b>Share</b> → <b>Add to Home Screen</b>. Launch it from there: it works offline and never expires. Your songs are also kept in a-Shell's Music folder as a backup.</p>
  </div>`;
}

const VIEWS = { home: vHome, search: vSearch, library: vLibrary, playlist: vPlaylist, liked: vLiked, artist: vArtist, songs: vSongs, add: vAdd, guide: vGuide };

function render() {
  lists = {};
  const r = cur();
  $('#view').innerHTML = (VIEWS[r.v] || vHome)(r);
  $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (r.v === 'library') showStorage();
}

async function showStorage() {
  if (!navigator.storage?.estimate) return;
  const { usage } = await navigator.storage.estimate();
  const el = $('#storage');
  if (el) el.textContent = `${plural(S.songs.size, 'song')} · ${(usage / 1048576).toFixed(0)} MB on this device`;
}

/* ---------- sheets, dialogs, toast ---------- */
let sheetHandler = null;
function openSheet(html, handler) {
  const sh = $('#sheet');
  const wasOpen = document.body.classList.contains('sheet-open');
  const h0 = wasOpen ? sh.offsetHeight : 0;
  sh.innerHTML = `<div class="grabber"></div>${html}`;
  sheetHandler = handler;
  document.body.classList.add('sheet-open');
  // Swapping one sheet for another (e.g. song menu -> playlists): resize smoothly instead of jumping.
  if (wasOpen && !reduceMotion.matches) {
    const h1 = sh.offsetHeight;
    if (Math.abs(h1 - h0) > 2) sh.animate([{ height: `${h0}px` }, { height: `${h1}px` }], { duration: 440, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' });
  }
}
function closeSheet() {
  document.body.classList.remove('sheet-open');
  sheetHandler = null;
}
const opt = (act, icon, label, cls = '', attrs = '') => `<button class="opt ${cls}" data-s="${act}" ${attrs}>${ic(icon)}<span>${label}</span></button>`;
const sheetHead = (s) => `<div class="sheet-head">${coverImg(s.id, 'sm')}<span class="row-txt"><span class="t">${esc(s.title)}</span><span class="s">${esc(s.artist)}</span></span></div>`;

function promptSheet(title, value = '', ok = 'Save') {
  return new Promise((resolve) => {
    openSheet(`<form class="form" data-form><h3>${esc(title)}</h3><input name="v" value="${esc(value)}" ${/^\d+$/.test(value) ? 'inputmode="numeric" pattern="[0-9]*"' : ''} autocomplete="off" required><div class="form-actions"><button type="button" class="btn" data-s="cancel">Cancel</button><button class="btn pri">${esc(ok)}</button></div></form>`, (act) => { if (act === 'cancel') { resolve(null); closeSheet(); } });
    const form = $('#sheet form');
    form.onsubmit = (e) => { e.preventDefault(); const v = form.v.value.trim(); closeSheet(); resolve(v || null); };
    const input = form.v;
    input.focus();
    input.select();
  });
}
function confirmSheet(title, body, ok) {
  return new Promise((resolve) => {
    openSheet(`<div class="form"><h3>${esc(title)}</h3><p class="muted">${esc(body)}</p><div class="form-actions"><button class="btn" data-s="no">Cancel</button><button class="btn danger" data-s="yes">${esc(ok)}</button></div></div>`, (act) => { closeSheet(); resolve(act === 'yes'); });
  });
}

let toastTimer;
function toast(msg, ms = 2200) {
  const t = $('#toast');
  const wasShown = t.classList.contains('show');
  t.textContent = msg;
  t.classList.add('show');
  if (wasShown) { t.classList.remove('bump'); void t.offsetWidth; t.classList.add('bump'); }
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/* ---------- song & playlist actions ---------- */
async function toggleLike(id) {
  const s = S.songs.get(id);
  s.liked = !s.liked;
  s.likedAt = s.liked ? Date.now() : 0;
  await saveSong(s);
  toast(s.liked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
  refresh();
  if (s.liked) $$('.like-btn').forEach((b) => { b.classList.add('like-pop'); setTimeout(() => b.classList.remove('like-pop'), 500); });
}

async function newPlaylist(withSong) {
  const name = await promptSheet('Give your playlist a name', `My playlist #${S.playlists.size + 1}`, 'Create');
  if (!name) return null;
  const p = { id: uid(), name, songIds: withSong ? [withSong] : [], createdAt: Date.now(), updatedAt: Date.now() };
  S.playlists.set(p.id, p);
  await savePlaylist(p);
  return p;
}

function addToPlaylistSheet(songId) {
  const pls = [...S.playlists.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  openSheet(`<h3 class="sheet-title">Add to playlist</h3>
    ${opt('new', 'plus', 'New playlist')}
    ${pls.map((p) => `<button class="opt" data-s="pl" data-id="${p.id}">${collArt(p.songIds, 'xs')}<span>${esc(p.name)}</span></button>`).join('')}`,
  async (act, d) => {
    if (act === 'new') {
      const p = await newPlaylist(songId);
      if (p) toast(`Added to ${p.name}`);
      refresh();
      return;
    }
    const p = S.playlists.get(d.id);
    closeSheet();
    if (p.songIds.includes(songId)) return toast(`Already in ${p.name}`);
    p.songIds.push(songId);
    await savePlaylist(p);
    toast(`Added to ${p.name}`);
    refresh();
  });
}

function songMenu(id, plId) {
  const s = S.songs.get(id);
  if (!s) return;
  openSheet(`${sheetHead(s)}
    ${opt('like', s.liked ? 'heartF' : 'heart', s.liked ? 'Remove from Liked Songs' : 'Add to Liked Songs', s.liked ? 'acc' : '')}
    ${opt('add-pl', 'plus', 'Add to playlist')}
    ${plId ? opt('rm-pl', 'x', 'Remove from this playlist') : ''}
    ${opt('next', 'next', 'Play next')}
    ${opt('queue', 'queue', 'Add to queue')}
    ${opt('artist', 'user', 'Go to artist')}
    ${opt('edit', 'edit', 'Edit details')}
    ${opt('delete', 'trash', 'Delete from library', 'danger')}`,
  async (act) => {
    if (act === 'add-pl') return addToPlaylistSheet(id);
    closeSheet();
    if (act === 'like') toggleLike(id);
    else if (act === 'next') { playNext(id); toast('Playing next'); }
    else if (act === 'queue') { addToQueue(id); toast('Added to queue'); }
    else if (act === 'artist') { closeNow(); go({ v: 'artist', name: s.artist }); }
    else if (act === 'edit') editSong(id);
    else if (act === 'rm-pl') {
      const p = S.playlists.get(plId);
      p.songIds = p.songIds.filter((x) => x !== id);
      await savePlaylist(p);
      toast(`Removed from ${p.name}`);
      refresh();
    } else if (act === 'delete') {
      if (await confirmSheet('Delete this song?', `“${s.title}” will be removed from Tape and every playlist. The copy in a-Shell's Music folder stays.`, 'Delete')) deleteSong(id);
    }
  });
}

function editSong(id) {
  const s = S.songs.get(id);
  openSheet(`<form class="form"><h3>Edit details</h3>
    <label>Title<input name="title" value="${esc(s.title)}" required></label>
    <label>Artist<input name="artist" value="${esc(s.artist)}" required></label>
    <label>Album<input name="album" value="${esc(s.album || '')}"></label>
    <div class="form-actions"><button type="button" class="btn" data-s="cancel">Cancel</button><button class="btn pri">Save</button></div></form>`,
  () => closeSheet());
  const f = $('#sheet form');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const el = f.elements;
    s.title = el.title.value.trim() || s.title;
    s.artist = el.artist.value.trim() || s.artist;
    s.album = el.album.value.trim();
    await saveSong(s);
    closeSheet();
    refresh();
    updateNowUI();
  };
}

async function deleteSong(id) {
  const wasCurrent = currentId() === id;
  S.songs.delete(id);
  await Promise.all([db.del('songs', id), db.del('audio', id), db.del('covers', id)]);
  for (const p of S.playlists.values()) {
    if (p.songIds.includes(id)) { p.songIds = p.songIds.filter((x) => x !== id); await savePlaylist(p); }
  }
  const curIdx = P.idx;
  P.base = P.base.filter((x) => x !== id);
  const before = P.queue.slice(0, curIdx).filter((x) => x === id).length;
  P.queue = P.queue.filter((x) => x !== id);
  P.idx = Math.max(0, curIdx - before);
  if (wasCurrent) {
    audio.pause();
    audio.removeAttribute('src');
    P.loadedId = null;
    if (P.queue.length) await load(Math.min(P.idx, P.queue.length - 1), false);
    else P.idx = -1;
  }
  toast('Deleted');
  saveSession();
  updateNowUI();
  refresh();
}

function playlistMenu(id) {
  const p = S.playlists.get(id);
  openSheet(`<h3 class="sheet-title">${esc(p.name)}</h3>${opt('add', 'plus', 'Add songs')}${opt('rename', 'edit', 'Rename')}${opt('delete', 'trash', 'Delete playlist', 'danger')}`, async (act) => {
    if (act === 'add') return addSongsSheet(id);
    if (act === 'rename') {
      const name = await promptSheet('Rename playlist', p.name);
      if (name) { p.name = name; await savePlaylist(p); refresh(); }
    } else if (act === 'delete') {
      closeSheet();
      if (await confirmSheet('Delete playlist?', `“${p.name}” will be deleted. The songs stay in your library.`, 'Delete')) {
        S.playlists.delete(id);
        await db.del('playlists', id);
        toast('Playlist deleted');
        back();
      }
    }
  });
}

function addSongsSheet(plId) {
  const p = S.playlists.get(plId);
  const songs = sortSongs(allSongs(), 'title');
  const draw = () => songs.map((s) => {
    const inside = p.songIds.includes(s.id);
    return `<button class="opt song-opt" data-s="toggle" data-id="${s.id}">${coverImg(s.id, 'xs')}<span class="row-txt"><span class="t">${esc(s.title)}</span><span class="s">${esc(s.artist)}</span></span>${ic(inside ? 'check' : 'plus', inside ? 'acc' : '')}</button>`;
  }).join('');
  openSheet(`<h3 class="sheet-title">Add to ${esc(p.name)}</h3><div id="add-list">${songs.length ? draw() : '<p class="muted pad">No songs in your library yet.</p>'}</div><button class="btn pri wide" data-s="done">Done</button>`, async (act, d) => {
    if (act === 'done') { closeSheet(); refresh(); return; }
    p.songIds = p.songIds.includes(d.id) ? p.songIds.filter((x) => x !== d.id) : [...p.songIds, d.id];
    await savePlaylist(p);
    $('#add-list').innerHTML = draw();
  });
}

/* ---------- import ---------- */
function mimeFor(name, type) {
  const ext = name.split('.').pop().toLowerCase();
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'aac') return 'audio/aac';
  if (['m4a', 'mp4'].includes(ext)) return 'audio/mp4';
  return type || 'audio/mp4';
}

async function processCover({ bytes, mime }) {
  try {
    const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
    const side = Math.min(bmp.width, bmp.height);
    const size = Math.min(600, side);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    // Average colour for backgrounds.
    const s = document.createElement('canvas');
    s.width = s.height = 8;
    const sg = s.getContext('2d');
    sg.drawImage(c, 0, 0, 8, 8);
    const px = sg.getImageData(0, 0, 8, 8).data;
    let r = 0, gr = 0, b = 0;
    for (let i = 0; i < px.length; i += 4) { r += px[i]; gr += px[i + 1]; b += px[i + 2]; }
    const n = px.length / 4;
    const color = vivid(r / n, gr / n, b / n);
    return { buf: await blob.arrayBuffer(), type: 'image/jpeg', color };
  } catch (e) {
    console.warn('Cover failed', e);
    return null;
  }
}
// Keep background colours rich but not too bright, so white text stays readable.
function vivid(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const k = l > 110 ? 110 / l : l < 50 ? 50 / Math.max(l, 1) : 1;
  const mean = (r + g + b) / 3;
  const sat = (v) => Math.max(0, Math.min(255, (mean + (v - mean) * 1.35) * k));
  return `rgb(${sat(r) | 0},${sat(g) | 0},${sat(b) | 0})`;
}

function probeDuration(blob) {
  return new Promise((resolve) => {
    const a = new Audio();
    const url = URL.createObjectURL(blob);
    const done = (v) => { URL.revokeObjectURL(url); resolve(v); };
    a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => done(0);
    setTimeout(() => done(0), 6000);
    a.src = url;
  });
}

const fileKeyFor = (name, size) => `${name}|${size}`;

// Saves one song (file bytes) into the library.
async function addSong(name, buf, typeHint, order = 0) {
  const type = mimeFor(name, typeHint);
  const tags = readTags(buf, name);
  const duration = tags.duration || await probeDuration(new Blob([buf], { type }));
  const cover = tags.cover ? await processCover(tags.cover) : null;
  const id = uid();
  const song = {
    id, title: tags.title, artist: tags.artist, album: tags.album, duration,
    addedAt: Date.now() + order, lastPlayedAt: 0, playCount: 0, liked: false, likedAt: 0,
    fileKey: fileKeyFor(name, buf.byteLength), size: buf.byteLength, hasCover: !!cover, color: cover?.color || null,
  };
  await db.put('audio', { buf, type }, id);
  if (cover) await db.put('covers', { buf: cover.buf, type: cover.type }, id);
  await saveSong(song);
  S.songs.set(id, song);
  return song;
}

async function importFiles(files) {
  files = [...files];
  if (!files.length) return;
  navigator.storage?.persist?.();
  const have = new Set(allSongs().map((s) => s.fileKey));
  let added = 0, skipped = 0, failed = 0;
  for (const [i, f] of files.entries()) {
    toast(`Importing ${i + 1} of ${files.length}…`, 0);
    const fileKey = fileKeyFor(f.name, f.size);
    if (have.has(fileKey)) { skipped++; continue; }
    try {
      await addSong(f.name, await f.arrayBuffer(), f.type, i);
      have.add(fileKey);
      added++;
    } catch (e) {
      console.error('Import failed', f.name, e);
      failed++;
    }
  }
  const parts = [];
  if (added) parts.push(`Added ${plural(added, 'song')}`);
  if (skipped) parts.push(`${skipped} already in library`);
  if (failed) parts.push(`${failed} failed`);
  toast(parts.join(' · ') || 'Nothing to import', 3500);
  render();
}

/* ---------- auto-import from the private inbox ---------- */
let syncing = false;
async function syncInbox({ quiet = true } = {}) {
  if (!inbox.token || syncing || !navigator.onLine) return 0;
  syncing = true;
  let added = 0;
  try {
    const items = await listInbox();
    if (!items.length) { if (!quiet) toast('No new songs yet'); return 0; }
    navigator.storage?.persist?.();
    const have = new Set(allSongs().map((s) => s.fileKey));
    let failed = 0;
    for (const [i, item] of items.entries()) {
      toast(items.length > 1 ? `Adding new songs… ${i + 1} of ${items.length}` : 'Adding new song…', 0);
      try {
        const name = originalName(item.name);
        if (!have.has(fileKeyFor(name, item.size))) {
          const song = await addSong(name, await fetchSong(item), '', i);
          have.add(song.fileKey);
          added++;
        }
        await removeSong(item); // only after the song is safely saved
      } catch (e) {
        console.error('Inbox import failed', item.name, e);
        failed++;
      }
    }
    if (!failed && !(await listInbox()).length) resetHistory().catch((e) => console.warn('Inbox reset failed', e));
    toast([added && `Added ${plural(added, 'new song')}`, failed && `${failed} couldn't be added`].filter(Boolean).join(' · ') || 'No new songs yet', 3500);
    refresh();
  } catch (e) {
    console.warn('Inbox check failed', e);
    if (e.status === 401) toast('Auto-import key expired or wrong. Add a new one in Add music.', 4000);
    else if (!quiet) toast("Couldn't check for new songs");
  } finally {
    syncing = false;
  }
  return added;
}

// Check right away, then a couple more times in case a download is still uploading.
let followUps = [];
function syncSoon() {
  followUps.forEach(clearTimeout);
  syncInbox();
  followUps = [15000, 45000].map((ms) => setTimeout(syncInbox, ms));
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncSoon(); });
window.addEventListener('online', () => syncInbox());

async function saveInboxKey(key) {
  inbox.token = key;
  try {
    await checkInbox();
    toast('Auto-import is on');
    render();
    syncInbox();
  } catch (e) {
    inbox.token = '';
    toast(e.status === 401 ? 'That key was not accepted. Copy it again from GitHub.'
      : e.status === 404 ? 'That key can\'t see the tape-inbox repo. Give it access to tape-inbox.'
      : 'Could not reach GitHub. Check your connection.', 4500);
  }
}

/* ---------- player ---------- */
const audio = $('#audio');
const P = { base: [], queue: [], idx: -1, shuffle: false, repeat: 'off', ctx: { key: '', label: '' }, loadedId: null, url: null, pre: { id: null, url: null } };
const currentId = () => P.queue[P.idx];
let loadToken = 0;
let restorePos = 0;

// iOS only lets an <audio> element start playing from a tap. Playing a tiny silent clip
// during the tap "unlocks" the element so the real song can start a moment later.
const silentUrl = (() => {
  const n = 400, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
})();
let unlocked = false;
function unlock() {
  if (unlocked) return;
  unlocked = true;
  audio.src = silentUrl;
  audio.play().catch(() => { unlocked = false; });
}
const isSilent = () => audio.src === silentUrl;

async function audioUrl(id) {
  const rec = await db.get('audio', id);
  return URL.createObjectURL(new Blob([rec.buf], { type: rec.type }));
}

function shuffled(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function playList(ids, start = 0, opts = {}) {
  ids = [...new Set(ids)].filter((id) => S.songs.has(id));
  if (!ids.length) return;
  unlock();
  P.shuffle = opts.shuffle ?? P.shuffle;
  P.ctx = opts.ctx || { key: '', label: '' };
  P.base = ids;
  if (P.shuffle) {
    const first = start >= 0 ? ids[start] : ids[(Math.random() * ids.length) | 0];
    P.queue = [first, ...shuffled(ids.filter((x) => x !== first))];
    P.idx = 0;
  } else {
    P.queue = [...ids];
    P.idx = Math.max(0, start);
  }
  if (P.ctx.key.startsWith('pl:')) {
    const p = S.playlists.get(P.ctx.key.slice(3));
    if (p) { p.playedAt = Date.now(); db.put('playlists', p); }
  }
  load(P.idx, true);
}

async function load(i, autoplay = true, startAt = 0) {
  dlog('load', { i, of: P.queue.length, autoplay, startAt, pre: P.pre.id === P.queue[i] });
  P.idx = i;
  const id = P.queue[i];
  const s = S.songs.get(id);
  if (!s) return;
  const token = ++loadToken;
  restorePos = startAt; // remembered until the song has really moved to startAt
  clearTimeout(holdTimer);
  let url;
  if (P.pre.id === id && P.pre.url) { url = P.pre.url; P.pre = { id: null, url: null }; }
  else {
    url = await audioUrl(id);
    if (token !== loadToken) { URL.revokeObjectURL(url); return; }
  }
  if (P.url) URL.revokeObjectURL(P.url);
  P.url = url;
  P.loadedId = id;
  audio.loop = false;
  audio.src = url;
  if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = startAt; }, { once: true });
  if (autoplay) {
    audio.play().catch((e) => { dlog('play() failed', e.name, e.message); console.warn('play() blocked', e); });
    s.lastPlayedAt = Date.now();
    s.playCount = (s.playCount || 0) + 1;
    saveSong(s);
  }
  updateNowUI();
  setMediaSession(s);
  saveSession();
  preloadNext();
}

// Prepare the next song ahead of time so it can start instantly, even with the screen locked.
async function preloadNext() {
  // On the last song, line up more songs now so the next one is ready even with the screen locked.
  if (P.idx + 1 >= P.queue.length && P.repeat !== 'all' && P.queue.length) keepGoing();
  const nextIdx = P.idx + 1 < P.queue.length ? P.idx + 1 : P.repeat === 'all' ? 0 : -1;
  const id = nextIdx >= 0 ? P.queue[nextIdx] : null;
  if (P.pre.id === id) return;
  if (P.pre.url) URL.revokeObjectURL(P.pre.url);
  P.pre = { id: null, url: null };
  if (!id || id === P.loadedId) return;
  const url = await audioUrl(id);
  if (P.pre.url) URL.revokeObjectURL(P.pre.url);
  P.pre = { id, url };
}

function togglePlay() {
  if (!P.queue.length) return;
  if (!P.loadedId || isSilent()) { unlock(); load(P.idx, true, restorePos); return; }
  if (audio.paused) audio.play(); else audio.pause();
}
// Lock screen, Control Centre and headphones: Play always plays and Pause always pauses, never a toggle.
function resume() {
  if (!P.queue.length) return;
  if (!P.loadedId || isSilent()) return togglePlay();
  if (audio.paused) audio.play();
}
// iPhone freezes a home-screen web app a few seconds after its sound stops in the background, and a frozen app
// can't answer the lock-screen Play button (WebKit bug 243258). So a pause from the lock screen keeps the audio
// running with silence for up to 10 minutes and remembers where the song was; Play then picks the song back up.
const HOLD_MS = 10 * 60 * 1000;
let holdTimer = 0;
function pauseFromSystem() {
  if (!P.loadedId || isSilent()) return;
  audio.pause();
  if (document.visibilityState !== 'hidden') return;
  restorePos = audio.currentTime;
  audio.loop = true;
  audio.src = silentUrl;
  audio.play().catch(() => {});
  showHeldPos();
  saveSession();
  clearTimeout(holdTimer);
  holdTimer = setTimeout(endHold, HOLD_MS);
}
function endHold() {
  clearTimeout(holdTimer);
  if (isSilent() && audio.loop) { audio.loop = false; audio.pause(); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') endHold(); });
// While no song is loaded (paused in the background, or just reopened) the position lives in restorePos.
function showHeldPos() {
  const d = S.songs.get(currentId())?.duration || 0;
  $('#seek').value = d ? Math.round((restorePos / d) * 1000) : 0;
  $('#t-cur').textContent = fmt(restorePos);
  $('#t-left').textContent = '-' + fmt(d - restorePos);
  $('#mini-bar').style.transform = `scaleX(${d ? restorePos / d : 0})`;
  if (d && 'mediaSession' in navigator && navigator.mediaSession.setPositionState) {
    try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(restorePos, d), playbackRate: 1 }); } catch {}
  }
}
function setHeldPos(t) {
  const d = S.songs.get(currentId())?.duration || 0;
  restorePos = Math.max(0, d ? Math.min(t, Math.max(0, d - 0.5)) : t);
  showHeldPos();
  saveSession();
}
function next(auto = false) {
  P.lastMove = 1;
  dlog('next', { auto, idx: P.idx, of: P.queue.length, repeat: P.repeat });
  if (!P.queue.length) return;
  let i = P.idx + 1;
  if (i >= P.queue.length) {
    if (P.repeat === 'all') i = 0;
    else if (!keepGoing()) i = 0; // whole library already queued: start it over
  }
  if (!auto) unlock();
  load(i, true);
}
// Like Spotify's autoplay: when the list runs out, carry on with the rest of the library
// (shuffled) instead of stopping. Returns false if every song is already in the queue.
function keepGoing() {
  const queued = new Set(P.queue);
  const rest = shuffled(allSongs().map((s) => s.id).filter((id) => !queued.has(id)));
  if (!rest.length) return false;
  P.queue.push(...rest);
  P.base.push(...rest);
  dlog('autoplay: added', rest.length, 'songs');
  saveSession();
  return true;
}
function prev() {
  P.lastMove = -1;
  dlog('prev', { idx: P.idx, of: P.queue.length });
  if (!P.queue.length) return;
  const held = !P.loadedId || isSilent();
  if ((held ? restorePos : audio.currentTime) > 3) { if (held) setHeldPos(0); else audio.currentTime = 0; return; }
  let i = P.idx - 1;
  if (i < 0) i = P.repeat === 'all' ? P.queue.length - 1 : 0;
  unlock();
  load(i, true);
}
function toggleShuffle() {
  P.shuffle = !P.shuffle;
  const id = currentId();
  if (id) {
    if (P.shuffle) { P.queue = [id, ...shuffled(P.base.filter((x) => x !== id))]; P.idx = 0; }
    else { P.queue = [...P.base]; P.idx = Math.max(0, P.base.indexOf(id)); }
    preloadNext();
  }
  toast(P.shuffle ? 'Shuffle on' : 'Shuffle off', 1200);
  updateModes();
  saveSession();
  $$('[data-a="shuffle-list"]').forEach((b) => b.classList.toggle('on', P.shuffle));
}
function cycleRepeat() {
  P.repeat = { off: 'all', all: 'one', one: 'off' }[P.repeat];
  toast({ off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }[P.repeat], 1200);
  updateModes();
  saveSession();
  preloadNext();
}
function playNext(id) {
  if (!P.queue.length) return playList([id], 0);
  P.queue.splice(P.idx + 1, 0, id);
  const bi = P.base.indexOf(currentId());
  P.base.splice(bi + 1, 0, id);
  preloadNext();
  saveSession();
}
function addToQueue(id) {
  if (!P.queue.length) return playList([id], 0);
  P.queue.push(id);
  P.base.push(id);
  preloadNext();
  saveSession();
}

// Debug log of what the audio element does.
['play', 'playing', 'pause', 'ended', 'error', 'stalled', 'waiting', 'emptied', 'loadedmetadata', 'durationchange'].forEach((ev) => {
  audio.addEventListener(ev, () => dlog('audio', ev, {
    t: Math.round(audio.currentTime * 10) / 10, d: Math.round((audio.duration || 0) * 10) / 10,
    src: isSilent() ? 'silence' : audio.src ? 'song' : 'none', loop: audio.loop, idx: P.idx, err: audio.error?.code,
  }));
});
audio.addEventListener('ended', () => {
  if (isSilent()) return;
  if (sleepAfterSong()) return;
  if (P.repeat === 'one') { audio.currentTime = 0; audio.play(); return; }
  next(true);
});
audio.addEventListener('play', updatePlayState);
audio.addEventListener('pause', updatePlayState);
let seeking = false;
let lastSave = 0;
audio.addEventListener('timeupdate', () => {
  if (sleep.at) { checkSleep(); updateSleepUI(); }
  if (isSilent()) return;
  const d = audio.duration || S.songs.get(currentId())?.duration || 0;
  const t = audio.currentTime;
  if (t > 0) restorePos = 0; // the song is really playing now, so its own position is the one to save
  $('#mini-bar').style.transform = `scaleX(${d ? t / d : 0})`;
  if (!seeking) {
    $('#seek').value = d ? Math.round((t / d) * 1000) : 0;
    $('#t-cur').textContent = fmt(t);
    $('#t-left').textContent = '-' + fmt(d - t);
  }
  const now = Date.now();
  if (now - lastSave > 4000) {
    lastSave = now;
    saveSession();
    syncPosition();
  }
});
// Tell the lock screen where playback is, so its progress bar is right straight after a jump.
function syncPosition() {
  const d = audio.duration;
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState || isSilent() || !isFinite(d) || !d) return;
  try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(audio.currentTime, d), playbackRate: audio.playbackRate || 1 }); } catch {}
}
audio.addEventListener('seeked', syncPosition);
audio.addEventListener('loadedmetadata', syncPosition);
// Jump back or forward a number of seconds (lock screen, Control Centre, headphones).
function seekBy(sec) {
  if (!currentId()) return;
  if (!P.loadedId || isSilent()) return setHeldPos(restorePos + sec);
  const d = audio.duration;
  let t = audio.currentTime + sec;
  if (isFinite(d) && d) t = Math.min(t, Math.max(0, d - 0.5));
  audio.currentTime = Math.max(0, t);
}
const seek = $('#seek');
seek.addEventListener('input', () => {
  seeking = true;
  const d = audio.duration || S.songs.get(currentId())?.duration || 0;
  const t = (seek.value / 1000) * d;
  $('#t-cur').textContent = fmt(t);
  $('#t-left').textContent = '-' + fmt(d - t);
});
seek.addEventListener('change', () => {
  seeking = false;
  if (!currentId()) return;
  if (!P.loadedId || isSilent()) return setHeldPos((seek.value / 1000) * (S.songs.get(currentId())?.duration || 0));
  const d = audio.duration || 0;
  if (d) audio.currentTime = (seek.value / 1000) * d;
});

/* lock screen / control centre */
async function setMediaSession(s) {
  if (!('mediaSession' in navigator)) return;
  const meta = { title: s.title, artist: s.artist, album: s.album || '' };
  navigator.mediaSession.metadata = new MediaMetadata(meta);
  if (!s.hasCover) return;
  const rec = await db.get('covers', s.id);
  if (!rec || currentId() !== s.id) return;
  const dataUrl = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(new Blob([rec.buf], { type: rec.type })); });
  navigator.mediaSession.metadata = new MediaMetadata({ ...meta, artwork: [{ src: dataUrl, sizes: '600x600', type: 'image/jpeg' }] });
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const set = (a, fn) => { try { ms.setActionHandler(a, (e) => { dlog('lockscreen', a, e?.seekTime ?? e?.seekOffset ?? ''); fn(e); }); } catch {} };
  set('play', () => resume());
  // While paused in the background the lock screen may still show a Pause button; tapping it should play.
  set('pause', () => (isSilent() && audio.loop ? resume() : pauseFromSystem()));
  set('stop', () => pauseFromSystem());
  set('previoustrack', () => prev());
  set('nexttrack', () => next());
  set('seekto', (e) => {
    if (e.seekTime == null || !currentId()) return;
    if (!P.loadedId || isSilent()) setHeldPos(e.seekTime); else audio.currentTime = e.seekTime;
  });
  // No seekbackward/seekforward handlers on purpose: with them the iPhone lock screen shows
  // 10-second skip buttons instead of Previous/Next song.
}

function saveSession() {
  localStorage.setItem('tape.session', JSON.stringify({
    base: P.base, queue: P.queue, idx: P.idx, shuffle: P.shuffle, repeat: P.repeat, ctx: P.ctx,
    pos: !P.loadedId || isSilent() ? restorePos : audio.currentTime || restorePos,
  }));
}
function restoreSession() {
  try {
    const s = JSON.parse(localStorage.getItem('tape.session') || 'null');
    if (!s) return;
    P.base = s.base.filter((id) => S.songs.has(id));
    P.queue = s.queue.filter((id) => S.songs.has(id));
    P.idx = Math.min(Math.max(0, P.queue.indexOf(s.queue[s.idx])), P.queue.length - 1);
    P.shuffle = !!s.shuffle;
    P.repeat = s.repeat || 'off';
    P.ctx = s.ctx || P.ctx;
    restorePos = s.pos || 0;
    const song = S.songs.get(currentId());
    if (song) {
      setMediaSession(song);
      showHeldPos();
    }
  } catch (e) { console.warn(e); }
}

/* ---------- sleep timer ---------- */
// Stop after some minutes, or after a number of songs (counting the one playing now).
const sleep = { at: 0, songs: 0, timer: 0 };
const sleepOn = () => !!(sleep.at || sleep.songs);
function setSleep(minutes, songs = 0) {
  clearTimeout(sleep.timer);
  sleep.songs = songs;
  sleep.at = minutes ? Date.now() + minutes * 60000 : 0;
  if (minutes) sleep.timer = setTimeout(checkSleep, minutes * 60000 + 200);
  dlog('sleep timer', { minutes, songs });
  updateSleepUI();
}
// Also checked on every playback tick, in case the phone delays the timeout in the background.
function checkSleep() {
  if (sleep.at && Date.now() >= sleep.at) sleepNow();
}
// Called when a song finishes. Returns true if the timer stopped the music.
function sleepAfterSong() {
  if (!sleep.songs) return false;
  sleep.songs -= 1;
  if (sleep.songs > 0) { updateSleepUI(); return false; }
  sleepNow();
  return true;
}
function sleepNow() {
  setSleep(0);
  if (!audio.paused && !isSilent()) audio.pause();
  toast('Sleep timer: music stopped', 3000);
}
function sleepLabel() {
  if (sleep.songs === 1) return 'End of song';
  if (sleep.songs > 1) return `${sleep.songs} songs`;
  if (!sleep.at) return '';
  const left = Math.max(1, Math.ceil((sleep.at - Date.now()) / 60000));
  return left < 60 ? `${left} min` : `${Math.floor(left / 60)}h ${left % 60}m`;
}
function updateSleepUI() {
  const b = $('#btn-sleep');
  b.innerHTML = ic('moon') + (sleepLabel() ? `<span>${sleepLabel()}</span>` : '');
  b.classList.toggle('on', sleepOn());
}
// One sheet, two modes (like the Clock app's timer): stop after some minutes, or after some songs.
const sleepPick = { mode: 'time', minutes: 30, songs: 3 };
const SLEEP_PRESETS = { time: [15, 30, 45, 60, 90], songs: [1, 2, 3, 5, 10] };
const presetLabel = (mode, n) => (mode === 'songs' ? String(n) : n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60}` : ''}`);
const clockIn = (min) => new Date(Date.now() + min * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// Odometer text: a list of [text, kind] parts. kind 'n' = rolling characters, 'u' = small unit, 't' = plain text.
function sleepBig(mode, v) {
  if (mode === 'songs') return [[String(v), 'n'], [v === 1 ? 'song' : 'songs', 'u']];
  if (v < 60) return [[String(v), 'n'], ['min', 'u']];
  return v % 60 ? [[String(Math.floor(v / 60)), 'n'], ['h', 'u'], [String(v % 60), 'n'], ['min', 'u']] : [[String(v / 60), 'n'], ['h', 'u']];
}
const sleepNote = (mode, v) => (mode === 'songs'
  ? (v === 1 ? [['Stops when this song ends', 't']] : [['This song and ', 't'], [String(v - 1), 'n'], [' more', 't']])
  : [['Stops at ', 't'], [clockIn(v), 'n']]);

/* ---------- odometer ---------- */
// Each character has its own slot. Only characters that change roll (up when the value grows, down when
// it shrinks). When the number gains or loses a digit, the leaving digit is lifted out of the layout and
// rolls away in place, while everything else slides to its new spot (FLIP: measure before and after,
// animate the difference with a transform), so nothing drifts or jumps.
// Gentle ease-out (easeOutQuad): moves the moment you tap, glides for ~0.45 s, then settles softly.
// (A sharper curve finished 98% of the move in the first 300 ms and felt instant; ease-in-out felt laggy.)
const ODO_MS = 900;
const ODO_STAGGER = 100;
const ODO_EASE = 'cubic-bezier(0.5, 1, 0.89, 1)';
const odoSlot = (ch) => `<span class="slot"><span class="d">${esc(ch)}</span></span>`;
const odoPart = ([text, kind]) => (kind === 'n'
  ? `<span class="odo-n">${[...text].map(odoSlot).join('')}</span>`
  : kind === 'u' ? `<small class="odo-u">${esc(text)}</small>` : `<span class="odo-t">${esc(text)}</span>`);
const odoHTML = (parts) => parts.map(odoPart).join('');

function setOdo(el, parts, dir) {
  dir = dir || 1;
  const prev = el._parts;
  el._parts = parts;
  const sameShape = prev && prev.length === parts.length
    && prev.every((p, i) => p[1] === parts[i][1] && (p[1] === 'n' || p[0] === parts[i][0]));
  if (!sameShape || reduceMotion.matches) return swapWhole(el, parts, prev ? dir : 0);

  const pieces = () => [...el.querySelectorAll('.slot:not(.leaving), .odo-u, .odo-t')];
  const before = new Map(pieces().map((n) => [n, n.getBoundingClientRect().left]));
  let order = 0;
  parts.forEach(([text, kind], i) => {
    if (kind !== 'n') return;
    const node = el.children[i];
    const old = prev[i][0];
    const diff = text.length - old.length;
    const live = [...node.children].filter((sl) => !sl.classList.contains('leaving'));
    if (diff < 0) live.slice(0, -diff).forEach((sl) => leaveSlot(el, sl, dir, (order++) * ODO_STAGGER));
    for (let k = 0; k < diff; k++) node.insertAdjacentHTML('afterbegin', '<span class="slot"><span class="d"></span></span>');
    const slots = [...node.children].filter((sl) => !sl.classList.contains('leaving'));
    slots.forEach((slot, k) => {
      const was = old[k - diff]; // compare right-aligned (ones under ones)
      if (was !== text[k]) rollSlot(slot, text[k], dir, (order++) * ODO_STAGGER);
    });
  });
  // Slide everything that moved from where it was to where it is now.
  pieces().forEach((n) => {
    const x0 = before.get(n);
    if (x0 == null) return;
    const dx = x0 - n.getBoundingClientRect().left;
    if (Math.abs(dx) > 0.5) n.animate([{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }], { duration: ODO_MS, easing: ODO_EASE });
  });
}

// Lift a slot out of the layout (so the rest can close the gap smoothly) and roll its digit away.
function leaveSlot(el, slot, dir, delay) {
  const box = el.getBoundingClientRect();
  const r = slot.getBoundingClientRect();
  slot.classList.add('leaving');
  slot.style.left = `${r.left - box.left}px`;
  slot.style.top = `${r.top - box.top}px`;
  const d = slot.lastElementChild;
  d.animate([{ transform: 'none', opacity: 1, filter: 'blur(0)' }, { transform: `translateY(${-dir * 100}%)`, opacity: 0, filter: 'blur(2px)' }],
    { duration: ODO_MS * 0.7, delay, easing: ODO_EASE, fill: 'forwards' });
  setTimeout(() => slot.remove(), delay + ODO_MS);
}

function rollSlot(slot, ch, dir, delay) {
  while (slot.children.length > 1) slot.firstElementChild.remove(); // fast taps: drop the half-finished digit
  const out = slot.firstElementChild;
  const inn = document.createElement('span');
  inn.className = 'd';
  inn.textContent = ch;
  slot.appendChild(inn);
  if (reduceMotion.matches) { out.remove(); return; }
  out.classList.add('out');
  out.animate([{ transform: 'none', opacity: 1, filter: 'blur(0)' }, { transform: `translateY(${-dir * 100}%)`, opacity: 0, filter: 'blur(2px)' }],
    { duration: ODO_MS * 0.7, delay, easing: ODO_EASE, fill: 'forwards' }).onfinish = () => out.remove();
  setTimeout(() => out.remove(), delay + ODO_MS + 200); // backup if the animation is paused (app in background)
  inn.animate([
    { transform: `translateY(${dir * 100}%)`, opacity: 0, filter: 'blur(2px)' },
    { transform: `translateY(${-dir * 5}%)`, opacity: 1, filter: 'blur(0)', offset: 0.72 },
    { transform: 'none', opacity: 1, filter: 'blur(0)' },
  ], { duration: ODO_MS, delay, easing: ODO_EASE, fill: 'backwards' });
}

// The layout changed (e.g. "55 min" -> "1 h"): the old value rolls away as a whole while the new one rolls in.
function swapWhole(el, parts, dir) {
  if (!dir || reduceMotion.matches || !el.isConnected) { el.innerHTML = odoHTML(parts); return; }
  const ghost = el.cloneNode(true);
  ghost.classList.add('odo-ghost');
  Object.assign(ghost.style, { left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px` });
  el.parentElement.appendChild(ghost);
  ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-dir * 55}%)`, opacity: 0, filter: 'blur(3px)' }],
    { duration: ODO_MS * 0.6, easing: ODO_EASE, fill: 'forwards' });
  setTimeout(() => ghost.remove(), ODO_MS);
  el.innerHTML = odoHTML(parts);
  el.animate([
    { transform: `translateY(${dir * 55}%)`, opacity: 0, filter: 'blur(3px)' },
    { transform: `translateY(${-dir * 4}%)`, opacity: 1, filter: 'blur(0)', offset: 0.72 },
    { transform: 'none', opacity: 1, filter: 'blur(0)' },
  ], { duration: ODO_MS, easing: ODO_EASE });
}

const sleepStatus = () => (sleep.songs ? (sleep.songs === 1 ? 'Stops when this song ends' : `Stops after ${sleep.songs} songs`) : `Stops in ${sleepLabel()}`);

// One sheet, two sides (like the Clock app's timer). The DOM is built once and only updated,
// so the switch slides, the sides cross-fade and the sheet keeps the same height.
function sleepSheet() {
  const pane = (mode) => {
    const v = sleepPick[mode === 'time' ? 'minutes' : 'songs'];
    return `<section class="pane${sleepPick.mode === mode ? ' on' : ''}" data-pane="${mode}">
      <div class="stepper">
        <button class="step-btn" data-s="step" data-d="-1" aria-label="Less">${ic('minus')}</button>
        <div class="step-value"><div class="big odo">${odoHTML(sleepBig(mode, v))}</div><div class="muted note odo">${odoHTML(sleepNote(mode, v))}</div></div>
        <button class="step-btn" data-s="step" data-d="1" aria-label="More">${ic('plus')}</button>
      </div>
      <div class="presets">${SLEEP_PRESETS[mode].map((n) => `<button class="chip${n === v ? ' on' : ''}" data-s="set" data-n="${n}">${presetLabel(mode, n)}</button>`).join('')}</div>
      ${mode === 'time'
        ? '<label class="at-row">Or stop at a set time<input type="time" id="sleep-at"></label>'
        : '<p class="at-row hint">Counts the song playing now</p>'}
    </section>`;
  };
  openSheet(`<div class="sleep">
      <div class="status-wrap${sleepOn() ? ' open' : ''}"><div><div class="sleep-status">${ic('moon')}<span class="status-text">${sleepOn() ? sleepStatus() : ''}</span><button class="btn sm" data-s="off">Turn off</button></div></div></div>
      <h3 class="sheet-title">Sleep timer</h3>
      <div class="seg" data-mode="${sleepPick.mode}"><span class="seg-pill"></span>
        <button data-s="mode" data-m="time">Time</button><button data-s="mode" data-m="songs">Songs</button></div>
      <div class="panes">${pane('time')}${pane('songs')}</div>
      <button class="btn pri wide" data-s="start">Start timer</button>
    </div>`, (act, d) => {
    const root = $('#sheet .sleep');
    const mode = sleepPick.mode;
    const key = mode === 'time' ? 'minutes' : 'songs';
    const show = (dir = 0) => {
      const p = root.querySelector(`[data-pane="${mode}"]`);
      const v = sleepPick[key];
      setOdo(p.querySelector('.big'), sleepBig(mode, v), dir);
      setOdo(p.querySelector('.note'), sleepNote(mode, v), dir);
      p.querySelectorAll('.presets .chip').forEach((c) => c.classList.toggle('on', +c.dataset.n === v));
    };
    if (act === 'mode') {
      sleepPick.mode = d.m;
      root.querySelector('.seg').dataset.mode = d.m;
      root.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === d.m));
      return;
    }
    if (act === 'step') {
      const old = sleepPick[key];
      sleepPick[key] = mode === 'time'
        ? Math.min(720, Math.max(5, old + (old < 60 || (old === 60 && d.d < 0) ? 5 : 15) * d.d))
        : Math.min(50, Math.max(1, old + +d.d));
      if (sleepPick[key] !== old) show(+d.d);
      return;
    }
    if (act === 'set') { const old = sleepPick[key]; sleepPick[key] = +d.n; return show(Math.sign(+d.n - old)); }
    if (act === 'off') {
      setSleep(0);
      root.querySelector('.status-wrap').classList.remove('open');
      return toast('Sleep timer off');
    }
    if (act === 'start') {
      const at = mode === 'time' && $('#sleep-at').value;
      closeSheet();
      if (mode === 'songs') {
        setSleep(0, sleepPick.songs);
        return toast(sleepPick.songs === 1 ? 'Music will stop when this song ends' : `Music will stop after ${sleepPick.songs} songs`);
      }
      let minutes = sleepPick.minutes;
      if (at) {
        const [h, m] = at.split(':').map(Number);
        const when = new Date();
        when.setHours(h, m, 0, 0);
        if (when <= new Date()) when.setDate(when.getDate() + 1);
        minutes = (when - Date.now()) / 60000;
      }
      setSleep(minutes);
      toast(`Music will stop at ${new Date(sleep.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`);
    }
  });
  // The odometers remember what they show, so the first change already glides.
  $$('#sheet .pane').forEach((p) => {
    const m = p.dataset.pane;
    const v = sleepPick[m === 'time' ? 'minutes' : 'songs'];
    p.querySelector('.big')._parts = sleepBig(m, v);
    p.querySelector('.note')._parts = sleepNote(m, v);
  });
}

/* ---------- now playing UI ---------- */
function updateNowUI() {
  const s = S.songs.get(currentId());
  const mini = $('#mini');
  if (!s) {
    mini.hidden = true;
    document.body.classList.remove('has-mini');
    closeNow();
    return;
  }
  const appearing = mini.hidden;
  mini.hidden = false;
  document.body.classList.add('has-mini');
  if (appearing && !reduceMotion.matches) { mini.classList.add('enter'); setTimeout(() => mini.classList.remove('enter'), 600); }
  const changed = shown.id && shown.id !== s.id;
  // Slide in from the side of the button pressed (Next = from the right, Previous = from the left), also when shuffling.
  const dir = P.lastMove || (P.idx >= shown.idx ? 1 : -1);
  P.lastMove = 0;
  shown.id = s.id;
  shown.idx = P.idx;
  $('#mini-art').innerHTML = coverImg(s.id);
  $('#mini-t').textContent = s.title;
  $('#mini-s').textContent = s.artist;
  $('#np-art').innerHTML = coverImg(s.id, 'big');
  $('#np-t').textContent = s.title;
  $('#np-s').textContent = s.artist;
  $('#np-ctx').textContent = P.ctx.label || 'Your library';
  // Only the player and mini player use the song colour; setting it on <html> would restyle every element each frame.
  for (const el of [$('#now'), mini]) el.style.setProperty('--song', s.color || '#3a3a40');
  $$('.like-btn').forEach((b) => { b.innerHTML = ic(s.liked ? 'heartF' : 'heart'); b.classList.toggle('acc', s.liked); });
  $$('.row').forEach((r) => r.classList.toggle('playing', r.dataset.id === s.id));
  if (changed) songChangeMotion(dir);
  updatePlayState();
  updateModes();
}
// New song: cover and titles slide in from the side you skipped towards.
const shown = { id: null, idx: -1 };
function songChangeMotion(dir) {
  if (reduceMotion.matches) return;
  const slide = (el, dist, dur) => el?.animate(
    [{ transform: `translateX(${dir * dist}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: dur, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
  );
  // Only animate what is on screen: the full-screen player is skipped while it is closed.
  if ($('#now').classList.contains('open')) {
    slide($('#np-art'), 56, 540);
    slide($('.np-info .row-txt'), 24, 500);
  }
  if (!$('#mini').hidden) {
    slide($('#mini-art'), 16, 440);
    slide($('.mini-main .row-txt'), 16, 440);
  }
}
let lastPlaying = null;
function updatePlayState() {
  const playing = !audio.paused && !isSilent();
  $('#now').classList.toggle('playing', playing);
  const swapped = lastPlaying !== null && lastPlaying !== playing;
  lastPlaying = playing;
  $$('.play-btn').forEach((b) => { b.innerHTML = ic(playing ? 'pause' : 'play'); if (swapped) b.firstElementChild.classList.add('swap-in'); });
  const big = $('.play-big');
  if (big && lists.main) big.innerHTML = ic(playing && P.ctx.key === lists.main.ctx.key ? 'pause' : 'play');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
function updateModes() {
  const sh = $('#btn-shuffle');
  sh.innerHTML = ic('shuffle');
  sh.classList.toggle('on', P.shuffle);
  const rp = $('#btn-repeat');
  rp.innerHTML = ic(P.repeat === 'one' ? 'repeat1' : 'repeat');
  rp.classList.toggle('on', P.repeat !== 'off');
}
function openNow() { $('#now').classList.add('open'); $('#now').setAttribute('aria-hidden', 'false'); }
function closeNow() { const n = $('#now'); n.classList.remove('open'); n.style.transform = ''; n.setAttribute('aria-hidden', 'true'); }

function queueSheet() {
  const draw = () => {
    const s = S.songs.get(currentId());
    const upNext = P.queue.slice(P.idx + 1);
    return `<h3 class="sheet-title">Queue</h3>
      ${s ? `<p class="sub-h">Now playing</p>${sheetHead(s)}` : ''}
      <p class="sub-h">Next from: ${esc(P.ctx.label || 'Your library')}</p>
      ${upNext.length ? upNext.map((id, k) => {
        const x = S.songs.get(id);
        return `<div class="opt song-opt"><button class="q-main" data-s="jump" data-k="${k}">${coverImg(id, 'xs')}<span class="row-txt"><span class="t">${esc(x.title)}</span><span class="s">${esc(x.artist)}</span></span></button><button class="icon-btn" data-s="remove" data-k="${k}" aria-label="Remove">${ic('x')}</button></div>`;
      }).join('') : '<p class="muted pad">Nothing queued.</p>'}`;
  };
  openSheet(`<div id="q-body">${draw()}</div>`, (act, d) => {
    const k = +d.k;
    if (act === 'jump') { closeSheet(); unlock(); load(P.idx + 1 + k, true); return; }
    if (act === 'remove') {
      const [id] = P.queue.splice(P.idx + 1 + k, 1);
      const bi = P.base.lastIndexOf(id);
      if (bi >= 0 && P.queue.indexOf(id) === -1) P.base.splice(bi, 1);
      preloadNext();
      saveSession();
      $('#q-body').innerHTML = draw();
    }
  });
}

// Swipe the player down to close it.
(() => {
  const n = $('#now');
  let y0 = null, dy = 0, t0 = 0;
  n.addEventListener('touchstart', (e) => {
    if (e.target.closest('input, .np-controls') || e.touches.length > 1) return;
    y0 = e.touches[0].clientY; dy = 0; t0 = performance.now();
    n.style.transition = 'none';
  }, { passive: true });
  n.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const raw = e.touches[0].clientY - y0;
    dy = raw > 0 ? raw : -Math.sqrt(-raw) * 2; // pulling up only stretches a little
    n.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  n.addEventListener('touchend', () => {
    if (y0 == null) return;
    n.style.transition = '';
    const speed = dy / (performance.now() - t0); // px per ms
    if (dy > 140 || (dy > 24 && speed > 0.35)) closeNow(); else n.style.transform = ''; // a quick flick is enough
    y0 = null;
  });
})();

// Swipe a sheet down to close it (only from the top of its content, so its lists still scroll).
(() => {
  const sh = $('#sheet');
  let y0 = null, dy = 0, t0 = 0;
  sh.addEventListener('touchstart', (e) => {
    if (sh.scrollTop > 0 || e.touches.length > 1 || e.target.closest('input, textarea, .presets, .stepper')) return;
    y0 = e.touches[0].clientY; dy = 0; t0 = performance.now();
  }, { passive: true });
  sh.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0) { sh.classList.remove('dragging'); sh.style.transform = ''; return; }
    sh.classList.add('dragging');
    sh.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sh.addEventListener('touchend', () => {
    if (y0 == null) return;
    sh.classList.remove('dragging');
    const speed = dy / (performance.now() - t0);
    sh.style.transform = '';
    if (dy > 110 || (dy > 20 && speed > 0.35)) closeSheet();
    y0 = null;
  });
})();

/* ---------- refresh helpers ---------- */
function refresh() {
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
  updateNowUI();
}

/* ---------- events ---------- */
const ACTIONS = {
  go: (d) => go({ v: d.v, id: d.id, name: d.name }),
  back: () => back(),
  tab: (d) => switchTab(d.tab),
  'play-in': (d) => { const L = lists[d.list]; playList(L.ids, +d.i, { ctx: L.ctx }); },
  'play-list': (d) => {
    const L = lists[d.list];
    if (P.ctx.key === L.ctx.key && P.loadedId && !isSilent()) return togglePlay();
    playList(L.ids, P.shuffle ? -1 : 0, { ctx: L.ctx });
  },
  'shuffle-list': (d) => { const L = lists[d.list]; playList(L.ids, -1, { shuffle: true, ctx: L.ctx }); $$('[data-a="shuffle-list"]').forEach((b) => b.classList.add('on')); },
  'song-menu': (d) => songMenu(d.id, d.pl),
  'pl-menu': (d) => playlistMenu(d.id),
  'add-songs': (d) => addSongsSheet(d.id),
  'new-playlist': async () => { const p = await newPlaylist(); if (p) go({ v: 'playlist', id: p.id }); },
  'lib-filter': (d) => { libFilter = d.f; localStorage.setItem('tape.lib', libFilter); render(); },
  sort: () => {
    const labels = { added: 'Recently added', title: 'Title', artist: 'Artist' };
    openSheet(`<h3 class="sheet-title">Sort by</h3>${Object.entries(labels).map(([k, l]) => opt(k, songSort === k ? 'check' : 'sort', l, songSort === k ? 'acc' : '')).join('')}`, (k) => {
      songSort = k; localStorage.setItem('tape.sort', k); closeSheet(); render();
    });
  },
  import: () => $('#file-input').click(),
  'save-key': () => {
    const key = $('#inbox-key').value.trim();
    if (!/^(github_pat_|ghp_)\w+$/.test(key)) return toast('Paste the GitHub key (it starts with github_pat_)');
    saveInboxKey(key);
  },
  // Hands the key to a-Shell through the Add to Tape Shortcut: nothing to type in a-Shell.
  'connect-ashell': () => {
    location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent('tape-setup:' + inbox.token)}`;
  },
  'sync-now': () => syncInbox({ quiet: false }),
  'send-log': async () => {
    try { await uploadLog(logText()); toast('Debug log sent'); } catch (e) { toast(`Couldn't send the log (${e.message})`); }
  },
  'inbox-off': async () => {
    if (await confirmSheet('Turn off auto-import?', 'Tape forgets the GitHub key. Songs already added stay.', 'Turn off')) {
      inbox.token = '';
      render();
    }
  },
  paste: async () => {
    try { $('#yt-link').value = (await navigator.clipboard.readText()).trim(); }
    catch { toast('Long-press the box and choose Paste'); }
  },
  'run-shortcut': () => {
    const link = $('#yt-link').value.trim();
    if (!/^https?:\/\/\S*(youtube\.com|youtu\.be)\//i.test(link)) return toast('Paste a YouTube link first');
    location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}&input=text&text=${encodeURIComponent(link)}`;
  },
  copy: async (d) => {
    try { await navigator.clipboard.writeText(d.text); toast('Copied'); }
    catch { toast('Could not copy. Long-press the text instead'); }
  },
  'open-now': () => openNow(),
  'close-now': () => closeNow(),
  toggle: () => togglePlay(),
  next: () => next(),
  prev: () => prev(),
  shuffle: () => toggleShuffle(),
  repeat: () => cycleRepeat(),
  queue: () => queueSheet(),
  sleep: () => sleepSheet(),
  'like-current': () => { const id = currentId(); if (id) toggleLike(id); },
  'np-menu': () => { const id = currentId(); if (id) songMenu(id); },
  'np-artist': () => { const s = S.songs.get(currentId()); if (s) { closeNow(); go({ v: 'artist', name: s.artist }); } },
  'close-sheet': () => closeSheet(),
};

document.addEventListener('click', (e) => {
  const s = e.target.closest('[data-s]');
  if (s && sheetHandler && s.closest('#sheet')) {
    e.preventDefault();
    sheetHandler(s.dataset.s, s.dataset);
    return;
  }
  const el = e.target.closest('[data-a]');
  if (!el) return;
  ACTIONS[el.dataset.a]?.(el.dataset, el, e);
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    searchQ = e.target.value;
    $('#results').innerHTML = searchResults();
  }
});
$('#file-input').addEventListener('change', (e) => {
  importFiles(e.target.files);
  e.target.value = '';
});

/* ---------- start ---------- */
async function init() {
  const [songs, playlists] = await Promise.all([db.all('songs'), db.all('playlists')]);
  songs.forEach((s) => S.songs.set(s.id, s));
  playlists.forEach((p) => S.playlists.set(p.id, p));
  $('[data-a="prev"]').innerHTML = ic('prev');
  $('[data-a="next"]').innerHTML = ic('next');
  $('.np-bottom [data-a="queue"]').innerHTML = ic('queue');
  updateSleepUI();
  restoreSession();
  render();
  stagger(true);
  updateNowUI();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then((reg) => {
      // Look for a new version each time Tape comes back to the screen.
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => {});
    // A new version took over: reload into it, but never in the middle of a song.
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      const reload = () => { dlog('reloading into new version'); saveSession(); location.reload(); };
      if (audio.paused || isSilent()) reload(); else audio.addEventListener('pause', reload, { once: true });
    });
  }
  syncSoon();
}
init();

// Handy for debugging from the console.
window.tape = { S, P, importFiles, syncInbox, setSleep };
