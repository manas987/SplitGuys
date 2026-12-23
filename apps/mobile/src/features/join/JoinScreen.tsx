// Opened by a https://…/join/<code> link (Android App Link): what you're joining, then one button.
import { useInvitePreview, useJoinGroup } from "@repo/api-client/react";
import { isApiError, NetworkError } from "@repo/api-client";
import { router, useLocalSearchParams } from "expo-router";
import Users from "lucide-react-native/icons/users";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { tokenStore } from "@/state/tokenStore";
import { rememberJoin, takeJoin } from "@/state/pendingJoin";
import { Button, Card, Empty, Header, Loading, Screen, Text, haptic, radius, toast, useColors } from "@/ui";

export function JoinScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const c = useColors();
  const q = useInvitePreview(code);
  const join = useJoinGroup();
  useEffect(() => void takeJoin(), []); // this link is handled; don't reopen it after the next sign-in
  // The session expired here (401 → signed out → this screen goes): keep the link for after the next sign-in (hunt #55).
  // Read the token at unmount: sign-out removes this screen before it could re-render with the new status.
  const joined = useRef(false);
  useEffect(() => () => void tokenStore.get().then((t) => { if (!t && !joined.current) rememberJoin(`/join/${code}`); }), [code]);
  const g = q.data;
  return (
    <Screen testID="join-screen">
      <Header title="" />
      {q.isPending ? <Loading /> : !g && q.error instanceof NetworkError ? (
        <Empty testID="join-offline" title="You're offline" text="Try again when you're connected."
          action={{ label: "Try again", testID: "join-retry", onPress: () => q.refetch() }} />
      ) : !g && !isApiError(q.error, "NOT_FOUND") ? (
        <Empty testID="join-error" title="Couldn't open this invite" text={errorMessage(q.error) ?? "Something went wrong."}
          action={{ label: "Try again", testID: "join-retry", onPress: () => q.refetch() }} />
      ) : !g ? (
        <Empty testID="join-invalid" title="This link doesn't work" text="It may have been reset, or the group was deleted. Ask for a new link."
          action={{ label: "Go home", testID: "join-home", onPress: () => router.replace("/") }} />
      ) : (
        <Card style={{ padding: 24, gap: 8, alignItems: "center" }}>
          <View style={{ width: 64, height: 64, borderRadius: radius.full, backgroundColor: c.bgSubtle, alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
            <Users color={c.text} size={28} />
          </View>
          <Text variant="micro" color="textMuted">{g.isMember ? "You're already in" : "You're invited to join"}</Text>
          <Text variant="title1" testID="join-group-name" style={{ textAlign: "center" }}>{g.name}</Text>
          <Text color="textMuted">{g.memberCount} member{g.memberCount === 1 ? "" : "s"}</Text>
          <View style={{ alignSelf: "stretch", marginTop: 16 }}>
            {g.isMember ? (
              <Button testID="join-open" label="Open group" onPress={() => router.replace(`/groups/${g.groupId}`)} />
            ) : (
              <Button testID="join-submit" label="Join group" loading={join.isPending}
                onPress={() => join.mutate(code, { onSuccess: (r) => { joined.current = true; haptic.success(); toast(`You joined ${g.name}`); router.replace(`/groups/${r.groupId}`); } })} />
            )}
          </View>
          {join.error ? <Text color="danger">{errorMessage(join.error)}</Text> : null}
        </Card>
      )}
    </Screen>
  );
}
