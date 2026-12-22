import { DeleteAccount, UpdateMe } from "@repo/validator";
import * as me from "@/server/features/Me/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const GET = route({ auth: true }, me.get);
export const PATCH = route({ auth: true, body: UpdateMe, rateLimit: WRITE_LIMIT }, me.update);
export const DELETE = route({ auth: true, body: DeleteAccount, rateLimit: me.DELETE_LIMIT }, me.remove);
