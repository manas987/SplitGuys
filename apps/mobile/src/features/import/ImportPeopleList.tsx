// Import step "who is everyone?": one row per person column in the Splitwise file; tap to pick me / a friend / someone new.
import type { ImportPick } from "@repo/core";
import { useFriends } from "@repo/api-client/react";
import type { ImportPreview } from "@repo/validator/responses";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { useState } from "react";
import { View } from "react-native";
import { Avatar, Card, Input, ListRow, Sheet, useColors } from "@/ui";

export function ImportPeopleList({ preview, picks, onChange }: { preview: ImportPreview; picks: ImportPick[]; onChange: (p: ImportPick[]) => void }) {
  const c = useColors();
  const friends = useFriends().data ?? [];
  const [open, setOpen] = useState<number | null>(null);
  const set = (i: number, patch: Partial<ImportPick>) => onChange(picks.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const label = (p: ImportPick, name: string) =>
    p.choice === "me" ? "This is me" : p.choice === "new" ? "Someone new (invite by email)"
    : friends.find((f) => `user:${f.user.id}` === p.choice)?.user.name ?? name; // suggested friend, before friends load
  const options = [
    { choice: "me", title: "This is me" },
    ...friends.map((f) => ({ choice: `user:${f.user.id}`, title: f.user.name })),
    { choice: "new", title: "Someone new (invite by email)" },
  ];
  return (
    <>
      <Card>
        {preview.people.map((person, i) => {
          const p = picks[i]!;
          return (
            <View key={i}>
              <ListRow testID={`import-person-${i}`} title={person.name} meta={label(p, person.name)} onPress={() => setOpen(i)}
                leading={<Avatar id={person.name} name={person.name} size={36} />} trailing={<ChevronDown color={c.textMuted} size={18} />} />
              {p.choice === "new" ? (
                <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
                  <Input testID={`import-email-${i}`} label={`${person.name}'s email`} placeholder="Their email" value={p.email}
                    onChangeText={(email) => set(i, { email })} keyboardType="email-address" autoCapitalize="none" />
                  <Input testID={`import-name-${i}`} label="Name" value={p.name} onChangeText={(name) => set(i, { name })} />
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
      <Sheet testID="import-person-sheet" title={open === null ? "" : `Who is ${preview.people[open]!.name}?`} done={false}
        visible={open !== null} onClose={() => setOpen(null)}>
        {options.map((o) => (
          <ListRow key={o.choice} testID={`import-choice-${o.choice}`} title={o.title} selected={open !== null && picks[open]!.choice === o.choice}
            onPress={() => { if (open !== null) set(open, { choice: o.choice }); setOpen(null); }} />
        ))}
      </Sheet>
    </>
  );
}
