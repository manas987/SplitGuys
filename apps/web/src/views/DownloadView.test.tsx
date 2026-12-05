import { expect, test } from "bun:test";
import { renderToStaticMarkup as html } from "react-dom/server";
import { DownloadView } from "./DownloadView";

const release = { fileName: "splitwise-1.2.3-arm64.apk", version: "1.2.3", size: 34_603_008, sha256: "ab".repeat(32) };

test("shows version, size, checksum and the download button", () => {
  const out = html(<DownloadView release={release} />);
  expect(out).toContain("1.2.3");
  expect(out).toContain("33.0 MB");
  expect(out).toContain("ab".repeat(32));
  expect(out).toContain('href="/api/download/android"');
  expect(out).toContain("Download for Android");
  expect(out).toContain("unknown sources");
});

test("no build → calm empty state, no download link", () => {
  const out = html(<DownloadView release={null} />);
  expect(out).toContain('data-testid="download-empty"');
  expect(out).not.toContain("/api/download/android");
});
