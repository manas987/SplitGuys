export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

const has = (bytes: Uint8Array, sig: number[], at = 0) =>
  bytes.length >= at + sig.length && sig.every((v, i) => bytes[at + i] === v);

/** Type from magic bytes only; callers ignore the client-declared type and filename. */
export function sniffImageMime(bytes: Uint8Array): ImageMime | null {
  if (has(bytes, JPEG)) return "image/jpeg";
  if (has(bytes, PNG)) return "image/png";
  if (has(bytes, RIFF) && has(bytes, WEBP, 8)) return "image/webp";
  return null;
}
