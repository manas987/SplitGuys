import * as comments from "@/server/features/Comments/handlers";
import { route } from "@/server/http/route";

export const DELETE = route({ auth: true }, comments.remove);
