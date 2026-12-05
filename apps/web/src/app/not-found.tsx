import { cookies } from "next/headers";
import { NotFound } from "../components/NotFound";

export default async function NotFoundPage() {
  const signedIn = (await cookies()).has("sw_session");
  return <main className="min-h-dvh bg-bg"><NotFound signedIn={signedIn} /></main>;
}
