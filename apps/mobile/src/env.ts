import { z } from "zod";

const Url = z.url();
// Hosts that may use plain http: emulator→host loopback, localhost, private LAN IPv4 (10/8, 172.16/12, 192.168/16).
// Android enforces this too: app.config.ts writes the build's API host into network_security_config.xml.
export function isLocalHost(host: string): boolean {
  if (host === "10.0.2.2" || host === "localhost") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m || m.slice(1).some((o) => Number(o) > 255)) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

// Android emulator reaches the host's loopback via 10.0.2.2. Physical device: set EXPO_PUBLIC_API_URL (https).
export function resolveApiUrl(raw: string | undefined, os: string | undefined): string {
  const fallback = os === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
  const url = new URL(Url.parse(raw || fallback));
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost(url.hostname))) {
    throw new Error(`EXPO_PUBLIC_API_URL must use https (plain http only for 10.0.2.2, localhost, private LAN IPs): ${url.origin}`);
  }
  return url.href.replace(/\/+$/, "");
}

// Build-time guard for release bundles (called from app.config.ts): the public APK must point at a real
// https server. `local` (SPLITWISE_LOCAL_BUILD=1) allows http to the emulator/localhost/private LAN for test builds.
export function releaseApiUrl(raw: string | undefined, local: boolean): string {
  if (!raw && !local) throw new Error("Release build needs EXPO_PUBLIC_API_URL=https://<your-server> (or SPLITWISE_LOCAL_BUILD=1 for an emulator-only build)");
  const url = resolveApiUrl(raw, "android");
  if (!local && isLocalHost(new URL(url).hostname)) throw new Error(`Release EXPO_PUBLIC_API_URL must be https on a non-local host, got ${url}; or set SPLITWISE_LOCAL_BUILD=1 for a local/LAN test build`);
  return url;
}

// Both reads are inlined by babel-preset-expo at bundle time; keep them literal.
export const env = {
  EXPO_PUBLIC_API_URL: resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_OS),
};
