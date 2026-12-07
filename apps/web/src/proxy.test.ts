import { expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { config, proxy } from "./proxy";

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, { headers: cookie ? { cookie } : {} });

test("app routes without a session cookie redirect to /login?next=", () => {
  const res = proxy(req("/groups/1?add=1"));
  expect(res.status).toBe(307);
  expect(res.headers.get("location")).toBe("http://localhost:3000/login?next=%2Fgroups%2F1%3Fadd%3D1");
});

test("auth pages with a cookie redirect to /dashboard", () => {
  expect(proxy(req("/login", "sw_session=x")).headers.get("location")).toBe("http://localhost:3000/dashboard");
});

test("everything else passes through", () => {
  expect(proxy(req("/dashboard", "sw_session=x")).headers.get("location")).toBeNull();
  expect(proxy(req("/login")).headers.get("location")).toBeNull();
  expect(proxy(req("/")).headers.get("location")).toBeNull();
});

test("/signup is gone from the proxy (the page just redirects to /login)", () => {
  expect(config.matcher).not.toContain("/signup");
});
