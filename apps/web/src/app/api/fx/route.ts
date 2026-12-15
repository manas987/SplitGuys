import * as fx from "@/server/features/Fx/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, fx.get);
