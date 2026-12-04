import type { PublicUser } from "@repo/api-client";
import { View } from "react-native";
import { Chip, Input, Sheet, Text } from "@/ui";
import { leftover, type ExpenseForm } from "./splitForm";

type Props = { visible: boolean; onClose: () => void; form: ExpenseForm; set: (p: Partial<ExpenseForm>) => void; people: PublicUser[]; me: string };

export function PayerSheet({ visible, onClose, form, set, people, me }: Props) {
  const multi = form.payer === "multi";
  const left = leftover(form, "payers");
  return (
    <Sheet testID="payer-sheet" visible={visible} onClose={onClose} title="Who paid?"
      footer={left ? <Text testID="payer-remaining" color={left.done ? "owed" : "owe"} style={{ textAlign: "center" }}>{left.text}</Text> : null}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {people.map((p) => (
          <Chip key={p.id} testID={`payer-${p.id}`} label={p.id === me ? "You" : p.name} selected={form.payer === p.id} onPress={() => set({ payer: p.id })} />
        ))}
        <Chip testID="payer-multi-toggle" label="Multiple people" selected={multi} onPress={() => set({ payer: multi ? me : "multi" })} />
      </View>
      {multi
        ? people.map((p) => (
            <Input key={p.id} testID={`payer-amount-${p.id}`} label={p.id === me ? "You" : p.name} keyboardType="decimal-pad" placeholder="0.00"
              value={form.payerAmounts[p.id] ?? ""} onChangeText={(v) => set({ payerAmounts: { ...form.payerAmounts, [p.id]: v } })} />
          ))
        : null}
    </Sheet>
  );
}
