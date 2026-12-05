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
