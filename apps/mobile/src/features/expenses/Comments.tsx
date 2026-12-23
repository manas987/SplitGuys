import { relativeTime } from "@repo/core";
import { useComments, useCreateComment, useDeleteComment } from "@repo/api-client/react";
import { onlineManager } from "@tanstack/react-query";
import Send from "lucide-react-native/icons/send";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { errorMessage } from "@/features/format";
import { Avatar, Text, radius, toast, type, useColors, useConfirm } from "@/ui";

export function Comments({ expenseId, me }: { expenseId: string; me: string }) {
  const c = useColors();
  const q = useComments(expenseId);
  const del = useDeleteComment();
  const [confirm, ask] = useConfirm();
  const items = q.data ?? [];
  const anyMine = items.some((m) => m.kind !== "system" && m.user?.id === me);
  return (
    <View style={{ gap: 12 }}>
      <Text variant="micro" color="textMuted">Comments</Text>
      {!items.length && q.error ? <Text color="danger">{errorMessage(q.error) ?? "Couldn't load comments."}</Text>
        : !items.length && !q.isPending ? <Text color="textMuted">No comments yet.</Text> : null}
      {items.map((m) => {
        const askDelete = (id: string) => ask({ title: "Delete comment?", confirmLabel: "Delete", onConfirm: () => del.mutate(id) });
        const mine = m.user?.id === me;
        if (m.kind === "system") return <Text key={m.id} testID="comment-item" variant="caption" color="textMuted" style={{ textAlign: "center" }}>{m.content}</Text>;
        return (
          <View key={m.id} testID="comment-item" style={{ flexDirection: mine ? "row-reverse" : "row", gap: 8, alignItems: "flex-end" }}>
            {m.user && !mine ? <Avatar id={m.user.id} name={m.user.name} size={28} /> : null}
            <View style={{ maxWidth: "78%", gap: 4, alignItems: mine ? "flex-end" : "flex-start" }}>
              <Pressable accessibilityHint={mine ? "Long press to delete" : undefined}
                accessibilityActions={mine ? [{ name: "delete", label: "Delete comment" }] : undefined}
                onAccessibilityAction={mine ? () => askDelete(m.id) : undefined}
                onLongPress={mine ? () => askDelete(m.id) : undefined}
                style={{ padding: 12, borderRadius: radius.lg, backgroundColor: mine ? c.ink : c.bgSubtle }}>
                {!mine ? <Text variant="caption" color="textMuted" style={{ fontWeight: "600" }}>{m.user?.name}</Text> : null}
                <Text style={{ color: mine ? c.onInk : c.text }}>{m.content}</Text>
              </Pressable>
              <Text variant="caption" color="textMuted">{relativeTime(m.createdAt)}</Text>
            </View>
          </View>
        );
      })}
      {anyMine ? <Text variant="caption" color="textMuted" style={{ textAlign: "center" }}>Long-press your comment to delete it.</Text> : null}
      {del.error ? <Text color="danger">{errorMessage(del.error)}</Text> : null}
      {confirm}
    </View>
  );
}

// Sticky composer pinned above the keyboard (Screen footer).
export function CommentComposer({ expenseId }: { expenseId: string }) {
  const c = useColors();
  const create = useCreateComment();
  const [text, setText] = useState("");
  // Comments are queued offline like expenses (hunt #36). Clear now: text typed while one sends stays (hunt #95).
  const send = () => {
    const content = text.trim();
    if (!content || create.isPending) return;
    setText("");
    if (!onlineManager.isOnline()) toast("Comment saved offline. It posts when you're back online.");
    create.mutate({ expenseId, input: { content } }, { onError: () => { setText((t) => t || content); toast("Couldn't post the comment."); } });
  };
  const can = !!text.trim() && !create.isPending;
  return (
    <View style={{ gap: 6 }}>
      {create.error ? <Text color="danger">{errorMessage(create.error)}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: radius.full, paddingLeft: 16, paddingRight: 4, height: 52 }}>
        <TextInput testID="comment-input" maxLength={1000} accessibilityLabel="Add a comment" placeholder="Add a comment…" placeholderTextColor={c.textFaint}
          value={text} onChangeText={setText} onSubmitEditing={can ? send : undefined} returnKeyType="send" style={[type.body, { flex: 1, color: c.text }]} />
        <Pressable testID="comment-submit" accessibilityRole="button" accessibilityLabel="Send" disabled={!can} onPress={send}
          style={{ width: 44, height: 44, borderRadius: radius.full, backgroundColor: can ? c.ink : c.bgSubtle, alignItems: "center", justifyContent: "center" }}>
          <Send color={can ? c.onInk : c.textFaint} size={18} />
        </Pressable>
      </View>
    </View>
  );
}
