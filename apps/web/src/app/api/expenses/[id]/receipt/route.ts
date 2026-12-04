import * as receipts from "@/server/features/Receipts/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true, rateLimit: receipts.UPLOAD_LIMIT }, receipts.upload);
export const DELETE = route({ auth: true }, receipts.remove);
