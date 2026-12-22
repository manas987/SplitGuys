import { expect, test } from "bun:test";
import { AddMember, CreateGroup, UpdateGroup } from "./groups";

const U = "6f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b";

test("CreateGroup defaults type and memberIds", () => {
  expect(CreateGroup.parse({ name: "Trip" })).toEqual({
    name: "Trip",
    type: "other",
    memberIds: [],
  });
  expect(
    CreateGroup.parse({
      name: "T",
      type: "trip",
      defaultCurrency: "INR",
      memberIds: [U],
    }).memberIds,
  ).toEqual([U]);
});
test("CreateGroup rejects bad type, currency, uuid, >200 members (MAX_PEOPLE)", () => {
  expect(CreateGroup.safeParse({ name: "T", type: "party" }).success).toBe(
    false,
  );
  expect(
    CreateGroup.safeParse({ name: "T", defaultCurrency: "XXX" }).success,
  ).toBe(false);
  expect(
    CreateGroup.safeParse({ name: "T", memberIds: ["nope"] }).success,
  ).toBe(false);
  expect(
    CreateGroup.safeParse({ name: "T", memberIds: Array(201).fill(U) }).success,
  ).toBe(false);
});
test("UpdateGroup partial", () => {
  expect(UpdateGroup.parse({ simplifyDebts: false })).toEqual({
    simplifyDebts: false,
  });
  expect(UpdateGroup.safeParse({ simplifyDebts: "no" }).success).toBe(false);
});
test("AddMember by userId or email", () => {
  expect(AddMember.parse({ userId: U })).toEqual({ userId: U });
  expect(AddMember.parse({ email: "E@x.io", name: "E" })).toEqual({
    email: "e@x.io",
    name: "E",
  });
  expect(AddMember.safeParse({ userId: "nope" }).success).toBe(false);
  expect(AddMember.safeParse({}).success).toBe(false);
});
