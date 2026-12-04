import { createApi } from "@repo/api-client";
import { env } from "@/env";
import { tokenStore } from "./tokenStore";

export const makeApi = (onUnauthorized: () => void) =>
  createApi({ baseUrl: env.EXPO_PUBLIC_API_URL, getToken: tokenStore.get, onUnauthorized });

export const receiptHeaders = async () => {
  const t = await tokenStore.get();
  return t ? { Authorization: `Bearer ${t}` } : undefined;
};
