# web-download: Web page /download (apps/web/src/app/download/page.tsx and everything it renders)

### [low] Headline's emphasised words use synthetic italic instead of the accent face
- Where: apps/web/src/views/DownloadView.tsx:13
- Trigger: open /download. `<em className="italic">` inside a `font-display` h1 keeps Inter Tight, which is loaded only as weight 500 upright (apps/web/src/app/layout.tsx:11), so the browser fakes an oblique.
- Impact: "on your phone" renders as a slanted sans, unlike the landing and login headlines (`font-accent`, Lora italic) and unlike docs/product/design-system.md:99, which requires `font-accent` for the emphasised headline word.
- Confidence: high
- Fix idea: `<em className="font-accent">`.

## Checked, no further findings
- page.tsx: `NEXT_PUBLIC_PLAY_STORE_URL` handling (unset/empty shows "coming soon"; a malformed value fails `env()` during `vercel-build` migrate, so it does not reach production there).
- DownloadView states (Play URL set / unset), links (/, /login incl. signed-in redirect via proxy.ts, /privacy), no APK or /api/download references, package id in the test matches `dev.splitguys.app`.
- Public pages stay light (globals.css dark scoping), CSP, section aria labels, button tap area.
- iPhone Add to Home Screen copy against manifest.ts and layout.tsx metadata; DownloadView tests, e2e/download.e2e.ts, docs/web/routes.md.
