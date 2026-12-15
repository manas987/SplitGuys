import { expect, test } from "bun:test";
import { rememberJoin, takeJoin } from "./pendingJoin";

test("remembers a join code from a full link or a path, hands it out once", () => {
  const id = "13586077-32dd-4eae-a39d-777b602b1a72";
  rememberJoin(`https://split-guys-wine.vercel.app/join/${id}`);
  expect(takeJoin()).toBe(id);
  expect(takeJoin()).toBeNull();
  rememberJoin(`/join/${id.toUpperCase()}`);
  rememberJoin("/groups/abc"); // other links don't clear it
  expect(takeJoin()).toBe(id);
  rememberJoin("/join/not-a-code");
  expect(takeJoin()).toBeNull();
});
