import * as groups from "@/server/features/Groups/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true }, groups.restore);
