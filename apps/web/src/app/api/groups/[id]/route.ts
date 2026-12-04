import { UpdateGroup } from "@repo/validator";
import * as groups from "@/server/features/Groups/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, groups.get);
export const PATCH = route({ auth: true, body: UpdateGroup }, groups.update);
export const DELETE = route({ auth: true }, groups.remove);
