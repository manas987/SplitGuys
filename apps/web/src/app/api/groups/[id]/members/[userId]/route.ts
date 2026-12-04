import * as groups from "@/server/features/Groups/handlers";
import { route } from "@/server/http/route";

export const DELETE = route({ auth: true }, groups.removeMember);
