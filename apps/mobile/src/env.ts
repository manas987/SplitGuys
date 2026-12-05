import { z } from "zod";

const Url = z.url();
// Must match the cleartext allowlist in app.config.ts (Android network security config).
const CLEARTEXT_HOSTS = new Set(["10.0.2.2", "localhost"]);

// Android emulator reaches the host's loopback via 10.0.2.2. Physical device: set EXPO_PUBLIC_API_URL (https).
export function resolveApiUrl(raw: string | undefined, os: string | undefined): string {
  const fallback = os === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
  const url = new URL(Url.parse(raw || fallback));
  const local = CLEARTEXT_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) {
    throw new Error(`EXPO_PUBLIC_API_URL must use https (plain http only for ${[...CLEARTEXT_HOSTS].join(", ")}): ${url.origin}`);
  }
  return url.href.replace(/\/+$/, "");
}

// Build-time guard for release bundles (called from app.config.ts): the public APK must point at a real
// https server. `local` (SPLITWISE_LOCAL_BUILD=1) allows the emulator/localhost fallback for verification builds.
export function releaseApiUrl(raw: string | undefined, local: boolean): string {
  if (!raw && !local) throw new Error("Release build needs EXPO_PUBLIC_API_URL=https://<your-server> (or SPLITWISE_LOCAL_BUILD=1 for an emulator-only build)");
  const url = resolveApiUrl(raw, "android");
  if (!local && CLEARTEXT_HOSTS.has(new URL(url).hostname)) throw new Error(`Release EXPO_PUBLIC_API_URL must be https on a non-local host, got ${url}; or set SPLITWISE_LOCAL_BUILD=1 for an emulator-only build`);
  return url;
}

// Both reads are inlined by babel-preset-expo at bundle time; keep them literal.
export const env = {
  EXPO_PUBLIC_API_URL: resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_OS),
};
