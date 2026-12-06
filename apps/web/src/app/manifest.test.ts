import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import manifest from "./manifest";

test("web app manifest: standalone, starts at /dashboard, paper colors, icons exist in public/", () => {
  const m = manifest();
  expect(m).toMatchObject({ name: "SplitGuys", short_name: "SplitGuys", start_url: "/dashboard", display: "standalone", background_color: "#F7F5F0", theme_color: "#F7F5F0" });
  const sizes = m.icons!.map((i) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const i of m.icons!) expect(existsSync(new URL(`../../public${i.src}`, import.meta.url))).toBe(true);
  expect(existsSync(new URL("../../public/apple-touch-icon.png", import.meta.url))).toBe(true);
});
