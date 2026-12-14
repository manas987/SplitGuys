import { z } from "zod";
import { Uuid } from "./common";

export const CreateComment = z.object({
  id: Uuid.optional(),
  content: z.string().trim().min(1).max(1000),
});
