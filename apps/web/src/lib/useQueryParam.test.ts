import { expect, test } from "bun:test";
import { overlayNav } from "./useQueryParam";

const q = (s: string) => new URLSearchParams(s);

test("opening an overlay pushes; switching overlays replaces; closing one we pushed goes back", () => {
  expect(overlayNav(q(""), q("add=1"), false)).toBe("push");
  expect(overlayNav(q("expense=e1"), q("edit=e1"), true)).toBe("replace");
  expect(overlayNav(q("add=1&groupId=g"), q(""), true)).toBe("back");
});

test("closing a deep-linked overlay (nothing of ours to go back to) replaces, so Back never reopens it", () => {
  expect(overlayNav(q("expense=e1"), q(""), false)).toBe("replace");
});

test("non-overlay changes push as before", () => {
  expect(overlayNav(q("tab=1"), q("tab=2"), false)).toBe("push");
});
