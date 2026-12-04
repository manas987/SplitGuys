// Route-level test helper: builds a Request and calls an exported route function directly.
type Handler = (
  req: Request,
  next?: { params: Promise<Record<string, string>> },
) => Promise<Response>;

export type CallOpts = {
  method?: string;
  path?: string;
  body?: unknown;
  headers?: Record<string, string>;
  params?: Record<string, string>;
  /** Cookie or Bearer value from fixtures.authed(): `{ cookie }` or `{ bearer }`. */
  as?: { cookie?: string; bearer?: string };
};

export async function call(h: Handler, o: CallOpts = {}): Promise<Response> {
  const method = o.method ?? (o.body === undefined ? "GET" : "POST");
  const headers: Record<string, string> = { ...o.headers };
  if (method !== "GET") headers.origin ??= process.env.APP_ORIGIN!;
  if (o.as?.bearer) headers.authorization = o.as.bearer;
  else if (o.as?.cookie) headers.cookie = o.as.cookie;
  let body: BodyInit | undefined;
  if (o.body instanceof FormData) {
    // Encode up front so the request carries Content-Length like a browser upload does.
    const enc = new Request("http://localhost", { method: "POST", body: o.body });
    headers["content-type"] = enc.headers.get("content-type")!; // read before consuming the body
    body = await enc.arrayBuffer();
    headers["content-length"] ??= String(body.byteLength);
  }
  else if (o.body !== undefined) {
    headers["content-type"] ??= "application/json";
    body = JSON.stringify(o.body);
  }
  const req = new Request(`http://localhost${o.path ?? "/api/x"}`, {
    method,
    headers,
    body,
  });
  return h(req, { params: Promise.resolve(o.params ?? {}) });
}

export const errCode = async (r: Response) =>
  ((await r.json()) as { error: { code: string } }).error.code;
