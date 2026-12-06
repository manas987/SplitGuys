import { Suspense } from "react";
import { ResetPasswordView } from "../../../views/ResetPasswordView";

// no-referrer: the URL carries the reset token.
export const metadata = { title: "Choose a new password", referrer: "no-referrer" as const, robots: { index: false } };
export default function Page() {
  return <Suspense><ResetPasswordView /></Suspense>;
}
