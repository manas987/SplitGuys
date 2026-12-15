import { expect, test } from "bun:test";
import { keys } from "@repo/api-client";
import { ApiProvider, useMe, usePendingWrites } from "@repo/api-client/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToString } from "react-dom/server";
import { api } from "./api";

// The server never has data, so during server render AND hydration the hooks must look "pending" even when
// the browser cache (restored from localStorage) already holds data; otherwise React reports a hydration mismatch.
function Probe() {
  const me = useMe();
  return <p>{me.data ? `hi ${me.data.name}` : "loading"} · {usePendingWrites().length} pending</p>;
}

test("query hooks render the server's pending state, even with a warm cache", () => {
  const qc = new QueryClient();
  qc.setQueryData(keys.me(), { id: "u1", name: "Asha" });
  const html = renderToString(<QueryClientProvider client={qc}><ApiProvider api={api}><Probe /></ApiProvider></QueryClientProvider>);
  expect(html).toContain("loading");
  expect(html).not.toContain("Asha");
});
