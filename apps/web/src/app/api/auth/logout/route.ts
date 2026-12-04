import * as auth from "@/server/features/Auth/handlers";
import { route } from "@/server/http/route";

export const POST = route({ auth: true }, auth.logout);
