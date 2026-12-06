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

test("password reset pages work even with a (possibly stale) session cookie", () => {
  for (const p of ["/forgot-password", "/reset-password?token=abc"]) {
    expect(proxy(req(p, "sw_session=stale")).headers.get("location")).toBeNull();
  }
  expect(config.matcher).not.toContain("/reset-password");
  expect(config.matcher).not.toContain("/forgot-password");
});
