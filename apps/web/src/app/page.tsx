import { LandingView } from "../views/LandingView";

export default async function Page({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  return <LandingView deleted={(await searchParams).deleted === "1"} />;
}
