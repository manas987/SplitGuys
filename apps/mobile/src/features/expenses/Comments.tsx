import { useComments, useCreateComment, useDeleteComment } from "@repo/api-client/react";
import { Send } from "lucide-react-native";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { errorMessage } from "@/features/format";
import { Avatar, Text, radius, type, useColors } from "@/ui";

export function Comments({ expenseId, me }: { expenseId: string; me: string }) {
  const c = useColors();
  const q = useComments(expenseId);
  const create = useCreateComment();
  const del = useDeleteComment();
  const [text, setText] = useState("");
  const send = () => create.mutate({ expenseId, input: { content: text.trim() } }, { onSuccess: () => setText("") });
  return (
    <View style={{ gap: 12 }}>
      <Text variant="micro" color="textMuted">Comments</Text>
      {(q.data ?? []).map((m) => {
        const mine = m.user?.id === me;
        if (m.kind === "system") return <Text key={m.id} testID="comment-item" variant="caption" color="textMuted" style={{ textAlign: "center" }}>{m.content}</Text>;
        return (
          <View key={m.id} testID="comment-item" style={{ flexDirection: mine ? "row-reverse" : "row", gap: 8, alignItems: "flex-end" }}>
            {m.user ? <Avatar id={m.user.id} name={m.user.name} size={28} /> : null}
            <Pressable onLongPress={mine ? () => del.mutate(m.id) : undefined} accessibilityHint={mine ? "Long press to delete" : undefined}
              style={{ maxWidth: "75%", padding: 12, borderRadius: radius.lg, backgroundColor: mine ? c.ink : c.bgSubtle }}>
              <Text variant="caption" style={{ color: mine ? c.onInk : c.textMuted }}>{m.user?.name} · {new Date(m.createdAt).toLocaleString()}</Text>
              <Text style={{ color: mine ? c.onInk : c.text }}>{m.content}</Text>
            </Pressable>
          </View>
        );
      })}
      {create.error ? <Text color="danger">{errorMessage(create.error)}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.full, paddingLeft: 16, paddingRight: 4, height: 52 }}>
        <TextInput testID="comment-input" accessibilityLabel="Add a comment" placeholder="Add a comment…" placeholderTextColor={c.textFaint}
          value={text} onChangeText={setText} style={[type.body, { flex: 1, color: c.text }]} />
        <Pressable testID="comment-submit" accessibilityRole="button" accessibilityLabel="Send" disabled={!text.trim() || create.isPending} onPress={send}
          style={{ width: 44, height: 44, borderRadius: radius.full, backgroundColor: c.ink, opacity: text.trim() ? 1 : 0.4, alignItems: "center", justifyContent: "center" }}>
          <Send color={c.onInk} size={18} />
        </Pressable>
      </View>
    </View>
  );
}
