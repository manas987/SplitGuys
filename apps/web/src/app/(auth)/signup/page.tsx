import { Suspense } from "react";
import { SignupView } from "../../../views/SignupView";

export const metadata = { title: "Create account" };
export default function Page() {
  return <Suspense><SignupView /></Suspense>;
}
