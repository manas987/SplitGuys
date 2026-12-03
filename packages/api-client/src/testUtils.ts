// Test-only helpers: an injectable fake fetch that records calls.
import { mock } from "bun:test";

export type Call = { url: string; init: RequestInit };

export function fakeFetch(respond: (call: Call) => Response | Promise<Response> = () => json(200, {})) {
  const calls: Call[] = [];
  const fn = mock(async (url: string | URL | Request, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    calls.push(call);
    return respond(call);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export const headersOf = (c: Call) => new Headers(c.init.headers);

/** Resolves to the rejection reason; fails the test if the promise resolves. */
export const rejection = (p: Promise<unknown>): Promise<any> =>
  p.then(
    () => {
      throw new Error("expected rejection");
    },
    (e: unknown) => e,
  );
