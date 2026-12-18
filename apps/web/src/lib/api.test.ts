import { afterEach, expect, mock, test } from "bun:test";

const replace = mock((_: string) => {});
const assign = mock((_: string) => {});

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
});

test("401 → one history-free redirect to /login, even when many requests fail", async () => {
  (globalThis as { window?: unknown }).window = {
    location: { pathname: "/dashboard", search: "?x=1", replace, assign },
  };
  const { toLogin } = await import("./api");
  toLogin();
  toLogin();
  toLogin();
  expect(assign).not.toHaveBeenCalled();
  expect(replace).toHaveBeenCalledTimes(1);
  expect(replace.mock.calls[0]![0]).toBe("/login?next=%2Fdashboard%3Fx%3D1");
});

test("leaveTo wins over a 401 bounce racing it (account deleted → /?deleted=1, not /login)", async () => {
  replace.mockClear();
  (globalThis as { window?: unknown }).window = { location: { pathname: "/account", search: "", replace, assign } };
  const fresh = "./api.ts?leave"; // fresh module copy: the test above already redirected
  const { leaveTo, toLogin } = (await import(fresh)) as typeof import("./api");
  leaveTo("/?deleted=1");
  toLogin();
  expect(replace.mock.calls.map((c) => c[0])).toEqual(["/?deleted=1"]);
});
