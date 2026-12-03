import {
  LISTING_IMAGE_MAX_BYTES,
  listingImageTypes,
  ROOM_IMAGE_LIMIT,
  safeListingImageName,
} from "./room-images";
import type { createClient } from "./supabase/client";

type Supabase = ReturnType<typeof createClient>;
export type ListingImageOwner = "property" | "room";

export type ListingImage = {
  id: string;
  bucket: string;
  object_path: string;
  alt_text: string;
  is_cover: boolean;
  sort_order: number;
};

const ownerFields = {
  property: { column: "property_id", folder: "properties" },
  room: { column: "rental_option_id", folder: "rental-options" },
} as const;

const bucket = "listing-media";
const imageFields = "id, bucket, object_path, alt_text, is_cover, sort_order";
const maxImageEdge = 2048;
const encodedExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function listListingImages(
  supabase: Supabase,
  owner: ListingImageOwner,
  ownerId: string,
): Promise<ListingImage[]> {
  const { data, error } = await supabase
    .from("media_assets")
    .select(imageFields)
    .eq(ownerFields[owner].column, ownerId)
    .order("is_cover", { ascending: false })
    .order("sort_order")
    .order("id");
  if (error) throw new Error(error.message);
  return data;
}

async function prepareImage(file: File) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(
      1,
      maxImageEdge / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    let compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.85),
    );
    if (compressed?.type !== "image/webp" && file.type === "image/jpeg") {
      compressed = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.85),
      );
    }
    const extension = compressed && encodedExtensions[compressed.type];
    if (
      extension &&
      compressed?.size &&
      compressed.size <= LISTING_IMAGE_MAX_BYTES &&
      (scale < 1 || compressed.size < file.size)
    ) {
      return new File(
        [compressed],
        `${file.name.replace(/\.[^.]+$/, "")}.${extension}`,
        {
          type: compressed.type,
        },
      );
    }
    return file;
  } catch {
    throw new Error(`Could not open ${file.name}. Choose a readable image.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadListingImages(
  supabase: Supabase,
  owner: ListingImageOwner,
  ownerId: string,
  files: File[],
  existing: ListingImage[],
): Promise<ListingImage[]> {
  for (const file of files) {
    if (!file.size || !listingImageTypes.has(file.type)) {
      throw new Error(`${file.name} must be a JPG, PNG, WebP or AVIF image.`);
    }
  }

  const { column, folder } = ownerFields[owner];
  const storage = supabase.storage.from(bucket);
  const startOrder =
    Math.max(-1, ...existing.map((image) => image.sort_order)) + 1;
  const rows = [];

  try {
    for (const [index, file] of files.entries()) {
      const image = await prepareImage(file);
      if (image.size > LISTING_IMAGE_MAX_BYTES) {
        throw new Error(`${file.name} exceeds 10 MB after compression.`);
      }
      const path = `${folder}/${ownerId}/${crypto.randomUUID()}-${safeListingImageName(image.name)}`;
      const { error } = await storage.upload(path, image, {
        contentType: image.type,
        upsert: false,
      });
      if (error)
        throw new Error(`Could not upload ${file.name}. ${error.message}`);
      const metadata = {
        bucket,
        object_path: path,
        alt_text: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
        is_cover: existing.length === 0 && index === 0,
        sort_order: startOrder + index,
      };
      rows.push({ ...metadata, [column]: ownerId, mime_type: image.type });
    }
  } catch (error) {
    if (rows.length) await storage.remove(rows.map((row) => row.object_path));
    throw error;
  }

  const { data, error } = await supabase
    .from("media_assets")
    .insert(rows)
    .select(imageFields);
  if (error) {
    // A network error can leave the commit outcome unknown. Keep the images
    // intact until the gallery has had a chance to refetch the metadata.
    if (error.code) await storage.remove(rows.map((row) => row.object_path));
    if (owner === "room" && error.code === "23505") {
      throw new Error(
        `The room photos changed during upload. A room can have up to ${ROOM_IMAGE_LIMIT} photos.`,
      );
    }
    throw new Error(`Could not save the photo details. ${error.message}`);
  }
  if (data?.length !== files.length) {
    throw new Error(
      "Could not confirm all photos were saved. Check the gallery before retrying.",
    );
  }
  return data;
}
