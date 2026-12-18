import type { UserStatus } from "@repo/validator/responses";

/** Subtitle under a person's name. Deleted users carry a placeholder email: never show it. */
/** Second line under a person's name. Other people's emails are never shown (U-20). */
export const statusLine = (u: { status: UserStatus }) => (u.status === "invited" ? "Invited" : "");
