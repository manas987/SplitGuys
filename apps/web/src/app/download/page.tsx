import { connection } from "next/server";
import { latestRelease } from "../../server/features/Download/downloadService";
import { DownloadView } from "../../views/DownloadView";

export const metadata = { title: "Get the Android app" };

export default async function Page() {
  await connection(); // the build on disk changes without a redeploy: render per request
  return <DownloadView release={await latestRelease()} />;
}
