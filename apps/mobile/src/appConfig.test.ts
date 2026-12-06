import { expect, test } from "bun:test";
import config from "../app.config";

test("Play release: versionCode set, AAB carries both 32- and 64-bit ARM", () => {
  expect(config.version).toBe("1.0.0");
  expect(Number.isInteger(config.android?.versionCode) && config.android!.versionCode! >= 1).toBe(true);
  const props = config.plugins!.find((p) => Array.isArray(p) && p[0] === "expo-build-properties") as [string, { android: { buildArchs: string[] } }];
  expect(props[1].android.buildArchs).toEqual(["armeabi-v7a", "arm64-v8a"]);
});

test("SplitGuys identity: name, scheme, slug, package, bundle id", () => {
  expect(config).toMatchObject({ name: "SplitGuys", slug: "splitguys", scheme: "splitguys" });
  expect(config.android?.package).toBe("dev.splitguys.app");
  expect(config.ios?.bundleIdentifier).toBe("dev.splitguys.app");
  expect(JSON.stringify(config.plugins)).not.toMatch(/splitwise/i);
});
