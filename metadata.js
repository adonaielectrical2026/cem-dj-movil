/* Etiquetas locales, sin dependencias ni solicitudes de red.
   MP3 (ID3v2.2/2.3/2.4), M4A/ALAC (MP4), FLAC, Ogg Vorbis y Opus. */
const MAX_TAG = 16 * 1024 * 1024;
const MAX_MOOV = 64 * 1024 * 1024;
const text = (encoding, bytes) => {
  try { return new TextDecoder(encoding).decode(bytes); } catch { return ''; }
};
const clean = (value) => value.replace(/\0+$/g, '').replace(/\0/g, ' ').trim();
const ascii = (bytes, start, length) => {
  let out = '';
  for (let i = start; i < Math.min(bytes.length, start + length); i++) out += String.fromCharCode(bytes[i]);
  return out;
};
const be32 = (b, p) => ((b[p] * 0x1000000) + (b[p + 1] << 16) + (b[p + 2] << 8) + b[p + 3]) >>> 0;
const sync32 = (b, p) => ((b[p] & 0x7f) << 21) | ((b[p + 1] & 0x7f) << 14) | ((b[p + 2] & 0x7f) << 7) | (b[p + 3] & 0x7f);
function picture(mime, data) {
  if (data.length < 16 || data.length > MAX_TAG) return null;
  let type = '';
  if (data[0] === 0x89 && ascii(data, 1, 3) === 'PNG') type = 'image/png';
  else if (data[0] === 0xff && data[1] === 0xd8) type = 'image/jpeg';
  else if (ascii(data, 0, 3) === 'GIF') type = 'image/gif';
  else if (ascii(data, 0, 4) === 'RIFF' && ascii(data, 8, 4) === 'WEBP') type = 'image/webp';
  else if (/^image\/(png|jpe?g|webp|gif)$/i.test(mime)) type = mime.toLowerCase().replace('jpg', 'jpeg');
  return type ? new Blob([data.slice()], { type }) : null;
}

/** Always returns { title: string, artist: string, album: string, cover: Blob|null }.
 * Unknown files and damaged tags are non-fatal; audio decoding is not required. */
export async function readTags(blob) {
  const out = { title: '', artist: '', album: '', cover: null };
  try {
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (ascii(head, 0, 3) === 'ID3') await readId3(blob, head, out);
    else if (ascii(head, 4, 4) === 'ftyp') await readMp4(blob, out);
    else if (ascii(head, 0, 4) === 'fLaC') await readFlac(blob, out);
    else if (ascii(head, 0, 4) === 'OggS') await readOgg(blob, out);
  } catch { /* Keep any valid fields already read before a malformed frame. */ }
  return out;
}

function unsync(bytes) {
  const out = new Uint8Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    out[n++] = bytes[i];
    if (bytes[i] === 0xff && bytes[i + 1] === 0) i++;
  }
  return out.subarray(0, n);
}
function id3Text(bytes) {
  if (!bytes.length) return '';
  const encoding = ['windows-1252', 'utf-16', 'utf-16be', 'utf-8'][bytes[0]] || 'utf-8';
  return clean(text(encoding, bytes.subarray(1)));
}
function id3Picture(bytes, shortId) {
  if (bytes.length < 5) return null;
  const encoding = bytes[0];
  let p = 1, mime;
  if (shortId) { mime = 'image/' + ascii(bytes, 1, 3).toLowerCase(); p = 4; }
  else {
    while (p < bytes.length && bytes[p] !== 0) p++;
    mime = ascii(bytes, 1, p - 1); p++;
  }
  p++; // Picture type.
  if (encoding === 0 || encoding === 3) {
    while (p < bytes.length && bytes[p] !== 0) p++;
    p++;
  } else {
    while (p + 1 < bytes.length && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2;
    p += 2;
  }
  return picture(mime, bytes.subarray(p));
}
async function readId3(blob, head, out) {
  if (head.length < 10) return;
  const version = head[3], flags = head[5];
  if (version < 2 || version > 4 || (version === 2 && (flags & 0x40))) return;
  const size = sync32(head, 6);
  let bytes = new Uint8Array(await blob.slice(10, 10 + Math.min(size, MAX_TAG)).arrayBuffer());
  if (version < 4 && (flags & 0x80)) bytes = unsync(bytes);
  const idLength = version === 2 ? 3 : 4;
  const headerLength = version === 2 ? 6 : 10;
  let p = 0;
  if (version > 2 && (flags & 0x40)) {
    if (bytes.length < 4) return;
    p = version === 4 ? sync32(bytes, 0) : be32(bytes, 0) + 4;
  }
  while (p + headerLength <= bytes.length) {
    const id = ascii(bytes, p, idLength);
    if (!/^[A-Z0-9]+$/.test(id) || id.length !== idLength) break;
    const length = version === 2 ? (bytes[p + 3] << 16) | (bytes[p + 4] << 8) | bytes[p + 5]
      : version === 4 ? sync32(bytes, p + 4) : be32(bytes, p + 4);
    const frameFlags = version === 2 ? 0 : (bytes[p + 8] << 8) | bytes[p + 9];
    if (length <= 0 || p + headerLength + length > bytes.length) break;
    let body = bytes.subarray(p + headerLength, p + headerLength + length);
    p += headerLength + length;
    if (version === 3) {
      if (frameFlags & 0x00c0) continue; // Compressed or encrypted.
      if (frameFlags & 0x0020) body = body.subarray(1); // Group identity.
    } else if (version === 4) {
      if (frameFlags & 0x000c) continue;
      if (frameFlags & 0x0040) body = body.subarray(1);
      if (frameFlags & 0x0001) body = body.subarray(4); // Data length indicator.
      if ((frameFlags & 0x0002) || (flags & 0x80)) body = unsync(body);
    }
    if (id === 'TIT2' || id === 'TT2') out.title ||= id3Text(body);
    else if (id === 'TPE1' || id === 'TP1') out.artist ||= id3Text(body);
    else if (id === 'TALB' || id === 'TAL') out.album ||= id3Text(body);
    else if ((id === 'APIC' || id === 'PIC') && !out.cover) out.cover = id3Picture(body, id === 'PIC');
  }
}

async function readMp4(blob, out) {
  const header = async (position) => {
    const b = new Uint8Array(await blob.slice(position, position + 16).arrayBuffer());
    if (b.length < 8) return null;
    let size = be32(b, 0), headerLength = 8;
    if (size === 1) {
      if (b.length < 16) return null;
      size = Number(new DataView(b.buffer, b.byteOffset, b.byteLength).getBigUint64(8)); headerLength = 16;
    } else if (size === 0) size = blob.size - position;
    if (!Number.isSafeInteger(size) || size < headerLength || position + size > blob.size) return null;
    return { size, headerLength, type: ascii(b, 4, 4) };
  };
  let position = 0, moov;
  while (position + 8 <= blob.size) {
    const atom = await header(position);
    if (!atom) return;
    if (atom.type === 'moov') { moov = atom; break; }
    position += atom.size;
  }
  if (!moov || moov.size > MAX_MOOV) return;
  const bytes = new Uint8Array(await blob.slice(position + moov.headerLength, position + moov.size).arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const children = (start, end) => {
    const result = [];
    while (start + 8 <= end) {
      let size = view.getUint32(start), headerLength = 8;
      if (size === 1) {
        if (start + 16 > end) break;
        size = Number(view.getBigUint64(start + 8)); headerLength = 16;
      } else if (!size) size = end - start;
      if (!Number.isSafeInteger(size) || size < headerLength || start + size > end) break;
      result.push({ type: ascii(bytes, start + 4, 4), start: start + headerLength, end: start + size });
      start += size;
    }
    return result;
  };
  const first = (list, type) => list.find((atom) => atom.type === type);
  const root = children(0, bytes.length);
  const udta = first(root, 'udta');
  const meta = first(root, 'meta') || (udta && first(children(udta.start, udta.end), 'meta'));
  if (!meta || meta.start + 4 > meta.end) return;
  const ilst = first(children(meta.start + 4, meta.end), 'ilst');
  if (!ilst) return;
  let albumArtist = '';
  for (const item of children(ilst.start, ilst.end)) {
    const data = first(children(item.start, item.end), 'data');
    if (!data || data.start + 8 > data.end) continue;
    const kind = view.getUint32(data.start) & 0xffffff;
    const value = bytes.subarray(data.start + 8, data.end);
    const valueText = () => clean(text(kind === 2 ? 'utf-16be' : 'utf-8', value));
    if (item.type === '©nam') out.title ||= valueText();
    else if (item.type === '©ART') out.artist ||= valueText();
    else if (item.type === 'aART') albumArtist ||= valueText();
    else if (item.type === '©alb') out.album ||= valueText();
    else if (item.type === 'covr' && !out.cover) out.cover = picture(kind === 14 ? 'image/png' : '', value);
  }
  out.artist ||= albumArtist;
}

function flacPicture(bytes) {
  if (bytes.length < 32) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 4;
  const mimeLength = view.getUint32(p); p += 4;
  if (p + mimeLength + 4 > bytes.length) return null;
  const mime = ascii(bytes, p, mimeLength); p += mimeLength;
  if (mime === '-->') return null; // Linked artwork is deliberately never fetched.
  const descriptionLength = view.getUint32(p); p += 4 + descriptionLength;
  if (p + 20 > bytes.length) return null;
  p += 16; // Width, height, depth, palette length.
  const length = view.getUint32(p); p += 4;
  if (p + length > bytes.length) return null;
  return picture(mime, bytes.subarray(p, p + length));
}
function vorbisComments(bytes, out) {
  if (bytes.length < 8) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 4 + view.getUint32(0, true);
  if (p + 4 > bytes.length) return;
  const count = view.getUint32(p, true); p += 4;
  for (let i = 0; i < count && p + 4 <= bytes.length; i++) {
    const length = view.getUint32(p, true); p += 4;
    if (p + length > bytes.length) break;
    const comment = text('utf-8', bytes.subarray(p, p + length)); p += length;
    const equals = comment.indexOf('=');
    if (equals < 0) continue;
    const key = comment.slice(0, equals).toUpperCase();
    const value = clean(comment.slice(equals + 1));
    if (key === 'TITLE') out.title ||= value;
    else if (key === 'ARTIST') out.artist ||= value;
    else if (key === 'ALBUM') out.album ||= value;
    else if (key === 'METADATA_BLOCK_PICTURE' && !out.cover && value.length <= MAX_TAG * 1.4) {
      try { out.cover = flacPicture(Uint8Array.from(atob(value), (ch) => ch.charCodeAt(0))); } catch { /* Bad embedded image. */ }
    }
  }
}
async function readFlac(blob, out) {
  let position = 4;
  for (let i = 0; i < 64 && position + 4 <= blob.size; i++) {
    const h = new Uint8Array(await blob.slice(position, position + 4).arrayBuffer());
    const last = h[0] & 0x80, type = h[0] & 0x7f;
    const length = (h[1] << 16) | (h[2] << 8) | h[3];
    if (position + 4 + length > blob.size) return;
    if (length <= MAX_TAG && (type === 4 || (type === 6 && !out.cover))) {
      const bytes = new Uint8Array(await blob.slice(position + 4, position + 4 + length).arrayBuffer());
      if (type === 4) vorbisComments(bytes, out);
      else out.cover = flacPicture(bytes);
    }
    position += 4 + length;
    if (last) break;
  }
}

async function readOgg(blob, out) {
  const bytes = new Uint8Array(await blob.slice(0, Math.min(blob.size, 12 * 1024 * 1024)).arrayBuffer());
  const parts = [];
  let p = 0, total = 0;
  while (p + 27 <= bytes.length && ascii(bytes, p, 4) === 'OggS') {
    const segments = bytes[p + 26];
    if (p + 27 + segments > bytes.length) break;
    let length = 0;
    for (let i = 0; i < segments; i++) length += bytes[p + 27 + i];
    const start = p + 27 + segments;
    if (start + length > bytes.length) break;
    parts.push(bytes.subarray(start, start + length)); total += length;
    p = start + length;
    if (parts.length > 400) break;
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { all.set(part, offset); offset += part.length; }
  const find = (signature) => {
    outer: for (let i = 0; i + signature.length <= all.length; i++) {
      for (let j = 0; j < signature.length; j++) if (all[i + j] !== signature.charCodeAt(j)) continue outer;
      return i + signature.length;
    }
    return -1;
  };
  let start = find('OpusTags');
  if (start < 0) start = find('\x03vorbis');
  if (start >= 0) vorbisComments(all.subarray(start), out);
}
