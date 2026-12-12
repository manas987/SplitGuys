import type { ImportPreviewInput, ImportSplitwiseInput } from "@repo/validator";
import { pool } from "../../db/client";
import { json } from "../../http/json";
import type { AuthCtx as C } from "../../http/route";
import * as svc from "./importService";

export const PREVIEW_LIMIT = { name: "import-preview", limit: 60, windowMs: 3_600_000, per: "user" as const };
export const IMPORT_LIMIT = { name: "import", limit: 20, windowMs: 3_600_000, per: "user" as const };

export const preview = ({ user, body }: C<typeof ImportPreviewInput>) => svc.previewSplitwise(pool(), user.id, body.csv);
export const run = async ({ user, body }: C<typeof ImportSplitwiseInput>) =>
  json(await svc.importSplitwise(pool(), user.id, body), { status: 201 });
