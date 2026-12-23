import { expect, test } from "bun:test";
import { activityText } from "./activity.ts";

const me = "me", al = { id: "al", name: "Al" };
const g = { name: "Trip" };

test("hunt #73: leaving reads 'left', not 'removed you/someone'", () => {
  expect(activityText({ type: "member_removed", actor: { id: me, name: "Me" }, payload: { userId: me, ...g } }, me)).toBe("You left Trip");
  expect(activityText({ type: "member_removed", actor: al, payload: { userId: "al", ...g } }, me)).toBe("Al left Trip");
  expect(activityText({ type: "member_removed", actor: al, payload: { userId: me, ...g } }, me)).toBe("Al removed you from Trip");
  expect(activityText({ type: "member_removed", actor: al, payload: { userId: "bo", memberName: "Bo", ...g } }, me)).toBe("Al removed Bo from Trip");
});

test("hunt #73: being added as a friend reads 'added you'", () => {
  expect(activityText({ type: "friend_added", actor: al, payload: { userId: me, name: "Me Myself" } }, me)).toBe("Al added you as a friend");
  expect(activityText({ type: "friend_added", actor: { id: me, name: "Me" }, payload: { userId: "al", name: "Al" } }, me)).toBe("You added Al as a friend");
});

test("hunt #95: a long comment excerpt never cuts an emoji in half", () => {
  const t = activityText({ type: "comment_created", actor: { id: "al", name: "Al" }, payload: { description: "Lunch", content: "a".repeat(56) + "😀😀😀😀😀" } }, "me");
  expect(t).toContain("a".repeat(56) + "😀…");
  expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(t)).toBe(false);
});
