import { UpdateGroup } from "@repo/validator";
import * as groups from "@/server/features/Groups/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const GET = route({ auth: true }, groups.get);
export const PATCH = route({ auth: true, body: UpdateGroup, rateLimit: WRITE_LIMIT }, groups.update);
export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, groups.remove);
