import { redirect } from "next/navigation";

/** One sign-in page now (email + code); old links land there. */
export default function Page() {
  redirect("/login");
}
