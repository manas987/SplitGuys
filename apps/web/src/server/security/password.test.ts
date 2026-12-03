import { describe, expect, test } from "bun:test";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password";

const FORMAT = /^scrypt\$16\$8\$2\$[A-Za-z0-9+/]{22}==\$[A-Za-z0-9+/]{43}=$/;

describe("password", async () => {
  const stored = await hashPassword("correct horse");

  test("hash uses the spec format with salt and 32-byte key", () => {
    expect(stored).toMatch(FORMAT);
  });

  test("salt is random: same password hashes differently", async () => {
    expect(await hashPassword("correct horse")).not.toBe(stored);
  });

  test("right password verifies", async () => {
    expect(await verifyPassword(stored, "correct horse")).toBe(true);
  });

  test("wrong password fails, including near-misses", async () => {
    expect(await verifyPassword(stored, "correct hors")).toBe(false);
    expect(await verifyPassword(stored, "Correct horse")).toBe(false);
    expect(await verifyPassword(stored, "")).toBe(false);
  });

  test("DUMMY_HASH is well-formed and matches nothing", async () => {
    expect(DUMMY_HASH).toMatch(FORMAT);
    expect(await verifyPassword(DUMMY_HASH, "Password123!")).toBe(false);
    expect(await verifyPassword(DUMMY_HASH, "")).toBe(false);
  });

  test("tampered hash formats return false, never throw", async () => {
    const [, , , , salt, key] = stored.split("$");
    const bad = [
      "",
      "garbage",
      stored.replace("scrypt$", "bcrypt$"),
      stored.replace("$16$", "$1$"), // weakened cost params
      stored.replace("$8$2$", "$8$1$"),
      `scrypt$16$8$2$${salt}`, // missing key
      `${stored}$extra`,
      `scrypt$16$8$2$${salt}$${key!.slice(0, 20)}`, // truncated key
      `scrypt$16$8$2$${salt}$${key}AAAA`, // longer key
      `scrypt$16$8$2$$${key}`, // empty salt
      `scrypt$16$8$2$${salt}$!!!not-base64!!!`,
    ];
    for (const s of bad) expect(await verifyPassword(s, "correct horse")).toBe(false);
  });

  test("constant-time compare: single flipped bit anywhere is rejected without throwing", async () => {
    const parts = stored.split("$");
    const key = Buffer.from(parts[5]!, "base64");
    for (const i of [0, 15, 31]) {
      const k = Buffer.from(key);
      k[i]! ^= 1;
      parts[5] = k.toString("base64");
      expect(await verifyPassword(parts.join("$"), "correct horse")).toBe(false);
    }
  });
});
