import { useGroupInvite } from "@repo/api-client/react";
import { Share } from "react-native";
import { errorMessage } from "@/features/format";
import { toast } from "@/ui";

/** Opens the Android/iOS share sheet with the group's join link (made on first ask). */
export function useShareInvite() {
  const invite = useGroupInvite();
  const share = (groupId: string, groupName: string, reset = false) =>
    invite.mutate({ groupId, reset }, {
      onSuccess: (l) => {
        if (reset) toast("New link made. Old links no longer work.");
        void Share.share({ title: groupName, message: `Join “${groupName}” on SplitGuys to split expenses together: ${l.url}` });
      },
      // The real reason (group deleted, removed, server): not always "are you online?" (raw m-group-settings).
      onError: (e) => toast(errorMessage(e) ?? "Couldn't get the invite link."),
    });
  return { share, pending: invite.isPending };
}
