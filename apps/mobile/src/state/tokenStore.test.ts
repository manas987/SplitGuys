import { beforeEach, expect, mock, test } from "bun:test";

const store = new Map<string, string>();
mock.module("expo-secure-store", () => ({
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => void store.set(k, v),
  deleteItemAsync: async (k: string) => void store.delete(k),
}));
const { tokenStore, TOKEN_KEY } = await import("./tokenStore");

beforeEach(() => store.clear());

test("uses the sw.token key", () => {
  expect(TOKEN_KEY).toBe("sw.token");
});

test("get returns null when empty", async () => {
  expect(await tokenStore.get()).toBeNull();
});

test("set then get round-trips; clear removes", async () => {
  await tokenStore.set("abc");
  expect(store.get("sw.token")).toBe("abc");
  expect(await tokenStore.get()).toBe("abc");
  await tokenStore.clear();
  expect(await tokenStore.get()).toBeNull();
});
