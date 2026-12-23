import { describe, expect, mock, test } from "bun:test";
import { createClient, type ClientOptions } from "./client.ts";
import { ApiError, NetworkError } from "./errors.ts";
import { fakeFetch, headersOf, json, rejection } from "./testUtils.ts";

function setup(opts: Partial<ClientOptions> = {}, respond?: Parameters<typeof fakeFetch>[0]) {
  const f = fakeFetch(respond);
  return { ...f, client: createClient({ baseUrl: "http://api.test", fetch: f.fetch, ...opts }) };
}

describe("createClient", () => {
  test("prefixes baseUrl + /api and sends JSON body", async () => {
    const { client, calls } = setup();
    await client.request("POST", "/groups", { body: { name: "Trip" } });
    expect(calls[0]!.url).toBe("http://api.test/api/groups");
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.init.body).toBe('{"name":"Trip"}');
    expect(headersOf(calls[0]!).get("content-type")).toBe("application/json");
  });

  test("empty baseUrl gives a relative path (web same-origin)", async () => {
    const { client, calls } = setup({ baseUrl: "" });
    await client.request("GET", "/me");
    expect(calls[0]!.url).toBe("/api/me");
    expect(calls[0]!.init.body).toBeUndefined();
    expect(headersOf(calls[0]!).get("content-type")).toBeNull();
  });

  test("encodes query, skipping undefined/null", async () => {
    const { client, calls } = setup();
    await client.request("GET", "/expenses", {
      query: { limit: 20, cursor: "a b&c", groupId: undefined, friendId: null },
    });
    expect(calls[0]!.url).toBe("http://api.test/api/expenses?limit=20&cursor=a%20b%26c");
  });

  test("Bearer header when getToken returns a token (sync or async)", async () => {
    const a = setup({ getToken: () => "tok1" });
    await a.client.request("GET", "/me");
    expect(headersOf(a.calls[0]!).get("authorization")).toBe("Bearer tok1");
    const b = setup({ getToken: async () => "tok2" });
    await b.client.request("GET", "/me");
    expect(headersOf(b.calls[0]!).get("authorization")).toBe("Bearer tok2");
  });

  test("no Authorization header when token is null", async () => {
    const { client, calls } = setup({ getToken: () => null });
    await client.request("GET", "/me");
    expect(headersOf(calls[0]!).get("authorization")).toBeNull();
  });

  test("credentials passthrough (web cookie mode)", async () => {
    const { client, calls } = setup({ credentials: "include" });
    await client.request("GET", "/me");
    expect(calls[0]!.init.credentials).toBe("include");
  });

  test("money strings round-trip untouched", async () => {
    const body = { amountMinor: "123456789012", shares: [{ paidMinor: "0", owedMinor: "-500" }] };
    const { client, calls } = setup({}, ({ init }) => json(201, JSON.parse(String(init.body))));
    const res = await client.request<typeof body>("POST", "/expenses", { body });
    expect(calls[0]!.init.body).toContain('"amountMinor":"123456789012"');
    expect(res).toEqual(body);
    expect(typeof res.amountMinor).toBe("string");
  });

  test("204 resolves undefined", async () => {
    const { client } = setup({}, () => new Response(null, { status: 204 }));
    expect(await client.request("DELETE", "/friends/x")).toBeUndefined();
  });

  test("FormData body is sent as-is without JSON content-type", async () => {
    const { client, calls } = setup();
    const fd = new FormData();
    fd.append("file", new Blob(["x"], { type: "image/png" }), "r.png");
    await client.request("POST", "/expenses/1/receipt", { body: fd });
    expect(calls[0]!.init.body).toBe(fd);
    expect(headersOf(calls[0]!).get("content-type")).toBeNull();
  });

  test("passes AbortSignal through", async () => {
    const { client, calls } = setup();
    const ctrl = new AbortController();
    await client.request("GET", "/me", { signal: ctrl.signal });
    expect(calls[0]!.init.signal).toBeInstanceOf(AbortSignal); // wrapped: the caller's abort or the timeout
  });

  test("JSON error body → ApiError{status, code, message, details}", async () => {
    const { client } = setup({}, () =>
      json(422, { error: { code: "SPLIT_INVALID", message: "bad", details: { reason: "PERCENT_NOT_100" } } }),
    );
    const err = await rejection(client.request("POST", "/expenses"));
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: "SPLIT_INVALID", message: "bad" });
    expect(err.details).toEqual({ reason: "PERCENT_NOT_100" });
  });

  test("non-JSON error body → ApiError INTERNAL with status", async () => {
    const { client } = setup({}, () => new Response("<html>oops", { status: 502 }));
    const err = await rejection(client.request("GET", "/me"));
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 502, code: "INTERNAL" });
  });

  test("429 exposes Retry-After seconds", async () => {
    const { client } = setup({}, () =>
      json(429, { error: { code: "RATE_LIMITED", message: "slow" } }, { "Retry-After": "42" }),
    );
    const err = await rejection(client.request("POST", "/auth/login"));
    expect(err).toMatchObject({ status: 429, code: "RATE_LIMITED", retryAfterSec: 42 });
  });

  test("401 UNAUTHENTICATED calls onUnauthorized and still throws", async () => {
    const onUnauthorized = mock(() => {});
    const { client } = setup({ onUnauthorized }, () =>
      json(401, { error: { code: "UNAUTHENTICATED", message: "no" } }),
    );
    await expect(client.request("GET", "/me")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  test("401 INVALID_CREDENTIALS (bad login) does not call onUnauthorized", async () => {
    const onUnauthorized = mock(() => {});
    const { client } = setup({ onUnauthorized }, () =>
      json(401, { error: { code: "INVALID_CREDENTIALS", message: "no" } }),
    );
    await expect(client.request("POST", "/auth/login")).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  test("fetch rejection → NetworkError with cause", async () => {
    const boom = new TypeError("Network request failed");
    const { client } = setup({}, () => Promise.reject(boom));
    const err = await rejection(client.request("GET", "/me"));
    expect(err).toBeInstanceOf(NetworkError);
    expect(err.cause).toBe(boom);
  });

  test("abort is rethrown as-is, not wrapped", async () => {
    const abort = new DOMException("aborted", "AbortError");
    const { client } = setup({}, () => Promise.reject(abort));
    expect(await rejection(client.request("GET", "/me"))).toBe(abort);
  });

  test("url() resolves server-relative paths against baseUrl (receipt images on mobile)", () => {
    expect(setup().client.url("/api/receipts/r1")).toBe("http://api.test/api/receipts/r1");
    expect(setup({ baseUrl: "" }).client.url("/api/receipts/r1")).toBe("/api/receipts/r1");
  });

  test("defaults to global fetch when none injected", async () => {
    const f = fakeFetch();
    const orig = globalThis.fetch;
    globalThis.fetch = f.fetch;
    try {
      await createClient({ baseUrl: "" }).request("GET", "/health");
      expect(f.calls[0]!.url).toBe("/api/health");
    } finally {
      globalThis.fetch = orig;
    }
  });

  test("a 200 that isn't JSON (captive-portal login page) is a NetworkError, so queued writes wait and retry", async () => {
    const { client } = setup({}, () => new Response("<html>Sign in to Wi-Fi</html>", { status: 200, headers: { "Content-Type": "text/html" } }));
    expect(await rejection(client.request("POST", "/expenses", { body: {} }))).toBeInstanceOf(NetworkError);
  });

  test("Retry-After as an HTTP date becomes seconds from now; junk becomes undefined", async () => {
    const at = new Date(Date.now() + 30_000).toUTCString();
    const date = await rejection(setup({}, () => json(429, { error: { code: "RATE_LIMITED", message: "slow" } }, { "Retry-After": at })).client.request("GET", "/me"));
    expect((date as ApiError).retryAfterSec).toBeGreaterThan(25);
    expect((date as ApiError).retryAfterSec).toBeLessThanOrEqual(30);
    const junk = await rejection(setup({}, () => json(429, { error: { code: "RATE_LIMITED", message: "slow" } }, { "Retry-After": "soon" })).client.request("GET", "/me"));
    expect((junk as ApiError).retryAfterSec).toBeUndefined();
  });
});

test("audit: a request that never answers times out as a NetworkError (so queued writes wait and retry)", async () => {
  const client = createClient({ baseUrl: "", timeoutMs: 20, fetch: ((_: unknown, init: RequestInit) =>
    new Promise((_r, reject) => {
      const no = () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      if (init.signal?.aborted) no(); else init.signal?.addEventListener("abort", no); // like real fetch
    })) as never });
  await expect(client.request("GET", "/me")).rejects.toBeInstanceOf(NetworkError);
});

test("audit: a caller's own abort still surfaces as AbortError", async () => {
  const ctl = new AbortController();
  const client = createClient({ baseUrl: "", fetch: ((_: unknown, init: RequestInit) =>
    new Promise((_r, reject) => {
      const no = () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      if (init.signal?.aborted) no(); else init.signal?.addEventListener("abort", no); // like real fetch
    })) as never });
  const p = client.request("GET", "/me", { signal: ctl.signal });
  ctl.abort();
  await expect(p).rejects.toMatchObject({ name: "AbortError" });
});

test("hunt #37: a body dropped mid-way, or one that stalls, is a NetworkError", async () => {
  const dropped = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode("{\"a\":")); c.error(new TypeError("network")); } });
  const c1 = createClient({ baseUrl: "", fetch: (async () => new Response(dropped, { status: 200 })) as unknown as typeof fetch });
  expect(await c1.request("GET", "/x").catch((e) => e)).toBeInstanceOf(NetworkError);
  // Headers arrive, the body never does; like real fetch, aborting errors the body with AbortError.
  const c2 = createClient({ baseUrl: "", timeoutMs: 50, fetch: (async (_: unknown, i: RequestInit) => {
    let ctl!: ReadableStreamDefaultController;
    const stalled = new ReadableStream({ start(c) { ctl = c; } });
    i.signal?.addEventListener("abort", () => ctl.error(new DOMException("aborted", "AbortError")));
    return new Response(stalled, { status: 200 });
  }) as unknown as typeof fetch });
  expect(await c2.request("GET", "/x").catch((e) => e)).toBeInstanceOf(NetworkError);
});
