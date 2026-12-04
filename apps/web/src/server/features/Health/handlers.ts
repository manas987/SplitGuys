import type { Health } from "@repo/validator/responses";
import { pool } from "../../db/client";

export async function get(): Promise<Health> {
  await pool().query("SELECT 1");
  return { ok: true };
}
