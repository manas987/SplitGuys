"use client";
// Chat-like thread with a pinned pill composer.
import { relativeTime } from "@repo/core";
import { useComments, useCreateComment, useDeleteComment } from "@repo/api-client/react";
import { ArrowUp, X } from "lucide-react";
import { useState } from "react";
import { cn } from "../lib/cn";
import { toast } from "../lib/toast";
import { Avatar } from "./Avatar";
import { useConfirm } from "./ConfirmDialog";

/** `readOnly`: deleted expense or gone group: the thread shows, writing is refused (hunt #64). */
export function Comments({ expenseId, meId, readOnly }: { expenseId: string; meId: string; readOnly?: boolean }) {
  const { data, isLoading, error } = useComments(expenseId);
  const create = useCreateComment();
  const remove = useDeleteComment();
  const [text, setText] = useState("");
  const { ask, dialog } = useConfirm();
  const del = (id: string) =>
    ask({ title: "Delete comment?", body: "This can't be undone.", confirmLabel: "Delete",
      onConfirm: () => remove.mutate(id, { onSuccess: () => toast("Comment deleted"), onError: () => toast("Couldn't delete the comment. Try again.") }) });

  const submit = () => {
    const content = text.trim();
    if (!content || create.isPending) return; // Enter twice posted it twice (hunt #95)
    setText(""); // now, so text typed while it sends isn't erased when it lands
    create.mutate({ expenseId, input: { content } }, {
      onSuccess: (c) => toast(c ? "Comment posted" : "Comment saved offline"),
      onError: () => { setText((t) => t || content); toast("Couldn't post the comment. Try again."); },
    });
  };

  return (
    <section>
      <h3 className="micro mb-3 text-muted">Comments</h3>
      {isLoading && <p className="text-[13px] text-muted">Loading…</p>}
      {!data && error && <p className="text-[13px] text-danger">Couldn&apos;t load comments.</p>}
      {data?.length === 0 && <p className="text-[13px] text-muted">No comments yet.</p>}
      <ul className="space-y-3">
        {data?.map((c) => {
          if (c.kind === "system")
            return (
              <li key={c.id} data-testid="comment-item" className="text-center text-[12px] text-muted">
                {c.content} · {relativeTime(c.createdAt)}
              </li>
            );
          const mine = c.user?.id === meId;
          return (
            <li key={c.id} data-testid="comment-item" className={cn("group flex items-end gap-2", mine && "flex-row-reverse")}>
              {c.user && !mine && <Avatar user={c.user} size={24} />}
              <div className={cn("max-w-[78%] rounded-[18px] px-3.5 py-2", mine ? "rounded-br-sm bg-ink text-on-ink" : "rounded-bl-sm bg-bg-subtle")}>
                <p className={cn("text-[11px] font-semibold", mine ? "opacity-70" : "text-muted")}>
                  {mine ? "You" : c.user?.name} · {relativeTime(c.createdAt)}
                </p>
                <p className="whitespace-pre-wrap break-words text-[14px] leading-5">{c.content}</p>
              </div>
              {mine && !readOnly && (
                <button aria-label="Delete comment" data-testid="comment-delete" onClick={() => del(c.id)} className="rounded-full p-1 text-muted opacity-0 hover:text-danger focus:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {!readOnly && <form
        onSubmit={(e) => (e.preventDefault(), submit())}
        className="sticky bottom-0 -mx-6 mt-4 border-t border-border bg-surface px-6 pb-[max(16px,env(safe-area-inset-bottom))] pt-3"
      >
        <div className="flex items-center gap-2 rounded-full border border-border bg-surface p-1 pl-4 shadow-1 focus-within:ring-2 focus-within:ring-accent">
          <input
            data-testid="comment-input"
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a comment…"
            aria-label="Add a comment"
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
          />
          <button
            data-testid="comment-submit"
            type="submit"
            aria-label="Post comment"
            disabled={!text.trim() || create.isPending}
            className="hit inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-on-ink transition disabled:bg-bg-subtle disabled:text-muted"
          >
            <ArrowUp className="size-4" />
          </button>
        </div>
      </form>}
      {dialog}
    </section>
  );
}
