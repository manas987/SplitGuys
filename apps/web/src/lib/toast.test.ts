import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { dismissToast, getToasts, subscribeToasts, TOAST_MS, toast, toastUndo, UNDO_MS } from "./toast";

// Fake timers: expiry is stepped exactly, not raced against a real clock (T-05).
const wait = (ms: number) => jest.advanceTimersByTime(ms);
beforeEach(() => jest.useFakeTimers());
afterEach(() => (dismissToast(), jest.useRealTimers()));

test("toast() replaces a plain toast and notifies subscribers", () => {
  let calls = 0;
  const off = subscribeToasts(() => calls++);
  toast("Expense added");
  toast("Payment recorded");
  expect(getToasts().map((t) => t.message)).toEqual(["Payment recorded"]);
  expect(calls).toBe(2);
  off();
  dismissToast();
  expect(getToasts()).toEqual([]);
});

test("an Undo toast is never pushed away by a newer toast: they show together (U-09)", () => {
  toastUndo("Expense deleted", () => {});
  toast("Payment recorded");
  toast("Comment added");
  expect(getToasts().map((t) => t.message)).toEqual(["Expense deleted", "Comment added"]);
  dismissToast();
});

test("Undo toasts last 8 s by default, plain ones 4 s", () => {
  expect(UNDO_MS).toBe(8000);
  expect(TOAST_MS).toBe(4000);
});

test("each toast expires on its own timer", async () => {
  toast("Deleted", { duration: 60, action: { label: "Undo", run: () => {} } });
  toast("Saved", { duration: 10 });
  wait(30);
  expect(getToasts().map((t) => t.message)).toEqual(["Deleted"]);
  wait(60);
  expect(getToasts()).toEqual([]);
});

test("toasts auto-dismiss after their duration", async () => {
  toast("Saved", { duration: 20 });
  expect(getToasts()).toHaveLength(1);
  wait(40);
  expect(getToasts()).toHaveLength(0);
});

test("Undo runs the action and dismisses", () => {
  let undone = false;
  toast("Deleted", { action: { label: "Undo", run: () => (undone = true) } });
  getToasts()[0]!.action!.run();
  expect(undone).toBe(true);
  expect(getToasts()).toHaveLength(0);
  dismissToast();
});

test("toastUndo: success toast whose Undo triggers the reverse mutation", () => {
  const calls: string[] = [];
  toastUndo("Expense deleted", () => calls.push("restore"));
  expect(getToasts()[0]).toMatchObject({ message: "Expense deleted", action: { label: "Undo" } });
  getToasts()[0]!.action!.run();
  expect(calls).toEqual(["restore"]);
});
