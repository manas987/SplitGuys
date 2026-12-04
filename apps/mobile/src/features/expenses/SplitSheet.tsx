import type { PublicUser } from "@repo/api-client";
import { parseMoney, splitEqual } from "@repo/core";
import { View } from "react-native";
import { Chip, Input, Segmented, Sheet, Text } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { leftover, type ExpenseForm, type SplitType } from "./splitForm";

const MODES: { value: SplitType; label: string }[] = [
  { value: "equal", label: "=" }, { value: "exact", label: "1.23" }, { value: "percent", label: "%" },
  { value: "shares", label: "shares" }, { value: "adjustment", label: "+/−" },
];
export const SPLIT_LABEL: Record<SplitType, string> = {
  equal: "Split equally", exact: "Split by amounts", percent: "Split by %", shares: "Split by shares", adjustment: "Split with adjustments",
};

type Props = { visible: boolean; onClose: () => void; form: ExpenseForm; set: (p: Partial<ExpenseForm>) => void; people: PublicUser[] };

function equalPreview(f: ExpenseForm): Map<string, bigint> {
  try {
    return f.included.length ? splitEqual(parseMoney(f.amount.trim(), f.currencyCode), f.included) : new Map();
  } catch {
    return new Map();
  }
}

export function SplitSheet({ visible, onClose, form, set, people }: Props) {
  const left = leftover(form, "split");
  const preview = equalPreview(form);
  const toggle = (id: string) =>
    set({ included: form.included.includes(id) ? form.included.filter((x) => x !== id) : [...form.included, id] });
  const hint = { exact: "0.00", percent: "0", shares: "0", adjustment: "+0.00", equal: "" }[form.splitType];
  return (
    <Sheet testID="split-sheet" visible={visible} onClose={onClose} title={SPLIT_LABEL[form.splitType]}
      footer={left ? <Text testID="split-remaining" color={left.done ? "owed" : "owe"} style={{ textAlign: "center" }}>{left.text}</Text> : null}>
      <Segmented testID="split-mode" value={form.splitType} onChange={(splitType) => set({ splitType, values: {} })} options={MODES} />
      {people.map((p) => (
        <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {form.splitType === "equal" || form.splitType === "adjustment" ? (
            <Chip testID={`split-include-${p.id}`} label={p.name} selected={form.included.includes(p.id)} onPress={() => toggle(p.id)} />
          ) : (
            <Text style={{ flex: 1 }}>{p.name}</Text>
          )}
          {form.splitType === "equal" ? (
            <Text style={{ flex: 1, textAlign: "right" }} color="textMuted">
              {preview.has(p.id) ? amountText(preview.get(p.id)!, form.currencyCode) : "—"}
            </Text>
          ) : form.splitType !== "adjustment" || form.included.includes(p.id) ? (
            <View style={{ width: 130, marginLeft: "auto" }}>
              <Input testID={`split-value-${p.id}`} label={form.splitType === "shares" ? "shares" : form.splitType === "percent" ? "%" : form.currencyCode}
                value={form.values[p.id] ?? ""} placeholder={hint}
                keyboardType={form.splitType === "shares" ? "number-pad" : form.splitType === "adjustment" ? "numbers-and-punctuation" : "decimal-pad"}
                onChangeText={(v) => set({ values: { ...form.values, [p.id]: v } })} />
            </View>
          ) : null}
        </View>
      ))}
    </Sheet>
  );
}
