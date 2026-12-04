import { UpdateMe } from "@repo/validator";
import * as me from "@/server/features/Me/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, me.get);
export const PATCH = route({ auth: true, body: UpdateMe }, me.update);
