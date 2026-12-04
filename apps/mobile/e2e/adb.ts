// adb + uiautomator helpers for the Android smoke. RN maps `testID` to the Android resource-id.

export type UiNode = { id: string; text: string; x: number; y: number };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) =>
  s.replace(/&(#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) =>
    e.startsWith("#") ? String.fromCharCode(Number(e.slice(1))) : ENTITIES[e]!);

/** Parses `uiautomator dump` XML into nodes with a resource-id and the center of their bounds. */
export function parseUi(xml: string): UiNode[] {
  const nodes: UiNode[] = [];
  for (const [, attrs] of xml.matchAll(/<node\b([^>]*)>/g)) {
    const a: Record<string, string> = {};
    for (const [, k, v] of attrs!.matchAll(/([\w-]+)="([^"]*)"/g)) a[k!] = decode(v!);
    const b = a.bounds?.match(/^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/);
    if (!a["resource-id"] || !b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number) as [number, number, number, number];
    // Native views carry "pkg:id/name"; RN testIDs come through bare.
    const id = a["resource-id"].replace(/^.*:id\//, "");
    nodes.push({ id, text: a.text ?? "", x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2) });
  }
  return nodes;
}

const ADB = process.env.ADB ?? (process.env.ANDROID_HOME ? `${process.env.ANDROID_HOME}/platform-tools/adb` : "adb");

export function adb(...args: string[]): Uint8Array {
  const r = Bun.spawnSync([ADB, ...args]);
  if (r.exitCode !== 0) throw new Error(`adb ${args.join(" ")} failed: ${r.stderr.toString()}`);
  return r.stdout;
}

export function dumpUi(): UiNode[] {
  adb("shell", "uiautomator", "dump", "/sdcard/sw-ui.xml");
  return parseUi(new TextDecoder().decode(adb("exec-out", "cat", "/sdcard/sw-ui.xml")));
}

/** Polls the UI until a node with this testID shows up. */
export async function waitFor(id: string, timeoutMs = 20_000): Promise<UiNode> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const n = dumpUi().find((x) => x.id === id);
    if (n) return n;
    if (Date.now() > end) throw new Error(`testID "${id}" not found within ${timeoutMs}ms`);
    await Bun.sleep(500);
  }
}

/** Returns whichever of the ids appears first. */
export async function waitForAny(ids: string[], timeoutMs: number): Promise<string> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const ui = dumpUi();
    const hit = ids.find((id) => ui.some((x) => x.id === id));
    if (hit) return hit;
    if (Date.now() > end) throw new Error(`none of ${ids.join(", ")} within ${timeoutMs}ms`);
    await Bun.sleep(1000);
  }
}

// ponytail: no scrolling; a testID below the fold fails. Add a swipe-and-retry in waitFor if screens grow.
export async function tap(id: string, timeoutMs?: number) {
  const n = await waitFor(id, timeoutMs);
  adb("shell", "input", "tap", String(n.x), String(n.y));
}

/** `input text` runs through the device shell: spaces become %s, the rest is single-quoted. */
export const shellText = (s: string) => `'${s.replace(/'/g, `'\\''`).replace(/ /g, "%s")}'`;

export async function type(id: string, text: string) {
  await tap(id);
  adb("shell", "input", "text", shellText(text));
  hideKeyboard();
}

export function hideKeyboard() {
  const ime = new TextDecoder().decode(adb("shell", "dumpsys", "input_method"));
  if (/mInputShown=true/.test(ime)) adb("shell", "input", "keyevent", "KEYCODE_BACK");
}

export const back = () => adb("shell", "input", "keyevent", "KEYCODE_BACK");
