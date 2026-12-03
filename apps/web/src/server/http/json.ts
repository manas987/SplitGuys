/** JSON.stringify that turns bigint money into decimal strings (§4.1), so a forgotten conversion can't throw. */
export const stringify = (v: unknown): string =>
  JSON.stringify(v, (_, x) => (typeof x === "bigint" ? x.toString() : x));

export function json(
  data: unknown,
  init: { status?: number; headers?: HeadersInit } = {},
): Response {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(stringify(data), { status: init.status ?? 200, headers });
}

export const noContent = (headers?: HeadersInit): Response =>
  new Response(null, { status: 204, headers });
