import { z } from "zod";
import { Email, Name } from "./common";

// Unknown email → invited placeholder; the service returns 400 if name is missing then.
export const AddFriend = z.object({ email: Email, name: Name.optional() });
