import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { Avatar, AvatarStack } from "./Avatar";
import { EmptyState } from "./EmptyState";

test("Avatar renders initials with a stable tint", () => {
  const out = html(<Avatar user={{ id: "u1", name: "Priya Shah" }} />);
  expect(out).toContain("PS");
  expect(out).toContain("background");
});

test("AvatarStack caps at 4 and shows +N", () => {
  const users = Array.from({ length: 6 }, (_, i) => ({ id: `u${i}`, name: `User ${i}` }));
  const out = html(<AvatarStack users={users} />);
  expect(out).toContain("+2");
  expect((out.match(/data-avatar/g) ?? []).length).toBe(4);
});

test("EmptyState: serif title, calm copy, optional action", () => {
  const out = html(<EmptyState title="Nothing to split yet." body="Add an expense to get started." action={<button>Add</button>} />);
  expect(out).toContain("Nothing to split yet.");
  expect(out).toContain("font-serif");
  expect(out).toContain("<button>Add</button>");
});
