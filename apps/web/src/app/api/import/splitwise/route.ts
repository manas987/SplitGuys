import { ImportSplitwiseInput } from "@repo/validator";
import * as imports from "@/server/features/Import/handlers";
import { route } from "@/server/http/route";

export const maxDuration = 60; // big exports write a few hundred rows in one transaction
export const POST = route({ auth: true, body: ImportSplitwiseInput, rateLimit: imports.IMPORT_LIMIT }, imports.run);
