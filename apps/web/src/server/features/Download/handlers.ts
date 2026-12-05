import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import { notFound } from "../../http/errors";
import { latestApk, releasesDir } from "./downloadService";

/** Streams the newest APK. Size comes from the opened fd, so a swap mid-request can't desync Content-Length. */
export async function android(): Promise<Response> {
  const apk = await latestApk(releasesDir());
  const fh = apk && (await open(apk.path).catch(() => null));
  if (!apk || !fh) throw notFound();
  const { size } = await fh.stat();
  return new Response(Readable.toWeb(fh.createReadStream()) as unknown as ReadableStream, {
    headers: {
      "content-type": "application/vnd.android.package-archive",
      "content-disposition": `attachment; filename="${apk.fileName}"`,
      "content-length": String(size),
      "x-content-type-options": "nosniff",
      "cache-control": "public, max-age=300",
    },
  });
}
