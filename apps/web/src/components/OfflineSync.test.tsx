import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { OfflineBannerView } from "./OfflineBanner";
import { PendingWritesView } from "./PendingWrites";

const text = (s: string) => s.replace(/<[^>]+>/g, "");

test("offline banner shows only when offline", () => {
  expect(html(<OfflineBannerView online />)).toBe("");
  expect(text(html(<OfflineBannerView online={false} />))).toContain("You&#x27;re offline");
});

test("pending writes: one row per queued write with its amount; nothing when the queue is empty", () => {
  expect(html(<PendingWritesView writes={[]} />)).toBe("");
  const out = text(html(<PendingWritesView writes={[
    { key: 1, kind: "expense", description: "Dinner", amountMinor: "120000", currencyCode: "INR", groupId: null, userIds: [] },
    { key: 2, kind: "comment", description: "Comment: hi", userIds: [] },
  ]} />));
  expect(out).toContain("Waiting to sync");
  expect(out).toContain("Dinner");
  expect(out).toContain("₹1,200.00");
  expect(out).toContain("Comment: hi");
});

test("pending writes online read 'Saving…'; a rejected one says why; only rejected ones read 'Couldn't save'", () => {
  const failed = { key: 1, kind: "expense" as const, description: "Dinner", userIds: [], failed: "Not in group" };
  const out = text(html(<PendingWritesView online onDismiss={() => {}} writes={[failed, { key: 2, kind: "comment", description: "hi", userIds: [] }]} />));
  expect(out).toContain("Saving…");
  expect(out).toContain("Not in group");
  expect(text(html(<PendingWritesView online onDismiss={() => {}} writes={[failed]} />))).toMatch(/^Couldn(&#x27;|')t save/);
});
