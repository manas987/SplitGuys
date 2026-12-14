import * as realtime from "@/server/features/Realtime/handlers";
import { route } from "@/server/http/route";

export const GET = route({ auth: true }, realtime.token);
