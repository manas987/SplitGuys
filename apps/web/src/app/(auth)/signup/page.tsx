import { redirect } from "next/navigation";

/** One sign-in page now (email + code); old links land there, keeping ?next= (hunt #54). */
export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const next = (await searchParams).next;
  redirect(typeof next === "string" ? `/login?next=${encodeURIComponent(next)}` : "/login");
}
