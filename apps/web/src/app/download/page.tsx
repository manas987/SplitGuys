import { DownloadView } from "../../views/DownloadView";

export const metadata = { title: "Get the app" };

// NEXT_PUBLIC_* is inlined at build time; unset → "coming soon to Google Play".
export default function Page() {
  return <DownloadView playUrl={process.env.NEXT_PUBLIC_PLAY_STORE_URL || undefined} />;
}
