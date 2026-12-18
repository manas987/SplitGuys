import { z } from "zod";
import { Email, Name, Uuid } from "./common";

// By email: unknown → invited placeholder (the service returns 400 if name is missing then).
// By userId: someone I share a group or expense with (their email is never shown to me).
export const AddFriend = z.union([z.object({ userId: Uuid }), z.object({ email: Email, name: Name.optional() })]);
