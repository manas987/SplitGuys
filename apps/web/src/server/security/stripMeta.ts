// Drops photo metadata (EXIF GPS, camera, XMP, text) before an upload is stored, without re-encoding.
// JPEG keeps only the orientation tag, so photos still display upright. Unparseable input is returned as is
// (the upload was already sniffed as an image; a mangled file just keeps its bytes).

const enc = new TextEncoder();
const isAt = (b: Uint8Array, i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
const cat = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) out.set(p, o), (o += p.length);
  return out;
};

/** Orientation (1-8) from an APP1 EXIF payload starting at "Exif\0\0"; 1 if absent. */
function orientation(seg: Uint8Array): number {
  const t = seg.subarray(6);
  const le = t[0] === 0x49;
  const u16 = (i: number) => (le ? t[i]! | (t[i + 1]! << 8) : (t[i]! << 8) | t[i + 1]!);
  const u32 = (i: number) => (le ? u16(i) + u16(i + 2) * 65536 : u16(i) * 65536 + u16(i + 2));
  const ifd = u32(4);
  for (let k = 0, n = u16(ifd); k < n; k++) {
    const e = ifd + 2 + 12 * k;
    if (u16(e) === 0x0112) return u16(e + 8);
  }
  return 1;
}

function jpeg(b: Uint8Array): Uint8Array {
  const keep: Uint8Array[] = [b.subarray(0, 2)];
  let orient = 1;
  let i = 2;
  for (;;) {
    if (b[i] !== 0xff || i + 4 > b.length) throw new Error("bad jpeg");
    const m = b[i + 1]!;
    if (m === 0xda) break; // start of scan: the rest is image data
    const len = (b[i + 2]! << 8) | b[i + 3]!;
    if (i + 2 + len > b.length) throw new Error("bad jpeg");
    const seg = b.subarray(i + 4, i + 2 + len);
    if (m === 0xe1 && isAt(seg, 0, "Exif\0\0")) orient = orientation(seg);
    // Drop APP1 (EXIF/XMP), APP13 (IPTC) and comments; keep JFIF, ICC colour profiles, Adobe, tables.
    if (m !== 0xe1 && m !== 0xed && m !== 0xfe) keep.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  if (orient > 1 && orient <= 8) {
    const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orient, 0, 0, 0, 0, 0, 0];
    const data = [...enc.encode("Exif\0\0"), ...tiff];
    keep.splice(1, 0, new Uint8Array([0xff, 0xe1, (data.length + 2) >> 8, (data.length + 2) & 255, ...data]));
  }
  return cat([...keep, b.subarray(i)]);
}

const PNG_DROP = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);
function png(b: Uint8Array): Uint8Array {
  const keep: Uint8Array[] = [b.subarray(0, 8)];
  for (let i = 8; i < b.length; ) {
    if (i + 12 > b.length) throw new Error("bad png");
    const len = ((b[i]! << 24) >>> 0) + (b[i + 1]! << 16) + (b[i + 2]! << 8) + b[i + 3]!;
    const end = i + 12 + len;
    if (end > b.length) throw new Error("bad png");
    const type = String.fromCharCode(...b.subarray(i + 4, i + 8));
    if (!PNG_DROP.has(type)) keep.push(b.subarray(i, end));
    i = end;
  }
  return cat(keep);
}

function webp(b: Uint8Array): Uint8Array {
  const keep: Uint8Array[] = [];
  for (let i = 12; i < b.length; ) {
    if (i + 8 > b.length) throw new Error("bad webp");
    const len = b[i + 4]! | (b[i + 5]! << 8) | (b[i + 6]! << 16) | ((b[i + 7]! << 24) >>> 0);
    const end = i + 8 + len + (len % 2);
    if (end > b.length) throw new Error("bad webp");
    const type = String.fromCharCode(...b.subarray(i, i + 4));
    if (type === "VP8X") {
      const c = b.slice(i, end);
      c[8] = c[8]! & ~0x0c; // no EXIF (0x08) or XMP (0x04) any more
      keep.push(c);
    } else if (type !== "EXIF" && type !== "XMP ") keep.push(b.subarray(i, end));
    i = end;
  }
  const body = cat(keep);
  const head = new Uint8Array(12);
  head.set(b.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return cat([head, body]);
}

export function stripMeta(bytes: Uint8Array, mime: string): Uint8Array {
  try {
    if (mime === "image/jpeg") return jpeg(bytes);
    if (mime === "image/png") return png(bytes);
    if (mime === "image/webp") return webp(bytes);
  } catch {
    // fall through
  }
  return bytes;
}
