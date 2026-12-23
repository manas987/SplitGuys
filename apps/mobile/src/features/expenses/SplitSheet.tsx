import type { PublicUser } from "@repo/api-client";
import Check from "lucide-react-native/icons/check";
import { Pressable, View } from "react-native";
import { Avatar, Input, Segmented, Sheet, Text, radius, useColors } from "@/ui";
import { amountText } from "@/ui/amountFormat";
import { type ExpenseForm, leftover, previewShares, sanitizeAmountInput, type SplitType, switchSplit } from "@repo/core";

const MODES: { value: SplitType; label: string; a11y: string }[] = [
  { value: "equal", label: "Equal", a11y: "Split equally" }, { value: "exact", label: "Exact", a11y: "Split by exact amounts" },
  { value: "percent", label: "%", a11y: "Split by percentage" }, { value: "shares", label: "Shares", a11y: "Split by shares" },
  { value: "adjustment", label: "Adjust", a11y: "Split equally with adjustments" },
];
export const SPLIT_LABEL: Record<SplitType, string> = {
  equal: "Split equally", exact: "Split by amounts", percent: "Split by %", shares: "Split by shares", adjustment: "Split with adjustments",
};
// Short form for the form's chip row, which shares one line with payer + date.
export const SPLIT_CHIP: Record<SplitType, string> = { equal: "Split equally", exact: "By amounts", percent: "By %", shares: "By shares", adjustment: "Adjusted" };

type Props = { visible: boolean; onClose: () => void; form: ExpenseForm; set: (p: Partial<ExpenseForm>) => void; people: PublicUser[]; me: string };

// One row layout for every mode: avatar · name · (computed amount) · trailing input with the unit as suffix.
export function SplitSheet({ visible, onClose, form, set, people, me }: Props) {
  const c = useColors();
  const left = leftover(form);
  const preview = new Map(previewShares(form)?.map((x) => [x.userId, x.owedMinor]) ?? []);
  const mode = form.splitType;
  const toggle = (id: string) =>
    set({ included: form.included.includes(id) ? form.included.filter((x) => x !== id) : [...form.included, id] });
  const unit = mode === "shares" ? "sh" : mode === "percent" ? "%" : form.currencyCode;
  return (
    <Sheet testID="split-sheet" visible={visible} onClose={onClose} title={SPLIT_LABEL[mode]}
      footer={left ? <Text testID="split-remaining" color={left.done ? "owed" : "danger"} style={{ textAlign: "center" }}>{left.text}</Text> : null}>
      <Segmented testID="split-mode" value={mode} onChange={(t) => set(switchSplit(form, t))} options={MODES} />
      {people.map((p) => {
        const checkable = mode === "equal" || mode === "adjustment";
        const on = form.included.includes(p.id);
        const owed = preview.get(p.id);
        return (
          <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
            {checkable ? (
              <Pressable testID={`split-include-${p.id}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={p.name} onPress={() => toggle(p.id)} hitSlop={10} // 24px box → 44px target
                style={{ width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: on ? c.sel : c.borderStrong, backgroundColor: on ? c.sel : "transparent", alignItems: "center", justifyContent: "center" }}>
                {on ? <Check color={c.onSel} size={16} /> : null}
              </Pressable>
            ) : null}
            <Avatar id={p.id} name={p.name} size={32} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1}>{p.id === me ? "You" : p.name}</Text>
              {mode !== "equal" && mode !== "exact" && owed !== undefined ? <Text variant="caption" color="textMuted">{amountText(owed, form.currencyCode)}</Text> : null}
            </View>
            {mode === "equal" ? (
              <Text color="textMuted">{owed !== undefined && on ? amountText(owed, form.currencyCode) : "—"}</Text>
            ) : mode !== "adjustment" || on ? (
              <View style={{ width: 128 }}>
                <Input testID={`split-value-${p.id}`} label={`${p.name} (${unit})`} hideLabel value={form.values[p.id] ?? ""}
                  placeholder={mode === "adjustment" ? "+0.00" : "0"} style={{ minHeight: 44 }}
                  trailing={<Text variant="caption" color="textMuted">{unit}</Text>}
                  keyboardType={mode === "shares" ? "number-pad" : mode === "adjustment" ? "numeric" : "decimal-pad"}
                  onChangeText={(v) => set({ values: { ...form.values, [p.id]: sanitizeAmountInput(v, form.values[p.id] ?? "", mode === "percent" ? undefined : form.currencyCode) } })} />
              </View>
            ) : null}
          </View>
        );
      })}
    </Sheet>
  );
}
