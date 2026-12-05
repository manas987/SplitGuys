import type { PublicUser } from "@repo/api-client";
import { View } from "react-native";
import { Avatar, Input, ListRow, Sheet, Text, useColors } from "@/ui";
import { leftover, type ExpenseForm } from "./splitForm";

type Props = { visible: boolean; onClose: () => void; form: ExpenseForm; set: (p: Partial<ExpenseForm>) => void; people: PublicUser[]; me: string };

function Radio({ on }: { on: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.ink : c.borderStrong, alignItems: "center", justifyContent: "center" }}>
      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.ink }} /> : null}
    </View>
  );
}

// Radio list (single payer) or split-style rows with trailing amount inputs (multiple payers).
export function PayerSheet({ visible, onClose, form, set, people, me }: Props) {
  const multi = form.payer === "multi";
  const left = leftover(form, "payers");
  const name = (p: PublicUser) => (p.id === me ? "You" : p.name);
  return (
    <Sheet testID="payer-sheet" visible={visible} onClose={onClose} title="Who paid?"
      footer={left ? <Text testID="payer-remaining" color={left.done ? "owed" : "danger"} style={{ textAlign: "center" }}>{left.text}</Text> : null}>
      <View>
        {people.map((p) => (
          <ListRow key={p.id} testID={`payer-${p.id}`} title={name(p)} selected={form.payer === p.id}
            leading={<Avatar id={p.id} name={p.name} size={32} />} trailing={<Radio on={form.payer === p.id} />}
            onPress={() => { set({ payer: p.id }); onClose(); }} />
        ))}
        <ListRow testID="payer-multi-toggle" title="Multiple people" selected={multi} trailing={<Radio on={multi} />}
          onPress={() => set({ payer: multi ? me : "multi" })} />
      </View>
      {multi
        ? people.map((p) => (
            <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Avatar id={p.id} name={p.name} size={32} />
              <Text style={{ flex: 1 }} numberOfLines={1}>{name(p)}</Text>
              <View style={{ width: 128 }}>
                <Input testID={`payer-amount-${p.id}`} label={`${name(p)} paid`} hideLabel keyboardType="decimal-pad" placeholder="0.00" style={{ minHeight: 44 }}
                  trailing={<Text variant="caption" color="textMuted">{form.currencyCode}</Text>}
                  value={form.payerAmounts[p.id] ?? ""} onChangeText={(v) => set({ payerAmounts: { ...form.payerAmounts, [p.id]: v } })} />
              </View>
            </View>
          ))
        : null}
    </Sheet>
  );
}
