export const ROOM_IMAGE_LIMIT = 3;
export const LISTING_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const listingImageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export function safeListingImageName(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-120);
}
