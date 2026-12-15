import * as groups from "@/server/features/Groups/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, groups.previewInvite);
export const POST = route({ auth: true, rateLimit: groups.JOIN_LIMIT }, groups.join);
