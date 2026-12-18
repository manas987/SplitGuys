import { expect, test } from "bun:test";
import { pushToast, toastMs } from "./toasts";

type T = { id: number; action?: object };
const plain = (id: number): T => ({ id });
const undo = (id: number): T => ({ id, action: {} });

test("a new toast replaces plain ones but never an Undo toast; at most 3 (U-09)", () => {
  expect(pushToast([plain(1)], plain(2))).toEqual([plain(2)]);
  expect(pushToast([undo(1), plain(2)], plain(3))).toEqual([undo(1), plain(3)]);
  expect(pushToast([undo(1), undo(2), undo(3)], plain(4))).toEqual([undo(2), undo(3), plain(4)]);
});

test("Undo toasts last 8 s, plain ones 4 s", () => {
  expect(toastMs(undo(1))).toBe(8000);
  expect(toastMs(plain(1))).toBe(4000);
});
