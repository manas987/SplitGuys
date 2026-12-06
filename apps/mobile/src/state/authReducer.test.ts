import { expect, test } from "bun:test";
import { authReducer, initialAuth } from "./authReducer";

test("starts loading", () => {
  expect(initialAuth).toEqual({ status: "loading", token: null });
});

test("loaded with a token signs in, without one signs out", () => {
  expect(authReducer(initialAuth, { type: "loaded", token: "t" })).toEqual({ status: "signedIn", token: "t" });
  expect(authReducer(initialAuth, { type: "loaded", token: null })).toEqual({ status: "signedOut", token: null });
});

test("signIn and signOut", () => {
  const s = authReducer(initialAuth, { type: "signIn", token: "t" });
  expect(s).toEqual({ status: "signedIn", token: "t" });
  expect(authReducer(s, { type: "signOut" })).toEqual({ status: "signedOut", token: null });
});

test("signOut can carry a notice for the login screen; signing in drops it", () => {
  const s = authReducer(authReducer(initialAuth, { type: "signIn", token: "t" }), { type: "signOut", notice: "Your account was deleted" });
  expect(s).toEqual({ status: "signedOut", token: null, notice: "Your account was deleted" });
  expect(authReducer(s, { type: "signIn", token: "u" })).toEqual({ status: "signedIn", token: "u" });
});
