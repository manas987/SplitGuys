import { AddMember } from "@repo/validator";
import * as groups from "@/server/features/Groups/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true, body: AddMember, rateLimit: groups.MEMBER_LIMIT }, groups.addMember);
