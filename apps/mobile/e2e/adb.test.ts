import { expect, test } from "bun:test";
import { parseUi, shellText } from "./adb";

const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" resource-id="" class="android.widget.FrameLayout" bounds="[0,0][1080,2400]">
<node index="0" text="alice@example.com" resource-id="login-email" class="android.widget.EditText" bounds="[48,600][1032,744]" />
<node index="1" text="" resource-id="dev.splitguys.app:id/action_bar_root" class="android.widget.FrameLayout" bounds="[0,0][1080,100]"></node>
<node index="2" text="Smoke &amp; taxi" resource-id="expense-row-Smoke taxi" class="android.view.ViewGroup" bounds="[0,1000][1080,1101]" />
</node></hierarchy>`;

test("parseUi keeps nodes with a resource-id and computes centers", () => {
  const nodes = parseUi(XML);
  expect(nodes.map((n) => n.id)).toEqual(["login-email", "action_bar_root", "expense-row-Smoke taxi"]);
  expect(nodes[0]).toEqual({ id: "login-email", text: "alice@example.com", x: 540, y: 672 });
  expect(nodes[2]!.text).toBe("Smoke & taxi");
  expect(nodes[2]!.y).toBe(1051);
});

test("parseUi on empty/garbage input returns []", () => {
  expect(parseUi("")).toEqual([]);
  expect(parseUi("ERROR: could not get idle state.")).toEqual([]);
});

test("shellText escapes spaces and quotes for the device shell", () => {
  expect(shellText("Smoke taxi")).toBe("'Smoke%staxi'");
  expect(shellText("Password123!")).toBe("'Password123!'");
  expect(shellText("it's")).toBe(`'it'\\''s'`);
});
