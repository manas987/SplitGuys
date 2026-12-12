import { ImportPreviewInput } from "@repo/validator";
import * as imports from "@/server/features/Import/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true, body: ImportPreviewInput, rateLimit: imports.PREVIEW_LIMIT }, imports.preview);
