import type { UserStatus } from "@repo/validator/responses";

/** Subtitle under a person's name. Deleted users carry a placeholder email: never show it. */
export const emailLine = (u: { email: string; status: UserStatus }) =>
  u.status === "deleted" ? "" : u.status === "invited" ? `${u.email} · invited` : u.email;
