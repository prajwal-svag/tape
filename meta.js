// Reads title / artist / album / cover / duration from M4A (MP4) and MP3 (ID3v2) files.
// Falls back to the file name, which the downloader writes as "Artist - Title.m4a".

const utf8 = new TextDecoder('utf-8');

const str = (u8, o, n) => {
  let s = '';
  for (let i = 0; i < n; i++) s += String.fromCharCode(u8[o + i]);
  return s;
};
const u32 = (u8, o) => ((u8[o] << 24) >>> 0) + (u8[o + 1] << 16) + (u8[o + 2] << 8) + u8[o + 3];

export function readTags(buffer, filename = '') {
  const u8 = new Uint8Array(buffer);
  let tags = {};
  try {
    if (str(u8, 4, 4) === 'ftyp') tags = readMP4(u8);
    else if (str(u8, 0, 3) === 'ID3') tags = readID3(u8);
  } catch (e) {
    console.warn('Could not read tags', e);
  }
  return tidy(tags, filename);
}

function readMP4(u8) {
  const t = {};
  const CONTAINERS = new Set(['moov', 'udta', 'ilst', 'trak', 'mdia']);
  const ITEMS = { '©nam': 'title', '©ART': 'artist', aART: 'albumArtist', '©alb': 'album' };

  const walk = (start, end, parent) => {
    let p = start;
    while (p + 8 <= end) {
      let size = u32(u8, p);
      const type = str(u8, p + 4, 4);
      let header = 8;
      if (size === 1) { size = u32(u8, p + 8) * 2 ** 32 + u32(u8, p + 12); header = 16; }
      else if (size === 0) size = end - p;
      if (size < header || p + size > end) break;
      const body = p + header;
      const stop = p + size;

      if (type === 'meta') walk(body + 4, stop, type); // full box: skip version + flags
      else if (CONTAINERS.has(type)) walk(body, stop, type);
      else if (type === 'mvhd') {
        if (u8[body] === 1) { t.timescale = u32(u8, body + 20); t.units = u32(u8, body + 24) * 2 ** 32 + u32(u8, body + 28); }
        else { t.timescale = u32(u8, body + 12); t.units = u32(u8, body + 16); }
      } else if (parent === 'ilst' && stop - body >= 16 && str(u8, body + 4, 4) === 'data') {
        const dataEnd = Math.min(stop, body + u32(u8, body));
        const kind = u32(u8, body + 8) & 0xffffff;
        const payload = u8.subarray(body + 16, dataEnd);
        if (ITEMS[type] && kind === 1) t[ITEMS[type]] = utf8.decode(payload);
        else if (type === 'covr' && !t.cover && payload.length) {
          t.cover = { bytes: payload.slice(), mime: kind === 14 ? 'image/png' : 'image/jpeg' };
        }
      }
      p = stop;
    }
  };
  walk(0, u8.length, '');
  if (t.units && t.timescale) t.duration = t.units / t.timescale;
  return t;
}

function readID3(u8) {
  const t = {};
  const version = u8[3];
  if (version < 3) return t;
  const syncsafe = (o) => ((u8[o] & 0x7f) << 21) | ((u8[o + 1] & 0x7f) << 14) | ((u8[o + 2] & 0x7f) << 7) | (u8[o + 3] & 0x7f);
  const end = Math.min(u8.length, 10 + syncsafe(6));
  let p = 10;
  if (u8[5] & 0x40) p += version === 4 ? syncsafe(10) : u32(u8, 10) + 4;

  const text = (d) => {
    const enc = d[0];
    const b = d.subarray(1);
    const s = enc === 1 ? new TextDecoder('utf-16').decode(b)
      : enc === 2 ? new TextDecoder('utf-16be').decode(b)
      : enc === 3 ? utf8.decode(b)
      : new TextDecoder('latin1').decode(b);
    return s.split('\0')[0].trim();
  };

  while (p + 10 <= end) {
    const id = str(u8, p, 4);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const size = version === 4 ? syncsafe(p + 4) : u32(u8, p + 4);
    const b = p + 10;
    const e = b + size;
    if (e > end) break;
    const d = u8.subarray(b, e);
    if (id === 'TIT2') t.title = text(d);
    else if (id === 'TPE1') t.artist = text(d);
    else if (id === 'TALB') t.album = text(d);
    else if (id === 'APIC' && !t.cover) {
      const enc = d[0];
      let q = 1;
      const mimeEnd = d.indexOf(0, q);
      const mime = str(d, q, mimeEnd - q);
      q = mimeEnd + 2; // skip terminator + picture type
      if (enc === 1 || enc === 2) { while (q + 1 < d.length && !(d[q] === 0 && d[q + 1] === 0)) q += 2; q += 2; }
      else { while (q < d.length && d[q] !== 0) q++; q++; }
      t.cover = { bytes: d.slice(q), mime: mime.includes('/') ? mime : 'image/' + (mime.toLowerCase() || 'jpeg') };
    }
    p = e;
  }
  return t;
}

// "(Official Video)", "[Lyrics]", "(Official Audio)" and friends.
export function cleanTitle(s) {
  return s
    .replace(/\s*[([][^)\]]*\b(official|lyrics?|audio|video|visuali[sz]er|hd|hq|4k|m\/?v)\b[^)\]]*[)\]]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanArtist(s) {
  return s.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/, '').trim();
}

function tidy(t, filename) {
  const base = filename.replace(/\.[^.]+$/, '').trim();
  let title = (t.title || '').trim();
  let artist = (t.artist || '').trim();
  const album = (t.album || '').trim();

  if (!title) {
    const parts = base.split(' - ');
    if (parts.length > 1 && !artist) artist = parts.shift();
    title = parts.join(' - ');
  }
  artist = cleanArtist(artist);
  // Ordinary YouTube videos: artist tag is the channel, title is "Artist - Song".
  if (!album && title.includes(' - ')) {
    const [a, ...rest] = title.split(' - ');
    artist = a.trim();
    title = rest.join(' - ');
  }
  title = cleanTitle(title);

  return {
    title: title || base || 'Unknown song',
    artist: artist || 'Unknown artist',
    album,
    duration: t.duration || 0,
    cover: t.cover || null,
  };
}
