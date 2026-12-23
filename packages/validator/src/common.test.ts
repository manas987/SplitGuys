import { describe, expect, test } from "bun:test";
import {
  AmountMinor,
  CurrencyCode,
  Email,
  IsoDate,
  MinorString,
  Name,
  PageQuery,
  SignedMinorString,
  Uuid,
} from "./common";

const ok = (
  s: { safeParse: (v: unknown) => { success: boolean } },
  v: unknown,
) => expect(s.safeParse(v).success).toBe(true);
const bad = (
  s: { safeParse: (v: unknown) => { success: boolean } },
  v: unknown,
) => expect(s.safeParse(v).success).toBe(false);

describe("money strings", () => {
  test("MinorString parses to bigint", () => {
    expect(MinorString.parse("0")).toBe(0n);
    expect(MinorString.parse("1234")).toBe(1234n);
    expect(MinorString.parse("999999999999")).toBe(999999999999n);
  });
  test("MinorString rejects non-canonical input", () => {
    for (const v of [
      "012",
      "1.5",
      "-1",
      1234,
      "",
      " 1",
      "1e3",
      "1,000",
      "9999999999999",
      12n,
    ])
      bad(MinorString, v);
  });
  test("AmountMinor is > 0 and <= 1e11", () => {
    expect(AmountMinor.parse("1")).toBe(1n);
    expect(AmountMinor.parse("100000000000")).toBe(100_000_000_000n);
    for (const v of ["0", "012", "1.5", "-1", 1234, "100000000001"])
      bad(AmountMinor, v);
  });
  test("SignedMinorString allows negatives", () => {
    expect(SignedMinorString.parse("-500")).toBe(-500n);
    expect(SignedMinorString.parse("0")).toBe(0n);
    for (const v of ["-012", "+5", "1.5", -5]) bad(SignedMinorString, v);
  });
});

describe("scalars", () => {
  test("Uuid", () => {
    ok(Uuid, "6f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b");
    bad(Uuid, "not-a-uuid");
  });
  test("CurrencyCode uses core currency list", () => {
    ok(CurrencyCode, "USD");
    ok(CurrencyCode, "KWD");
    bad(CurrencyCode, "XYZ");
    bad(CurrencyCode, "usd");
  });
  test("IsoDate", () => {
    ok(IsoDate, "2026-12-11");
    bad(IsoDate, "2026-13-01");
    bad(IsoDate, "11/12/2026");
  });
  test("IsoDate bounds years to 1900-9999", () => {
    ok(IsoDate, "1900-01-01");
    ok(IsoDate, "9999-12-31");
    bad(IsoDate, "0000-01-01");
    bad(IsoDate, "1899-12-31");
    bad(IsoDate, "2026-02-30");
  });
  test("Email lowercases and caps length", () => {
    expect(Email.parse("Alice@Example.COM")).toBe("alice@example.com");
    bad(Email, "nope");
    bad(Email, `${"a".repeat(245)}@example.com`);
  });
  test("Name trims and bounds", () => {
    expect(Name.parse("  Bob ")).toBe("Bob");
    bad(Name, "   ");
    bad(Name, "x".repeat(101));
  });
  test("PageQuery coerces and defaults limit", () => {
    expect(PageQuery.parse({})).toEqual({ limit: 20 });
    expect(PageQuery.parse({ limit: "50", cursor: "abc" })).toEqual({
      limit: 50,
      cursor: "abc",
    });
    bad(PageQuery, { limit: "0" });
    bad(PageQuery, { limit: "51" });
    bad(PageQuery, { limit: "1.5" });
    bad(PageQuery, { cursor: "x".repeat(201) });
  });
});

test("audit: Name rejects control and bidi-override characters (keeps emoji ZWJ sequences)", () => {
  expect(Name.safeParse("‮evil").success).toBe(false);
  expect(Name.safeParse("a\u0007b").success).toBe(false);
  expect(Name.safeParse("👨‍👩‍👧 Family").success).toBe(true);
});

test("Uuid lower-cases, so ids from bodies match Postgres and lock keys", () => {
  expect(Uuid.parse("6F1C2A8E-3B4D-4E5F-9A6B-7C8D9E0F1A2B")).toBe(
    "6f1c2a8e-3b4d-4e5f-9a6b-7c8d9e0f1a2b",
  );
});

test("hunt #53: a name made only of invisible characters is refused", () => {
  expect(Name.safeParse("\u200B\u200B").success).toBe(false);
  expect(Name.safeParse("\u3164").success).toBe(false); // Hangul filler, renders blank
  expect(Name.safeParse("Zoë 李").success).toBe(true);
  expect(Name.safeParse("😀").success).toBe(true);
});
