import { MAX_PEOPLE } from "@repo/core";
import { z } from "zod";
import { Email, Name, Uuid } from "./common";

/** A Splitwise "Export as spreadsheet" file, as text. Generous cap: years of a busy group are ~1 MB. */
export const MAX_CSV_CHARS = 2_000_000;
const Csv = z.string().min(1).max(MAX_CSV_CHARS);

export const ImportPreviewInput = z.object({ csv: Csv });

/** Who each person column in the file is: me, an existing friend, or someone new (invited by email). */
export const ImportPerson = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("me") }),
  z.object({ kind: z.literal("user"), userId: Uuid }),
  z.object({ kind: z.literal("email"), email: Email, name: Name }),
]);

export const ImportSplitwiseInput = z.object({
  csv: Csv,
  groupName: Name,
  people: z.array(ImportPerson).min(2).max(MAX_PEOPLE),
});
