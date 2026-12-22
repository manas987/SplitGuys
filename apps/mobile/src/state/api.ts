import { createApi } from "@repo/api-client";
import { env } from "@/env";
import { tokenStore } from "./tokenStore";

// A 401 signs out only if it was for the token stored now: a request that left before a fresh
// sign-in (or without a token) must not wipe the new session (login loop, C3).
export const makeApi = (onUnauthorized: () => void) =>
  createApi({
    baseUrl: env.EXPO_PUBLIC_API_URL,
    getToken: tokenStore.get,
    onToken: tokenStore.set,
    onUnauthorized: (sent) => void tokenStore.get().then((now) => { if (now === null || now === sent) onUnauthorized(); }, onUnauthorized),
  });

export const receiptHeaders = async () => {
  const t = await tokenStore.get();
  return t ? { Authorization: `Bearer ${t}` } : undefined;
};
