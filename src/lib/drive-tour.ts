const driveIdPattern = /^[a-zA-Z0-9_-]{1,200}$/;

export function isGoogleDriveTourHost(hostname: string) {
  return (
    hostname === "drive.google.com" ||
    hostname === "drive.usercontent.google.com"
  );
}

export function parseDriveTour(source: string) {
  let url: URL;
  try {
    url = new URL(source);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !isGoogleDriveTourHost(url.hostname)) {
    return null;
  }

  const fileId =
    url.pathname.match(
      /^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/(?:view|preview|edit))?\/?$/,
    )?.[1] ??
    (["/open", "/uc", "/download"].includes(url.pathname)
      ? url.searchParams.get("id")
      : null);
  const resourceKey = url.searchParams.get("resourcekey");
  if (
    !fileId ||
    !driveIdPattern.test(fileId) ||
    (resourceKey && !driveIdPattern.test(resourceKey))
  ) {
    return null;
  }

  return { fileId, resourceKey };
}
