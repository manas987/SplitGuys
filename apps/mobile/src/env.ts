import { z } from "zod";

const Url = z.url();

// Android emulator reaches the host's loopback via 10.0.2.2. Physical device: set EXPO_PUBLIC_API_URL.
export function resolveApiUrl(raw: string | undefined, os: string | undefined): string {
  const fallback = os === "android" ? "http://10.0.2.2:3000" : "http://localhost:3000";
  return Url.parse(raw || fallback).replace(/\/+$/, "");
}

// Both reads are inlined by babel-preset-expo at bundle time; keep them literal.
export const env = {
  EXPO_PUBLIC_API_URL: resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_OS),
};
