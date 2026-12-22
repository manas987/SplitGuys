import type { Group } from "@repo/api-client";
import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import Heart from "lucide-react-native/icons/heart";
import House from "lucide-react-native/icons/house";
import Plane from "lucide-react-native/icons/plane";
import Settings from "lucide-react-native/icons/settings";
import Share2 from "lucide-react-native/icons/share-2";
import { useShareInvite } from "./shareInvite";
import Shapes from "lucide-react-native/icons/shapes";
import { View } from "react-native";
import { AuthImage } from "@/features/shared/AuthImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Halftone, IconButton, useColors, usePastels } from "@/ui";

const TYPE = { home: [House, 0], trip: [Plane, 2], couple: [Heart, 3], other: [Shapes, 4] } as const;

// A type this build doesn't know (newer server) falls back to "other" instead of crashing.
const typeOf = (type: Group["type"] | undefined) => TYPE[type ?? "other"] ?? TYPE.other;
const EMBER = "#3A1C10"; // dark mode: one warm cover for every group type (picked over the per-type tints)
export const useCoverColor = (type: Group["type"] | undefined) => {
  const tint = usePastels()[typeOf(type)[1]]!;
  return useColors().bg === "#FFFFFF" ? tint : EMBER;
};

// Cover band: the group's photo when set, else color + icon by group type with halftone hills along the bottom.
export function GroupCover({ type, coverUrl }: { type: Group["type"]; coverUrl?: string | null }) {
  const c = useColors();
  const color = useCoverColor(type);
  const Icon = typeOf(type)[0];
  if (coverUrl) return <View style={{ height: 150, backgroundColor: color }}><AuthImage testID="group-cover" url={coverUrl} style={{ width: "100%", height: 150 }} /></View>;
  return (
    <View style={{ height: 150, backgroundColor: color, justifyContent: "flex-end" }}>
      <View style={{ position: "absolute", top: 8, alignSelf: "center", opacity: 0.55 }}><Icon color={c.text} size={28} /></View>
      <Halftone height={96} opacity={0.18} />
    </View>
  );
}

// Back + settings float over the list, pinned under the status bar.
export function CoverButtons({ id, name }: { id: string; name?: string }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const invite = useShareInvite();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 8, left: 20, right: 20, flexDirection: "row", justifyContent: "space-between" }}>
      <IconButton testID="header-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/groups"))}><ArrowLeft color={c.text} size={20} /></IconButton>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {name ? <IconButton testID="group-share-invite" label="Share invite link" onPress={() => invite.share(id, name)}><Share2 color={c.text} size={20} /></IconButton> : null}
        <IconButton testID="group-settings" label="Group settings" onPress={() => router.push(`/groups/${id}/settings`)}><Settings color={c.text} size={20} /></IconButton>
      </View>
    </View>
  );
}
