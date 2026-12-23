import { describe, expect, test } from "bun:test";
import { groupNameFromFile, initialPicks, picksProblem, toPeople } from "./importPicks";

const pick = (choice: string, email = "", name = "") => ({ choice, email, name });

describe("import picks", () => {
  test("groupNameFromFile turns a Splitwise export name into a title", () => {
    expect(groupNameFromFile("dharma-valley_2026-12-13_export.csv")).toBe("Dharma Valley");
    expect(groupNameFromFile(".csv")).toBe("Imported group");
  });

  test("initialPicks follows the server's suggestions", () => {
    const p = initialPicks({ people: [
      { name: "Me", suggestion: { kind: "me" } }, { name: "Bo", suggestion: { kind: "user", userId: "u1" } }, { name: "Cy", suggestion: null },
    ] });
    expect(p.map((x) => x.choice)).toEqual(["me", "user:u1", "new"]);
    expect(p[2]!.name).toBe("Cy");
  });

  test("picksProblem: exactly one me, emails for new people, no friend twice", () => {
    expect(picksProblem([pick("user:a"), pick("new", "x@y.co")])).toBe("Pick which person is you.");
    expect(picksProblem([pick("me"), pick("me")])).toBe("Pick which person is you.");
    expect(picksProblem([pick("me"), pick("new", "nope")])).toBe("Add an email for everyone new.");
    expect(picksProblem([pick("me"), pick("user:a"), pick("user:a")])).toBe("Two people are matched to the same friend.");
    expect(picksProblem([pick("me"), pick("user:a"), pick("new", " x@y.co ")])).toBeNull();
  });

  test("toPeople builds the API body; new people fall back to their email as name", () => {
    expect(toPeople([pick("me"), pick("user:a"), pick("new", " X@Y.co ", " "), pick("new", "z@y.co", " Zed ")])).toEqual([
      { kind: "me" }, { kind: "user", userId: "a" }, { kind: "email", email: "x@y.co", name: "X@Y.co" }, { kind: "email", email: "z@y.co", name: "Zed" },
    ]);
  });
});

test("hunt #72: picks the server would refuse are caught here (email shape, same email twice, long name)", () => {
  const me = { choice: "me", email: "", name: "Me" };
  const nu = (email: string, name = "N") => ({ choice: "new", email, name });
  expect(picksProblem([me, nu("a@b.c")])).toBe("Add an email for everyone new."); // zod refuses a 1-letter TLD
  expect(picksProblem([me, nu("a..b@x.com")])).toBe("Add an email for everyone new.");
  expect(picksProblem([me, nu("a@x.com"), nu("A@x.com ")])).toBe("Two people have the same email.");
  expect(picksProblem([me, nu("a@x.com", "x".repeat(101))])).toBe("Names can be up to 100 characters.");
  expect(picksProblem([me, nu("ok@x.com")])).toBeNull();
});

test("hunt #72: group name from a re-downloaded or non-ASCII file name", () => {
  expect(groupNameFromFile("dharma-valley_2026-12-13_export (1).csv")).toBe("Dharma Valley");
  expect(groupNameFromFile("café-crew_2026-12-13_export.csv")).toBe("Café Crew");
  expect(groupNameFromFile("o'brien flat.csv")).toBe("O'brien Flat");
});
