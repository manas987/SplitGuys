import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { DownloadView } from "./DownloadView";

const PLAY = "https://play.google.com/store/apps/details?id=dev.splitguys.app";

test("Play URL set → Google Play button links to the store; no APK anywhere", () => {
  const out = html(<DownloadView playUrl={PLAY} />);
  expect(out.replace(/<[^>]+>/g, "")).toContain("SplitGuys on your phone");
  expect(out).toContain(`href="${PLAY.replace(/&/g, "&amp;")}"`);
  expect(out).toContain("Get it on Google Play");
  expect(out).not.toMatch(/apk|sha-256|api\/download/i);
});

test("no Play URL → 'coming soon', no store link", () => {
  const out = html(<DownloadView />);
  expect(out).toContain("Android — coming soon to Google Play");
  expect(out).not.toContain("play.google.com");
  expect(out).not.toContain("Get it on Google Play");
});

test("iPhone copy points to Add to Home Screen; privacy linked", () => {
  const out = html(<DownloadView />);
  expect(out).toContain("Coming to the App Store later");
  expect(out).toContain("Add to Home Screen");
  expect(out).toContain('href="/privacy"');
});
