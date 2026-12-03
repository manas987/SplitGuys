import { describe, expect, test } from "bun:test";
import { sniffImageMime } from "./sniffImage";

const b = (...xs: (number | string)[]) =>
  new Uint8Array(xs.flatMap((x) => (typeof x === "string" ? [...Buffer.from(x, "latin1")] : [x])));

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];

describe("sniffImageMime", () => {
  test("detects JPEG, PNG, WebP from magic bytes", () => {
    expect(sniffImageMime(b(...JPEG, 0xe0, 0, 0x10, "JFIF"))).toBe("image/jpeg");
    expect(sniffImageMime(b(...PNG, 0, 0, 0, 0x0d, "IHDR"))).toBe("image/png");
    expect(sniffImageMime(b("RIFF", 0x24, 0, 0, 0, "WEBPVP8 "))).toBe("image/webp");
  });

  test("text bytes are rejected regardless of what the client called the file", () => {
    for (const s of ["hello.png", "<?php system($_GET['c']); ?>", "<svg xmlns='http://www.w3.org/2000/svg'/>", "<html><script>alert(1)</script>"])
      expect(sniffImageMime(b(s))).toBeNull();
  });

  test("magic bytes must be at offset 0 (HTML with PNG header later)", () => {
    expect(sniffImageMime(b("<html>", ...PNG))).toBeNull();
    expect(sniffImageMime(b(" ", ...JPEG, 0xe0))).toBeNull();
  });

  test("near-miss / partial magic is rejected", () => {
    expect(sniffImageMime(b(0xff, 0xd8, 0xfe))).toBeNull();
    expect(sniffImageMime(b(...PNG.slice(0, 7), 0x00))).toBeNull();
    expect(sniffImageMime(b(...PNG.slice(0, 7)))).toBeNull();
    expect(sniffImageMime(b("RIFF", 0x24, 0, 0, 0, "WAVEfmt "))).toBeNull(); // RIFF but audio
    expect(sniffImageMime(b("RIFF", 0, 0, 0, 0, "WEB"))).toBeNull(); // truncated
    expect(sniffImageMime(b("GIF89a", 1, 0, 1, 0))).toBeNull(); // real image, not allowed
    expect(sniffImageMime(b("%PDF-1.7"))).toBeNull();
  });

  test("empty and tiny inputs are rejected", () => {
    expect(sniffImageMime(new Uint8Array())).toBeNull();
    expect(sniffImageMime(b(0xff))).toBeNull();
  });

  test("polyglot with valid magic is typed as the image (served with nosniff + stored type)", () => {
    expect(sniffImageMime(b(...PNG, "<script>alert(1)</script>"))).toBe("image/png");
  });

  test("accepts ArrayBuffer-backed slices", () => {
    const buf = new Uint8Array([0, 0, ...JPEG, 0xe0]);
    expect(sniffImageMime(buf.subarray(2))).toBe("image/jpeg");
  });
});
