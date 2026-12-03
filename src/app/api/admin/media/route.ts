import { NextResponse } from "next/server";
import { getAdminUser } from "@/lib/auth";
import {
  LISTING_IMAGE_BATCH_LIMIT,
  LISTING_IMAGE_MAX_BYTES,
  listingImageTypes,
  ROOM_IMAGE_LIMIT,
  safeListingImageName,
} from "@/lib/room-images";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const admin = await getAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const ownerType = String(formData.get("ownerType") ?? "");
    const ownerId = String(formData.get("ownerId") ?? "");
    const files = formData
      .getAll("files")
      .filter((item): item is File => item instanceof File);

    if (
      !ownerId ||
      !["property", "rentalOption", "contentSection"].includes(ownerType)
    ) {
      return NextResponse.json(
        { error: "Invalid media owner." },
        { status: 400 },
      );
    }
    if (!files.length || files.length > LISTING_IMAGE_BATCH_LIMIT) {
      return NextResponse.json(
        { error: `Choose between 1 and ${LISTING_IMAGE_BATCH_LIMIT} images.` },
        { status: 400 },
      );
    }
    if (
      files.some(
        (file) =>
          !listingImageTypes.has(file.type) ||
          file.size > LISTING_IMAGE_MAX_BYTES,
      )
    ) {
      return NextResponse.json(
        {
          error:
            "Images must be JPG, PNG, WebP or AVIF and no larger than 10MB.",
        },
        { status: 400 },
      );
    }

    const supabase = await createClient();
    const ownerTable =
      ownerType === "property"
        ? "properties"
        : ownerType === "rentalOption"
          ? "rental_options"
          : "content_sections";
    const { data: owner } = await supabase
      .from(ownerTable)
      .select("id")
      .eq("id", ownerId)
      .maybeSingle();
    if (!owner) {
      return NextResponse.json(
        { error: "Listing not found." },
        { status: 404 },
      );
    }

    const ownerColumn =
      ownerType === "property"
        ? "property_id"
        : ownerType === "rentalOption"
          ? "rental_option_id"
          : "content_section_id";
    const folder =
      ownerType === "property"
        ? "properties"
        : ownerType === "rentalOption"
          ? "rental-options"
          : "content-sections";
    const { count, error: countError } = await supabase
      .from("media_assets")
      .select("id", { count: "exact", head: true })
      .eq(ownerColumn, ownerId);
    if (countError) throw countError;
    if (
      ownerType === "rentalOption" &&
      (count ?? 0) + files.length > ROOM_IMAGE_LIMIT
    ) {
      return NextResponse.json(
        { error: `A room can have up to ${ROOM_IMAGE_LIMIT} images.` },
        { status: 409 },
      );
    }
    const uploaded: Array<{
      id: string;
      url: string;
      alt: string;
      isCover: boolean;
      sortOrder: number;
    }> = [];

    for (const [index, file] of files.entries()) {
      const path = `${folder}/${ownerId}/${crypto.randomUUID()}-${safeListingImageName(file.name)}`;
      const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      const isCover = (count ?? 0) === 0 && index === 0;
      const sortOrder = (count ?? 0) + index;
      const { error: uploadError } = await supabase.storage
        .from("listing-media")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;

      const { data: media, error: mediaError } = await supabase
        .from("media_assets")
        .insert({
          [ownerColumn]: ownerId,
          bucket: "listing-media",
          object_path: path,
          alt_text: alt,
          mime_type: file.type,
          is_cover: isCover,
          sort_order: sortOrder,
          created_by: admin.id,
        })
        .select("id")
        .single();
      if (mediaError) {
        await supabase.storage.from("listing-media").remove([path]);
        throw mediaError;
      }
      const { data: publicUrl } = supabase.storage
        .from("listing-media")
        .getPublicUrl(path);
      uploaded.push({
        id: media.id,
        url: publicUrl.publicUrl,
        alt,
        isCover,
        sortOrder,
      });
    }

    return NextResponse.json({ data: uploaded }, { status: 201 });
  } catch (error) {
    console.error("Unable to upload media", error);
    return NextResponse.json(
      { error: "Unable to upload the selected images." },
      { status: 500 },
    );
  }
}
