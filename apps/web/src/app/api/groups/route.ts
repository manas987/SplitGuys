import { CreateGroup } from "@repo/validator";
import * as groups from "@/server/features/Groups/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, groups.list);
export const POST = route({ auth: true, body: CreateGroup, rateLimit: groups.CREATE_LIMIT }, groups.create);
