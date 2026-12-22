// Hunt #77: uploaded photos must not carry GPS or device data to every group member.
import { expect, test } from "bun:test";
import { stripMeta } from "./stripMeta";

const be16 = (n: number) => [n >> 8, n & 255];
const be32 = (n: number) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(Buffer.from(s));

/** EXIF (big-endian): IFD0 = Orientation 6 + Make "SECRETCAM" + a GPS pointer to an IFD holding "GPSDATA". */
function exifJpeg(): Uint8Array {
  const tiff = [
    ...ascii("MM"), 0, 42, ...be32(8),
    ...be16(3),
    ...be16(0x0112), ...be16(3), ...be32(1), ...be16(6), 0, 0,
    ...be16(0x010f), ...be16(2), ...be32(10), ...be32(50),
    ...be16(0x8825), ...be16(4), ...be32(1), ...be32(60),
    ...be32(0),
    ...Array(50 - 8 - 2 - 36 - 4).fill(0),
    ...ascii("SECRETCAM"), 0,
    ...ascii("GPSDATA"), ...Array(10).fill(0),
  ];
  const app1 = [...ascii("Exif"), 0, 0, ...tiff];
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, ...be16(app1.length + 2), ...app1, 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
}

test("JPEG: EXIF (GPS, camera) is dropped, orientation is kept, image data untouched", () => {
  const out = stripMeta(exifJpeg(), "image/jpeg");
  expect(has(out, "GPSDATA")).toBe(false);
  expect(has(out, "SECRETCAM")).toBe(false);
  expect(has(out, "Exif")).toBe(true);
  // orientation 6 survives: tag 0x0112, SHORT, value 6
  expect(Buffer.from(out).includes(Buffer.from([0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6]))).toBe(true);
  expect([...out.slice(-7)]).toEqual([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9].slice(-7));
});

test("PNG: text and eXIf chunks dropped", () => {
  const chunk = (type: string, data: number[]) => [...be32(data.length), ...ascii(type), ...data, 0, 0, 0, 0];
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...chunk("IHDR", Array(13).fill(1)), ...chunk("tEXt", ascii("GPSDATA")), ...chunk("eXIf", ascii("SECRETCAM")), ...chunk("IDAT", [9]), ...chunk("IEND", [])]);
  const out = stripMeta(png, "image/png");
  expect(has(out, "GPSDATA") || has(out, "SECRETCAM")).toBe(false);
  expect(has(out, "IDAT") && has(out, "IEND")).toBe(true);
});

test("WebP: EXIF and XMP chunks dropped, RIFF size fixed", () => {
  const chunk = (type: string, data: number[]) => [...ascii(type), ...le32(data.length), ...data, ...(data.length % 2 ? [0] : [])];
  function le32(n: number) { return [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]; }
  const body = [...ascii("WEBP"), ...chunk("VP8X", [0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0]), ...chunk("VP8 ", [1, 2]), ...chunk("EXIF", ascii("GPSDATA")), ...chunk("XMP ", ascii("SECRETCAM"))];
  const out = stripMeta(new Uint8Array([...ascii("RIFF"), ...le32(body.length), ...body]), "image/webp");
  expect(has(out, "GPSDATA") || has(out, "SECRETCAM")).toBe(false);
  expect(Buffer.from(out).readUInt32LE(4)).toBe(out.length - 8);
  expect(out[20]! & 0x0c).toBe(0); // VP8X no longer claims EXIF/XMP
});

test("not parseable: returned as is", () => {
  const junk = new Uint8Array([0xff, 0xd8, 0xff]);
  expect(stripMeta(junk, "image/jpeg")).toEqual(junk);
});
