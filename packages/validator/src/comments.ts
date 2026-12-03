import { z } from "zod";

export const CreateComment = z.object({
  content: z.string().trim().min(1).max(1000),
});
