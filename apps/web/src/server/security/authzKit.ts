// Shared harness for the authz*.test.ts matrix: calls exported route handlers directly.
import { pool } from "../db/client";
import { resetLoginFailures } from "../features/Auth/handlers";
import {
  authed,
  makeExpense,
  makeFriends,
  makeGroup,
  makeUser,
  resetDb,
  resetRateLimits,
} from "../test/fixtures";

export const ORIGIN = process.env.APP_ORIGIN ?? "http://localhost:3000";
export const EVIL = "https://evil.example";
export type Auth = { cookie: string; bearer: string };
type Handler = (
  req: Request,
  ctx: { params: Promise<Record<string, string>> },
) => Promise<Response>;

export type Call = {
  auth?: Auth | null;
  via?: "cookie" | "bearer";
  body?: unknown;
  form?: FormData;
  /** send the FormData as a stream with no Content-Length header */
  stream?: boolean;
  /** undefined → APP_ORIGIN on non-GET; null → no Origin header */
  origin?: string | null;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  params?: Record<string, string>;
};

/** route = path under app/api, e.g. "groups/[id]/members". Missing module/export → throws (red test). */
export async function api(
  method: string,
  route: string,
  c: Call = {},
): Promise<Response> {
  const mod = (await import(`../../app/api/${route}/route.ts`)) as Record<
    string,
    Handler | undefined
  >;
  const h = mod[method];
  if (!h) throw new Error(`${method} /api/${route} is not exported`);
  const params = c.params ?? {};
  const url = new URL(
    `${ORIGIN}/api/${route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? k)}`,
  );
  for (const [k, v] of Object.entries(c.query ?? {}))
    url.searchParams.set(k, v);
  const headers = new Headers(c.headers);
  if (c.auth)
    headers.set(
      c.via === "bearer" ? "authorization" : "cookie",
      c.via === "bearer" ? c.auth.bearer : c.auth.cookie,
    );
  const origin =
    c.origin === undefined ? (method === "GET" ? null : ORIGIN) : c.origin;
  if (origin) headers.set("origin", origin);
  let body: BodyInit | undefined;
  if (c.form) {
    // Serialize so Content-Length is known, like a real browser upload (stream: omit it).
    const r = new Request(url, { method: "POST", body: c.form });
    headers.set("content-type", r.headers.get("content-type")!);
    if (c.stream) body = r.body!;
    else {
      const buf = await r.arrayBuffer();
      body = buf;
      if (!headers.has("content-length")) headers.set("content-length", String(buf.byteLength));
    }
  } else if (c.body !== undefined) {
    body = JSON.stringify(c.body);
    headers.set("content-type", "application/json");
  }
  return h(new Request(url, { method, headers, body, duplex: "half" } as RequestInit), {
    params: Promise.resolve(params),
  });
}

export const expenseBody = (
  groupId: string | null,
  payerId: string,
  userIds: string[],
  description = "Taxi",
) => ({
  groupId,
  description,
  currencyCode: "USD",
  amountMinor: "1000",
  date: "2026-12-01",
  payers: [{ userId: payerId, amountMinor: "1000" }],
  split: { type: "equal", userIds },
});

export const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d,
]);
export const fileForm = (bytes: BlobPart, name = "r.png", type = "image/png") => {
  const f = new FormData();
  f.set("file", new File([bytes], name, { type }));
  return f;
};

/**
 * a: victim/owner. b: attacker (stranger to a). c: a's friend + member of g. d: b's friend.
 * f: a's friend with zero balance. g: a's group {a,c}; gb: b's group {b,d}.
 * e: group expense in g (a paid, a+c). e2: non-group a+c. comment: a's comment on e.
 */
export async function world() {
  await resetDb();
  resetRateLimits();
  resetLoginFailures();
  const a = await makeUser({ name: "Alice", email: "alice.victim@example.com" });
  const b = await makeUser({ name: "Mallory" });
  const c = await makeUser({ name: "Carol" });
  const d = await makeUser({ name: "Dave" });
  const f = await makeUser({ name: "Frank" });
  await makeFriends(a, c);
  await makeFriends(a, f);
  await makeFriends(b, d);
  const g = await makeGroup(a, [c]);
  const gb = await makeGroup(b, [d]);
  const e = await makeExpense({ by: a, participants: [a, c], groupId: g.id });
  const e2 = await makeExpense({ by: a, participants: [a, c] });
  const { rows } = await pool().query<{ id: string }>(
    "INSERT INTO comments (expense_id, user_id, kind, content) VALUES ($1, $2, 'user', 'hi') RETURNING id",
    [e.id, a.id],
  );
  return {
    a, b, c, d, f, g, gb, e, e2,
    comment: rows[0]!.id,
    A: await authed(a),
    B: await authed(b),
    C: await authed(c),
  };
}
export type World = Awaited<ReturnType<typeof world>>;

/** Uploads a receipt on w.e as a; returns its id. */
export async function receipt(w: World): Promise<string> {
  const r = await api("POST", "expenses/[id]/receipt", {
    auth: w.A,
    params: { id: w.e.id },
    form: fileForm(PNG),
  });
  if (r.status !== 201) throw new Error(`receipt upload failed: ${r.status}`);
  return ((await r.json()) as { id: string }).id;
}

/** Response must never carry secrets. */
export const SECRET = /scrypt\$|password_?hash|token_?hash|passwordHash|tokenHash/i;
