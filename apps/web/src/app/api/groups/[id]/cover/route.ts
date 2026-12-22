import * as cover from "@/server/features/Groups/coverHandlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const GET = route({ auth: true }, cover.get);
export const POST = route({ auth: true, rateLimit: cover.COVER_LIMIT }, cover.upload);
export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, cover.remove);
