import { useGroupInvite } from "@repo/api-client/react";
import { Share } from "react-native";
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
      onError: () => toast("Couldn't get the invite link. Are you online?"),
    });
  return { share, pending: invite.isPending };
}
