import "server-only";

import { parseDriveTour } from "./drive-tour";

export async function streamDriveTour(source: string, request: Request) {
  const drive = parseDriveTour(source);
  if (!drive) return new Response(null, { status: 404 });

  const range = request.headers.get("range");
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
    return new Response(null, { status: 416 });
  }

  const download = new URL("https://drive.usercontent.google.com/download");
  // Request the video bytes, including for large files with a download landing page.
  download.search = new URLSearchParams({
    id: drive.fileId,
    export: "download",
    confirm: "t",
  }).toString();
  if (drive.resourceKey)
    download.searchParams.set("resourcekey", drive.resourceKey);

  const headers = new Headers({ "Accept-Encoding": "identity" });
  if (range) headers.set("Range", range);
  const sources: { url: URL; headers: Headers }[] = [
    { url: download, headers },
  ];

  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  if (apiKey) {
    const api = new URL(
      `https://www.googleapis.com/drive/v3/files/${drive.fileId}?alt=media`,
    );
    const apiHeaders = new Headers(headers);
    apiHeaders.set("X-Goog-Api-Key", apiKey);
    if (drive.resourceKey) {
      apiHeaders.set(
        "X-Goog-Drive-Resource-Keys",
        `${drive.fileId}/${drive.resourceKey}`,
      );
    }
    sources.unshift({ url: api, headers: apiHeaders });
  }

  for (const { url, headers } of sources) {
    try {
      const upstream = await fetch(url, {
        headers,
        cache: "no-store",
        signal: request.signal,
        redirect: "error",
      });
      const contentRange = upstream.headers.get("content-range");
      if (upstream.status === 416 && contentRange) {
        await upstream.body?.cancel();
        return new Response(null, {
          status: 416,
          headers: { "Content-Range": contentRange },
        });
      }

      const contentType = upstream.headers.get("content-type");
      if (
        !upstream.ok ||
        !upstream.body ||
        !contentType?.startsWith("video/")
      ) {
        await upstream.body?.cancel();
        continue;
      }

      const resultHeaders = new Headers({
        "Content-Type": contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      for (const name of ["accept-ranges", "content-length", "content-range"]) {
        const value = upstream.headers.get(name);
        if (value) resultHeaders.set(name, value);
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: resultHeaders,
      });
    } catch {
      if (request.signal.aborted) break;
    }
  }

  return new Response(null, { status: 502 });
}
