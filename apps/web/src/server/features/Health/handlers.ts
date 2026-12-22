import type { Health } from "@repo/validator/responses";

/** Public and unauthenticated: answers without touching the DB, so it can't be used to load it (hunt #84). */
export async function get(): Promise<Health> {
  return { ok: true };
}
