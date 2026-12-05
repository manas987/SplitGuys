import { expect, test } from "bun:test";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { ConfirmBody } from "./ConfirmDialog";

type El = ReactElement<{ children?: ReactNode; onClick?: () => void; className?: string; variant?: string; "data-testid"?: string }>;
function buttons(node: ReactNode, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out));
  else if (isValidElement(node)) {
    const el = node as El;
    if (el.props.onClick) out.push(el);
    buttons(el.props.children, out);
  }
  return out;
}

const setup = () => {
  const calls: string[] = [];
  const tree = ConfirmBody({ body: "They lose access.", confirmLabel: "Remove", onConfirm: () => calls.push("confirm"), onClose: () => calls.push("close") });
  return { calls, btns: buttons(tree) };
};

test("destructive button is on the right and solid red (design-system confirmations)", () => {
  const { btns } = setup();
  expect(btns).toHaveLength(2);
  expect(btns[0]!.props.children).toBe("Cancel");
  expect(btns[1]!.props.variant).toBe("danger-solid");
  expect(btns[1]!.props["data-testid"]).toBe("confirm-ok");
});

test("confirm runs the action then closes; cancel only closes", () => {
  const a = setup();
  a.btns[1]!.props.onClick!();
  expect(a.calls).toEqual(["confirm", "close"]);
  const b = setup();
  b.btns[0]!.props.onClick!();
  expect(b.calls).toEqual(["close"]);
});
