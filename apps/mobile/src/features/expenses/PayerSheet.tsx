import type { PublicUser } from "@repo/api-client";
import { View } from "react-native";
import type { ExpenseForm } from "@repo/core";
import { Avatar, ListRow, Sheet, useColors } from "@/ui";

type Props = { visible: boolean; onClose: () => void; form: ExpenseForm; set: (p: Partial<ExpenseForm>) => void; people: PublicUser[]; me: string };

function Radio({ on }: { on: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.text : c.borderStrong, alignItems: "center", justifyContent: "center" }}>
      {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.text }} /> : null}
    </View>
  );
}

// Radio list: one payer per expense. Picking closes the sheet.
export function PayerSheet({ visible, onClose, form, set, people, me }: Props) {
  const name = (p: PublicUser) => (p.id === me ? "You" : p.name);
  return (
    <Sheet testID="payer-sheet" visible={visible} onClose={onClose} title="Who paid?">
      <View>
        {people.map((p) => (
          <ListRow key={p.id} testID={`payer-${p.id}`} title={name(p)} selected={form.payer === p.id}
            leading={<Avatar id={p.id} name={p.name} size={32} />} trailing={<Radio on={form.payer === p.id} />}
            onPress={() => { set({ payer: p.id }); onClose(); }} />
        ))}
      </View>
    </Sheet>
  );
}
