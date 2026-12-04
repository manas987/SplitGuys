import * as health from "@/server/features/Health/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: false }, health.get);
