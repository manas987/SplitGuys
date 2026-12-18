import { userMeta } from "@repo/core";
import { useAddMember, useDeleteGroup, useFriends, useGroup, useMe, useRemoveMember, useRestoreGroup, useUpdateGroup } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { errorMessage } from "@/features/format";
import { useShareInvite } from "./shareInvite";
import { haptic, Avatar, Button, Card, Chip, ErrorState, Header, Input, ListRow, Loading, Screen, Text, toast, useColors, useConfirm } from "@/ui";

export function GroupSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const me = useMe().data?.id;
  const g = useGroup(id);
  const friends = useFriends();
  const add = useAddMember();
  const remove = useRemoveMember();
  const del = useDeleteGroup();
  const restore = useRestoreGroup();
  const rename = useUpdateGroup();
  const invite = useShareInvite();
  const [confirm, ask] = useConfirm();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  if (!g.data) return <Screen><Header title="Group settings" />{g.error ? <ErrorState message={errorMessage(g.error) ?? "Couldn't load this group."} onRetry={() => g.refetch()} /> : <Loading />}</Screen>;
  const group = g.data;
  const memberIds = new Set(group.members.map((m) => m.id));
  const candidates = (friends.data ?? []).filter((f) => !memberIds.has(f.user.id) && f.user.status !== "deleted");
  const err = add.error ?? remove.error ?? del.error ?? restore.error ?? rename.error;
  const added = (who: string) => toast(`${who} added to ${group.name}`);
  const addEmail = () =>
    add.mutate({ groupId: id, input: { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) } }, {
      onSuccess: () => { added(name.trim() || email.trim()); setEmail(""); setName(""); },
    });
  const saveTitle = () => {
    const t = title?.trim();
    if (t && t !== group.name && !rename.isPending) rename.mutate({ groupId: id, input: { name: t } }, { onSuccess: () => { setTitle(null); haptic.success(); toast("Group renamed"); } });
  };

  return (
    <Screen testID="group-settings-screen">
      <Header title="Group settings" />
      <Input testID="group-settings-name" label="Group name" value={title ?? group.name} onChangeText={setTitle} onSubmitEditing={saveTitle} returnKeyType="done"
        trailing={title !== null && title.trim() && title.trim() !== group.name
          ? <Button testID="group-settings-name-save" label="Save" size="sm" onPress={saveTitle} loading={rename.isPending} /> : null} />
      <Text variant="micro" color="textMuted">Members</Text>
      <Card>
        {group.members.map((m) => (
          <ListRow key={m.id} testID={`group-settings-member-${m.name}`} title={m.id === me ? `${m.name} (you)` : m.name}
            meta={userMeta(m)} leading={<Avatar id={m.id} name={m.name} size={36} />}
            trailing={m.id === me || m.status === "deleted" ? null : (
              <Pressable testID={`group-remove-${m.name}`} accessibilityRole="button" accessibilityLabel={`Remove ${m.name}`} hitSlop={10}
                onPress={() => ask({ title: `Remove ${m.name}?`, message: "Only possible when their balance in this group is zero.", confirmLabel: "Remove",
                  onConfirm: () => remove.mutate({ groupId: id, userId: m.id }, { onSuccess: () => toast(`${m.name} removed`) }) })}>
                <X color={c.textMuted} size={20} />
              </Pressable>
            )} />
        ))}
      </Card>
      {candidates.length ? (
        <>
          <Text variant="micro" color="textMuted">Add a friend</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {candidates.map((f) => (
              <Chip key={f.user.id} testID={`group-add-friend-${f.user.name}`} label={`+ ${f.user.name}`}
                onPress={() => add.mutate({ groupId: id, input: { userId: f.user.id } }, { onSuccess: () => added(f.user.name) })} />
            ))}
          </View>
        </>
      ) : null}
      <Text variant="micro" color="textMuted">Add by email</Text>
      <Input testID="group-add-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Input testID="group-add-name" label="Name" hint="If they're new, we'll email them an invite." value={name} onChangeText={setName} />
      <Button testID="group-add-submit" label="Add member" variant="secondary" onPress={addEmail} disabled={!email.trim()} loading={add.isPending} />
      {!group.deletedAt ? (
        <>
          <Text variant="micro" color="textMuted">Invite link</Text>
          <Text color="textMuted">Anyone with the link can join after signing in.</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Button testID="group-invite-share" label="Share link" onPress={() => invite.share(id, group.name)} loading={invite.pending} /></View>
            <View style={{ flex: 1 }}><Button testID="group-invite-reset" label="Reset link" variant="secondary"
              onPress={() => ask({ title: "Reset invite link?", message: "Old links stop working. You'll share a new one.", confirmLabel: "Reset", onConfirm: () => invite.share(id, group.name, true) })} /></View>
          </View>
        </>
      ) : null}
      {err ? <Text testID="group-settings-error" color="danger">{errorMessage(err)}</Text> : null}
      <View style={{ height: 16 }} />
      <Text variant="micro" color="textMuted">Leave or delete</Text>
      <Card style={{ padding: 8, gap: 4, borderColor: c.danger }}>
        <Button testID="group-leave" label="Leave group" variant="ghost"
          onPress={() => ask({ title: `Leave ${group.name}?`, message: "Your balance in this group must be zero.", confirmLabel: "Leave",
            onConfirm: () => me && remove.mutate({ groupId: id, userId: me }, { onSuccess: () => { toast(`You left ${group.name}`); router.dismissTo("/groups"); } }) })} />
        {group.deletedAt ? (
          <Button testID="group-restore" label="Restore group" variant="secondary" onPress={() => restore.mutate(id)} />
        ) : (
          <Button testID="group-delete" label="Delete group" variant="danger"
            onPress={() => ask({ title: `Delete ${group.name}?`, message: "Everyone loses access to the group. You can undo this right after.", confirmLabel: "Delete",
              onConfirm: () => del.mutate(id, { onSuccess: () => { toast("Group deleted", { label: "Undo", onPress: () => restore.mutate(id) }); router.dismissTo("/groups"); } }) })} />
        )}
      </Card>
      {confirm}
    </Screen>
  );
}
