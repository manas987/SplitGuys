import { expect, spyOn, test } from "bun:test";
import { SplitError } from "@repo/core";
import { z } from "zod";
import { HttpError, conflict, errorResponse, notFound } from "./errors";

const body = async (r: Response) =>
  ((await r.json()) as { error: Record<string, unknown> }).error;

test("HttpError maps to its status and body", async () => {
  const r = errorResponse(conflict("ALREADY_FRIENDS", "Already friends"));
  expect(r.status).toBe(409);
  expect(await body(r)).toEqual({
    code: "ALREADY_FRIENDS",
    message: "Already friends",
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

test("audit: a ZodError that isn't the request's (e.g. a bad env var) is a logged 500 that leaks nothing", async () => {
  const err = z.object({ APP_ORIGIN: z.url() }).safeParse({ APP_ORIGIN: "" }).error!;
  const r = errorResponse(err);
  expect(r.status).toBe(500);
  expect(JSON.stringify(await body(r))).not.toContain("APP_ORIGIN");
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
