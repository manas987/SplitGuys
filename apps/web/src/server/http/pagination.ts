import type { Page } from "@repo/validator/responses";
import { badRequest } from "./errors";

// Cursor = base64url("<sortKey>|<id>"). Keyset on (date DESC, id DESC) or (created_at DESC, id DESC).
// For timestamps pass created_at::text as sortKey: a JS Date drops microseconds and would skip rows.
export const encodeCursor = (sortKey: string, id: string) =>
  Buffer.from(`${sortKey}|${id}`).toString("base64url");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// date [time [.frac] [Z | ±hh[[:]mm]]] — every field range-checked so Postgres never sees garbage.
const STAMP =
  /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|[+-](\d{2})(?::?(\d{2}))?)?)?$/;

const validDate = (d: string) =>
  d >= "1900" && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

const validStamp = (m: RegExpExecArray) => {
  const [, date, h = "0", mi = "0", sec = "0", oh = "0", om = "0"] = m;
  return validDate(date!) && +h < 24 && +mi < 60 && +sec < 60 && +oh <= 15 && +om < 60;
};

export function decodeCursor(cursor: string): { sortKey: string; id: string } {
  const raw = /^[A-Za-z0-9_-]+$/.test(cursor)
    ? Buffer.from(cursor, "base64url").toString()
    : "";
  const i = raw.lastIndexOf("|");
  const sortKey = raw.slice(0, i);
  const id = raw.slice(i + 1);
  const m = STAMP.exec(sortKey);
  if (i < 0 || !UUID.test(id) || !m || !validStamp(m))
    throw badRequest("Invalid cursor");
  return { sortKey, id };
}

/** Services query `limit + 1` rows; the extra row only signals that another page exists. */
export function toPage<T extends { id: string }>(
  rows: T[],
  limit: number,
  sortKey: (r: T) => string,
): Page<T> {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > limit && last ? encodeCursor(sortKey(last), last.id) : null,
  };
}
