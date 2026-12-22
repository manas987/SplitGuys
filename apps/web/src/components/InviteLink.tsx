"use client";
// Share a group's join link: the system share sheet where there is one (phones), otherwise copy to the clipboard.
import { useGroupInvite } from "@repo/api-client/react";
import { Link2, RotateCcw, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "../lib/toast";
import { useConfirm } from "./ConfirmDialog";
import { Button } from "./ui/button";

async function shareOrCopy(url: string, groupName: string) {
  const text = `Join “${groupName}” on SplitGuys to split expenses together`;
  if (navigator.share) {
    try { return void (await navigator.share({ title: groupName, text, url })); }
    catch (e) { if ((e as Error).name === "AbortError") return; } // cancelled → done; anything else → copy instead
  }
  try { await navigator.clipboard.writeText(url); toast("Invite link copied"); }
  catch { toast(`Invite link: ${url}`, { duration: 15000 }); }
}

export function ShareInviteButton({ groupId, groupName }: { groupId: string; groupName: string }) {
  const invite = useGroupInvite();
  return (
    <Button variant="secondary" data-testid="group-share-invite" loading={invite.isPending}
      onClick={() => invite.mutate({ groupId }, { onSuccess: (l) => void shareOrCopy(l.url, groupName), onError: () => toast("Couldn't get the invite link") })}>
      <Share2 className="size-4" /> Invite
    </Button>
  );
}

/** Settings: show the link, copy it, or reset it (old links stop working). */
export function InviteLinkCard({ groupId, groupName }: { groupId: string; groupName: string }) {
  const invite = useGroupInvite();
  const { ask, dialog } = useConfirm();
  const [url, setUrl] = useState<string | null>(null);
  const get = (reset = false) => invite.mutate({ groupId, reset }, {
    onSuccess: (l) => { setUrl(l.url); if (reset) toast("New link made. Old links no longer work."); },
    onError: () => toast("Couldn't get the invite link"),
  });
  return (
    <div className="space-y-3 p-4">
      <p className="text-[14px] text-muted">Anyone with the link can join {groupName} after signing in.</p>
      {url && <p data-testid="group-invite-url" className="truncate rounded-md bg-bg-subtle px-3 py-2 font-mono text-[13px]">{url}</p>}
      <div className="flex flex-wrap gap-2">
        {url ? (
          <>
            <Button size="sm" data-testid="group-invite-copy" onClick={() => void shareOrCopy(url, groupName)}><Share2 className="size-4" /> Share link</Button>
            <Button size="sm" variant="ghost" data-testid="group-invite-reset" loading={invite.isPending} onClick={() => ask({ title: "Reset the invite link?", body: "Links already shared stop working. People who joined stay in the group.", confirmLabel: "Reset link", onConfirm: () => get(true) })}><RotateCcw className="size-4" /> Reset link</Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" data-testid="group-invite-show" loading={invite.isPending} onClick={() => get()}><Link2 className="size-4" /> Show invite link</Button>
        )}
      </div>
      {dialog}
    </div>
  );
}
