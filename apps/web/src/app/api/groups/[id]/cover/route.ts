import * as cover from "@/server/features/Groups/coverHandlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, cover.get);
export const POST = route({ auth: true, rateLimit: cover.COVER_LIMIT }, cover.upload);
export const DELETE = route({ auth: true }, cover.remove);
