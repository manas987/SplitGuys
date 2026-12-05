import { expect, test } from "bun:test";
import { dismissToast, getToasts, subscribeToasts, toast, toastUndo } from "./toast";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("toast() shows one pill at a time and notifies subscribers", () => {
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

test("toasts auto-dismiss after their duration", async () => {
  toast("Saved", { duration: 20 });
  expect(getToasts()).toHaveLength(1);
  await wait(40);
  expect(getToasts()).toHaveLength(0);
});

test("Undo runs the action and dismisses", () => {
  let undone = false;
  toast("Deleted", { action: { label: "Undo", run: () => (undone = true) } });
  getToasts()[0]!.action!.run();
  expect(undone).toBe(true);
  expect(getToasts()).toHaveLength(0);
});

test("toastUndo: success toast whose Undo triggers the reverse mutation", () => {
  const calls: string[] = [];
  toastUndo("Expense deleted", () => calls.push("restore"));
  expect(getToasts()[0]).toMatchObject({ message: "Expense deleted", action: { label: "Undo" } });
  getToasts()[0]!.action!.run();
  expect(calls).toEqual(["restore"]);
});
