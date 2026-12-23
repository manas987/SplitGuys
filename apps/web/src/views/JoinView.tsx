"use client";
// /join/<code>: what you're joining, then one button. Signed-out visitors were already sent through login (proxy, ?next=).
import { useInvitePreview, useJoinGroup } from "@repo/api-client/react";
import { Users } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { EmptyState } from "../components/EmptyState";
import { CardSkeleton, ErrorState } from "../components/States";
import { Button, buttonStyles } from "../components/ui/button";
import { FormError } from "../components/ui/field";
import { isApiError } from "@repo/api-client";

export function JoinView() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const q = useInvitePreview(code);
  const join = useJoinGroup();
  if (q.isPending) return <div className="mx-auto max-w-md pt-10"><CardSkeleton className="h-64" /></div>;
  // Only a NOT_FOUND means the link is dead; a network or server error can be retried.
  // A failed background refetch over a loaded card keeps the card (hunt raw web-join).
  if (q.error && !q.data && !isApiError(q.error, "NOT_FOUND")) return <div className="mx-auto mt-10 max-w-md"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  // Dead link: also when joining finds it reset/deleted since the card loaded (not a bare "Not found" under Join).
  if (isApiError(q.error, "NOT_FOUND") || isApiError(join.error, "NOT_FOUND") || !q.data)
    return <EmptyState className="mx-auto mt-10 max-w-md" title="This link doesn’t work" body="It may have been reset, or the group was deleted. Ask for a new link." action={<Link href="/dashboard" className={buttonStyles({ variant: "secondary" })}>Go to dashboard</Link>} />;
  const g = q.data;
  return (
    <section data-testid="join-card" className="mx-auto mt-10 max-w-md rounded-xl border border-border bg-surface p-8 text-center shadow-2">
      <span className="mx-auto mb-5 inline-flex size-16 items-center justify-center rounded-full bg-bg-subtle"><Users className="size-7" strokeWidth={1.75} /></span>
      <p className="micro text-muted">{g.isMember ? "You’re already in" : "You’re invited to join"}</p>
      <h1 data-testid="join-group-name" className="mt-2 break-words font-display text-[32px] leading-[38px] tracking-[-0.01em] [overflow-wrap:anywhere]">{g.name}</h1>
      <p className="mt-2 text-muted">{g.memberCount} member{g.memberCount === 1 ? "" : "s"}</p>
      <div className="mt-8 space-y-3">
        {g.isMember ? (
          <Link href={`/groups/${g.groupId}`} data-testid="join-open" className={buttonStyles({ className: "w-full" })}>Open group</Link>
        ) : (
          <Button data-testid="join-submit" className="w-full" loading={join.isPending} onClick={() => join.mutate(code, { onSuccess: (r) => router.replace(`/groups/${r.groupId}`) })}>
            Join group
          </Button>
        )}
        <FormError>{join.error ? (isApiError(join.error) ? join.error.message : "Couldn’t join. Check your connection and try again.") : null}</FormError>
      </div>
    </section>
  );
}
