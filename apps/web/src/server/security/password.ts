import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// N=2^16, r=8, p=2 → 64 MiB per hash; maxmem leaves headroom (§9).
const PARAMS: ScryptOptions = { N: 2 ** 16, r: 8, p: 2, maxmem: 256 * 1024 * 1024 };
const PREFIX = "scrypt$16$8$2$";
const KEY_LEN = 32;
const SALT_LEN = 16;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

function derive(pw: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(pw, salt, KEY_LEN, PARAMS, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(SALT_LEN);
  const key = await derive(pw, salt);
  return `${PREFIX}${salt.toString("base64")}$${key.toString("base64")}`;
}

/** Never throws on bad input: a malformed or weakened stored hash is simply `false`. */
export async function verifyPassword(stored: string, pw: string): Promise<boolean> {
  if (!stored.startsWith(PREFIX)) return false;
  const parts = stored.slice(PREFIX.length).split("$");
  if (parts.length !== 2 || !parts.every((p) => B64.test(p))) return false;
  const salt = Buffer.from(parts[0]!, "base64");
  const expected = Buffer.from(parts[1]!, "base64");
  if (salt.length !== SALT_LEN || expected.length !== KEY_LEN) return false;
  return timingSafeEqual(await derive(pw, salt), expected);
}

/**
 * Hash of a random, discarded password. Login verifies against it for unknown or invited
 * users so every login costs one scrypt (no timing oracle). Literal, so import is free.
 */
export const DUMMY_HASH =
  "scrypt$16$8$2$8XKAz1QyXjy5S3ZgSngmtQ==$gT7bCpefRfJMRt8hS8x5SpZbV+q8qav+p3A27WXB1P0=";
