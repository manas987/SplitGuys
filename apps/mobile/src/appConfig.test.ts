import { expect, test } from "bun:test";
import config from "../app.config";

test("Play release: versionCode set, AAB carries both 32- and 64-bit ARM", () => {
  expect(config.version).toBe("1.0.0");
  expect(Number.isInteger(config.android?.versionCode) && config.android!.versionCode! >= 1).toBe(true);
  const props = config.plugins!.find((p) => Array.isArray(p) && p[0] === "expo-build-properties") as [string, { android: { buildArchs: string[] } }];
  expect(props[1].android.buildArchs).toEqual(["armeabi-v7a", "arm64-v8a"]);
});
