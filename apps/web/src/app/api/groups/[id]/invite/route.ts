import * as groups from "@/server/features/Groups/handlers";
import { route, WRITE_LIMIT } from "@/server/http/route";

/** POST = the group's join link (made on first ask); PATCH = replace it (old links stop working). */
export const POST = route({ auth: true, rateLimit: WRITE_LIMIT }, groups.invite);
export const PATCH = route({ auth: true, rateLimit: WRITE_LIMIT }, groups.resetInvite);
