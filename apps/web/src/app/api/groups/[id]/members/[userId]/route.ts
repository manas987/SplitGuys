import * as groups from "@/server/features/Groups/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

export const DELETE = route({ auth: true, rateLimit: WRITE_LIMIT }, groups.removeMember);
