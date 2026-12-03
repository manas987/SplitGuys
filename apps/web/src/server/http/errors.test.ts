import { expect, spyOn, test } from "bun:test";
import { SplitError } from "@repo/core";
import { z } from "zod";
import { HttpError, conflict, errorResponse, notFound } from "./errors";

const body = async (r: Response) =>
  ((await r.json()) as { error: Record<string, unknown> }).error;

test("HttpError maps to its status and body", async () => {
  const r = errorResponse(conflict("EMAIL_TAKEN", "Email already registered"));
  expect(r.status).toBe(409);
  expect(await body(r)).toEqual({
    code: "EMAIL_TAKEN",
    message: "Email already registered",
  });
  expect((await body(errorResponse(notFound()))).code).toBe("NOT_FOUND");
});

test("details and extra headers are included", async () => {
  const r = errorResponse(
    new HttpError(429, "RATE_LIMITED", "Slow down", undefined, {
      "Retry-After": "7",
    }),
  );
  expect(r.headers.get("retry-after")).toBe("7");
  expect(
    await body(
      errorResponse(new HttpError(400, "VALIDATION_ERROR", "Bad", { x: 1 })),
    ),
  ).toEqual({
    code: "VALIDATION_ERROR",
    message: "Bad",
    details: { x: 1 },
  });
});

test("ZodError → 400 VALIDATION_ERROR with flattened issues", async () => {
  const err = z.object({ a: z.string() }).safeParse({ a: 1 }).error!;
  const r = errorResponse(err);
  expect(r.status).toBe(400);
  const e = await body(r);
  expect(e.code).toBe("VALIDATION_ERROR");
  expect(
    (e.details as { fieldErrors: Record<string, unknown> }).fieldErrors.a,
  ).toBeDefined();
});

test("SplitError → 422 SPLIT_INVALID with details.reason", async () => {
  const r = errorResponse(new SplitError("PERCENT_NOT_100"));
  expect(r.status).toBe(422);
  expect(await body(r)).toMatchObject({
    code: "SPLIT_INVALID",
    details: { reason: "PERCENT_NOT_100" },
  });
});

test("anything else → 500 INTERNAL, no leak, logged with request id", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const r = errorResponse(new Error("relation users: secret SQL"), "req-1");
  expect(r.status).toBe(500);
  const e = await body(r);
  expect(e).toEqual({
    code: "INTERNAL",
    message: "Internal server error",
    details: { requestId: "req-1" },
  });
  expect(log.mock.calls[0]!.join(" ")).toContain("req-1");
  log.mockRestore();
});
