import { createHash } from "node:crypto";
import { describe, expect, test } from "bun:test";
import { hashToken, newSessionToken } from "./session";

describe("session tokens", () => {
  test("token is 32 random bytes as base64url; hash is sha256 of it", () => {
    const { token, hash } = newSessionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(hash).not.toContain(token);
  });

  test("hashToken is deterministic and matches newSessionToken", () => {
    const { token, hash } = newSessionToken();
    expect(hashToken(token)).toBe(hash);
    expect(hashToken(token + "x")).not.toBe(hash);
  });

  test("tokens are unique and high-entropy", () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 2000; i++) tokens.add(newSessionToken().token);
    expect(tokens.size).toBe(2000);
    // every base64url char shows up across 2000 * 43 chars; a weak RNG/encoding would not
    const chars = new Set([...tokens].join(""));
    expect(chars.size).toBe(64);
  });
});
