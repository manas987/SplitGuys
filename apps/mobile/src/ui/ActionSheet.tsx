import { useEffect, useState } from "react";
import { Button } from "./Button";
import { Sheet } from "./Sheet";
import { Text } from "./Text";

type Option = { label: string; onPress: () => void };
type A = { title: string; message?: string; options: Option[]; onCancel?: () => void };
let show: ((a: A) => void) | null = null;

/** Themed replacement for Alert.alert with choices, callable outside React; rendered by <ActionSheetHost/>. */
export const actionSheet = (a: A) => (show ? show(a) : a.onCancel?.());

export function ActionSheetHost() {
  const [a, setA] = useState<A | null>(null);
  useEffect(() => { show = setA; return () => { show = null; }; }, []);
  const pick = (fn?: () => void) => { setA(null); fn?.(); };
  return (
    <Sheet testID="action-sheet" visible={!!a} title={a?.title ?? ""} done={false} onClose={() => pick(a?.onCancel)}>
      {a?.message ? <Text color="textMuted" style={{ textAlign: "center" }}>{a.message}</Text> : null}
      {a?.options.map((o, i) => (
        <Button key={o.label} testID={`action-sheet-${i}`} label={o.label} variant={i ? "secondary" : "primary"} onPress={() => pick(o.onPress)} />
      ))}
      <Button testID="action-sheet-cancel" label="Cancel" variant="ghost" onPress={() => pick(a?.onCancel)} />
    </Sheet>
  );
}
