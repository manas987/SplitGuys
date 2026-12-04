"use client";
// Chat-like thread (Recline right pane) with a pinned pill composer.
import { useComments, useCreateComment, useDeleteComment } from "@repo/api-client/react";
import { ArrowUp, X } from "lucide-react";
import { useState } from "react";
import { relativeTime } from "../lib/format";
import { cn } from "../lib/cn";
import { Avatar } from "./Avatar";

export function Comments({ expenseId, meId }: { expenseId: string; meId: string }) {
  const { data, isLoading } = useComments(expenseId);
  const create = useCreateComment();
  const remove = useDeleteComment();
  const [text, setText] = useState("");

  const submit = () => {
    const content = text.trim();
    if (!content) return;
    create.mutate({ expenseId, input: { content } }, { onSuccess: () => setText("") });
  };

  return (
    <section>
      <h3 className="micro mb-3 text-muted">Comments</h3>
      {isLoading && <p className="text-[13px] text-faint">Loading…</p>}
      {data?.length === 0 && <p className="text-[13px] text-faint">No comments yet.</p>}
      <ul className="space-y-3">
        {data?.map((c) => {
          if (c.kind === "system")
            return (
              <li key={c.id} data-testid="comment-item" className="text-center text-[12px] text-faint">
                {c.content} · {relativeTime(c.createdAt)}
              </li>
            );
          const mine = c.user?.id === meId;
          return (
            <li key={c.id} data-testid="comment-item" className={cn("group flex items-end gap-2", mine && "flex-row-reverse")}>
              {c.user && <Avatar user={c.user} size={24} />}
              <div className={cn("max-w-[78%] rounded-[18px] px-3.5 py-2", mine ? "rounded-br-sm bg-ink text-on-ink" : "rounded-bl-sm bg-bg-subtle")}>
                <p className={cn("text-[11px] font-semibold", mine ? "opacity-70" : "text-muted")}>
                  {mine ? "You" : c.user?.name} · {relativeTime(c.createdAt)}
                </p>
                <p className="whitespace-pre-wrap break-words text-[14px] leading-5">{c.content}</p>
              </div>
              {mine && (
                <button aria-label="Delete comment" onClick={() => remove.mutate(c.id)} className="invisible rounded-full p-1 text-faint hover:text-danger group-hover:visible">
                  <X className="size-3.5" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <form
        onSubmit={(e) => (e.preventDefault(), submit())}
        className="mt-4 flex items-center gap-2 rounded-full border border-border bg-surface p-1.5 pl-4 shadow-1 focus-within:ring-2 focus-within:ring-accent"
      >
        <input
          data-testid="comment-input"
          value={text}
          maxLength={1000}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a comment…"
          aria-label="Add a comment"
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
        />
        <button
          data-testid="comment-submit"
          type="submit"
          aria-label="Post comment"
          disabled={!text.trim() || create.isPending}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-white transition disabled:opacity-40"
        >
          <ArrowUp className="size-4" />
        </button>
      </form>
    </section>
  );
}
