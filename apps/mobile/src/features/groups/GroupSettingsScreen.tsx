import { isApiError } from "@repo/api-client";
import { CURRENCIES, userMeta } from "@repo/core";
import { useAddMember, useDeleteGroup, useFriends, useGroup, useMe, useRemoveGroupCover, useRemoveMember, useRestoreGroup, useUpdateGroup, useUploadGroupCover } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CurrencySheet } from "@/features/expenses/PickerSheets";
import { pickReceipt } from "@/features/expenses/receipt";
import { AuthImage } from "@/features/shared/AuthImage";
import { errorMessage } from "@/features/format";
import { GroupBalances } from "./GroupBalances";
import { GROUP_TYPES } from "./NewGroupScreen";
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
  const upCover = useUploadGroupCover();
  const rmCover = useRemoveGroupCover();
  const [confirm, ask] = useConfirm();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState<string | null>(null);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const gone = isApiError(g.error) && (g.error.status === 403 || g.error.status === 404); // removed: not usable (hunt #42)
  if (!g.data || gone) return <Screen><Header title="Group settings" />{g.error ? <ErrorState message={errorMessage(g.error) ?? "Couldn't load this group."} onRetry={() => g.refetch()} /> : <Loading />}</Screen>;
  const group = g.data;
  const memberIds = new Set(group.members.map((m) => m.id));
  const candidates = (friends.data ?? []).filter((f) => !memberIds.has(f.user.id) && f.user.status !== "deleted");
  const err = add.error ?? remove.error ?? del.error ?? restore.error ?? rename.error ?? upCover.error ?? rmCover.error;
  const added = (who: string) => toast(`${who} added to ${group.name}`);
  const addEmail = () =>
    add.mutate({ groupId: id, input: { email: email.trim(), ...(name.trim() ? { name: name.trim() } : {}) } }, {
      onSuccess: () => { added(name.trim() || email.trim()); setEmail(""); setName(""); },
    });
  const saveTitle = () => {
    const t = title?.trim();
    if (t && t !== group.name && !rename.isPending) rename.mutate({ groupId: id, input: { name: t } }, { onSuccess: () => { setTitle((cur) => (cur?.trim() === t ? null : cur)); haptic.success(); toast("Group renamed"); } });
  };

  const cur = CURRENCIES.find((x) => x.code === group.defaultCurrency);
  const chooseCover = async () => {
    const file = await pickReceipt("Cover photo");
    if (file) upCover.mutate({ groupId: id, file }, { onSuccess: () => { haptic.success(); toast("Cover photo updated"); } });
  };
  const patch = (input: { type?: typeof group.type; defaultCurrency?: string }, done: string) =>
    rename.mutate({ groupId: id, input }, { onSuccess: () => { haptic.success(); toast(done); } });

  // Deleted: the server refuses every write but restore, so show only that (hunt #64).
  if (group.deletedAt)
    return (
      <Screen testID="group-settings-screen">
        <Header title="Group settings" />
        <Text color="textMuted">{group.name} was deleted. Restore it to change settings, members or add expenses.</Text>
        <Card>
          {group.members.map((m) => (
            <ListRow key={m.id} testID={`group-settings-member-${m.name}`} title={m.id === me ? `${m.name} (you)` : m.name}
              meta={userMeta(m)} leading={<Avatar id={m.id} name={m.name} size={36} />} />
          ))}
        </Card>
        <Button testID="group-restore" label="Restore group" variant="secondary" loading={restore.isPending}
          onPress={() => restore.mutate(id, { onSuccess: () => toast(`${group.name} restored`) })} />
        {restore.error ? <Text testID="group-settings-error" color="danger">{errorMessage(restore.error)}</Text> : null}
      </Screen>
    );

  return (
    <Screen testID="group-settings-screen">
      <Header title="Group settings" />
      <Input testID="group-settings-name" label="Group name" value={title ?? group.name} onChangeText={setTitle} onSubmitEditing={saveTitle} returnKeyType="done"
        trailing={title !== null && title.trim() && title.trim() !== group.name
          ? <Button testID="group-settings-name-save" label="Save" size="sm" onPress={saveTitle} loading={rename.isPending} /> : null} />
      <Text variant="micro" color="textMuted">Type</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {GROUP_TYPES.map((t) => <Chip key={t} testID={`group-settings-type-${t}`} label={t[0]!.toUpperCase() + t.slice(1)} selected={group.type === t}
          onPress={() => t !== group.type && patch({ type: t }, "Group type updated")} />)}
      </View>
      <Card>
        <ListRow testID="group-settings-currency" title="Default currency" meta={cur ? `${cur.symbol.trim()} ${cur.code}` : group.defaultCurrency}
          trailing={<ChevronRight color={c.textMuted} size={18} />} onPress={() => setCurrencyOpen(true)} />
      </Card>
      <Text variant="micro" color="textMuted">Balances</Text>
      <GroupBalances group={group} me={me ?? ""} />
      <Text variant="micro" color="textMuted">Cover photo</Text>
      {group.coverUrl ? <AuthImage testID="group-cover-preview" url={group.coverUrl} style={{ width: "100%", height: 120, borderRadius: 12 }} /> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button testID="group-cover-pick" label={group.coverUrl ? "Replace photo" : "Add a photo"} variant="secondary" onPress={chooseCover} loading={upCover.isPending} /></View>
        {group.coverUrl ? <View style={{ flex: 1 }}><Button testID="group-cover-remove" label="Remove" variant="ghost" loading={rmCover.isPending}
          onPress={() => ask({ title: "Remove cover photo?", message: "Everyone in the group sees the default cover again.", confirmLabel: "Remove",
            onConfirm: () => rmCover.mutate(id, { onSuccess: () => toast("Cover photo removed") }) })} /></View> : null}
      </View>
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
      <Text variant="micro" color="textMuted">Invite link</Text>
      <Text color="textMuted">Anyone with the link can join after signing in.</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button testID="group-invite-share" label="Share link" onPress={() => invite.share(id, group.name)} loading={invite.pending} /></View>
        <View style={{ flex: 1 }}><Button testID="group-invite-reset" label="Reset link" variant="secondary"
          onPress={() => ask({ title: "Reset invite link?", message: "Old links stop working. You'll share a new one.", confirmLabel: "Reset", onConfirm: () => invite.share(id, group.name, true) })} /></View>
      </View>
      {err ? <Text testID="group-settings-error" color="danger">{errorMessage(err)}</Text> : null}
      <View style={{ height: 16 }} />
      <Text variant="micro" color="textMuted">Leave or delete</Text>
      <Card style={{ padding: 8, gap: 4, borderColor: c.danger }}>
        <Button testID="group-leave" label="Leave group" variant="ghost"
          onPress={() => ask({ title: `Leave ${group.name}?`, message: "Your balance in this group must be zero.", confirmLabel: "Leave",
            onConfirm: () => me && remove.mutate({ groupId: id, userId: me }, { onSuccess: () => { toast(`You left ${group.name}`); router.dismissTo("/groups"); } }) })} />
        <Button testID="group-delete" label="Delete group" variant="danger"
          onPress={() => ask({ title: `Delete ${group.name}?`, message: "Everyone loses access to the group. You can undo this right after.", confirmLabel: "Delete",
            onConfirm: () => del.mutate(id, { onSuccess: () => { toast("Group deleted", { label: "Undo", onPress: () => restore.mutate(id) }); router.dismissTo("/groups"); } }) })} />
      </Card>
      <CurrencySheet visible={currencyOpen} onClose={() => setCurrencyOpen(false)} value={group.defaultCurrency}
        onChange={(code) => code !== group.defaultCurrency && patch({ defaultCurrency: code }, `Default currency is now ${code}`)} />
      {confirm}
    </Screen>
  );
}
