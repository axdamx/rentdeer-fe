"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import Image from "next/image";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { withAdminFeedback } from "@/lib/admin-feedback";
import { apiRequest } from "@/lib/api-client";
import {
  type ListingImage,
  type ListingImageOwner,
  listListingImages,
  uploadListingImages,
} from "@/lib/listing-image-upload";
import { queryKeys } from "@/lib/query-keys";
import {
  LISTING_IMAGE_BATCH_LIMIT,
  listingImageTypes,
  ROOM_IMAGE_LIMIT,
} from "@/lib/room-images";
import { createClient } from "@/lib/supabase/client";

export default function AdminListingImages({
  owner,
  ownerId,
}: {
  owner: ListingImageOwner;
  ownerId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const helpId = useId();
  const queryClient = useQueryClient();
  const queryKey = ["admin", "listing-images", owner, ownerId];
  const imageQuery = useQuery({
    queryKey,
    queryFn: () => listListingImages(createClient(), owner, ownerId),
    retry: false,
  });
  const images = imageQuery.data ?? [];
  const isRoom = owner === "room";
  const remaining = isRoom
    ? Math.max(0, ROOM_IMAGE_LIMIT - images.length)
    : LISTING_IMAGE_BATCH_LIMIT;

  const refreshImages = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ["admin", "properties"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
      queryClient.invalidateQueries({ queryKey: ["rental-options"] }),
    ]);

  const upload = useMutation({
    mutationFn: (files: File[]) =>
      withAdminFeedback(
        async () => {
          if (files.length > remaining) {
            throw new Error(
              `Choose up to ${remaining} ${isRoom ? "more " : ""}${remaining === 1 ? "photo" : "photos"}.`,
            );
          }
          const saved = await uploadListingImages(
            createClient(),
            owner,
            ownerId,
            files,
            images,
          );
          queryClient.setQueryData<ListingImage[]>(queryKey, (current) => {
            const savedIds = new Set(saved.map((image) => image.id));
            return [
              ...(current ?? []).filter((image) => !savedIds.has(image.id)),
              ...saved.sort((a, b) => a.sort_order - b.sort_order),
            ];
          });
          return saved;
        },
        {
          loadingMessage: "Preparing and uploading photos...",
          successMessage: `${files.length} ${files.length === 1 ? "photo" : "photos"} uploaded.`,
        },
      ),
    onSettled: refreshImages,
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      withAdminFeedback(
        async () => {
          await apiRequest(`/api/admin/media/${id}`, { method: "DELETE" });
          queryClient.setQueryData<ListingImage[]>(queryKey, (current) =>
            current?.filter((image) => image.id !== id),
          );
        },
        {
          loadingMessage: "Removing photo...",
          successMessage: "Photo removed.",
        },
      ),
    onSettled: refreshImages,
  });
  const busy = upload.isPending || remove.isPending;

  return (
    <div className="admin-form-full admin-listing-images">
      {isRoom && <strong>Room images</strong>}
      <p id={helpId}>
        {isRoom && imageQuery.data
          ? `${images.length} of ${ROOM_IMAGE_LIMIT} photos. `
          : ""}
        Select{" "}
        {isRoom
          ? "one or more photos"
          : `up to ${LISTING_IMAGE_BATCH_LIMIT} photos at a time`}
        . JPG, PNG, WebP or AVIF. Photos are compressed before upload.
      </p>
      {imageQuery.isPending && <output>Loading photos…</output>}
      {imageQuery.isError && (
        <Button variant="outline" onClick={() => void imageQuery.refetch()}>
          Retry loading photos
        </Button>
      )}
      {images.length > 0 && (
        <ul className="admin-listing-image-grid">
          {images.map((image, index) => (
            <li key={image.id}>
              <Image
                src={
                  createClient()
                    .storage.from(image.bucket)
                    .getPublicUrl(image.object_path).data.publicUrl
                }
                alt={image.alt_text || `Photo ${index + 1}`}
                fill
                sizes="(max-width: 700px) 44vw, 220px"
                unoptimized
              />
              {index === 0 && <span>Cover</span>}
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={`Remove photo ${index + 1}`}
                disabled={busy}
                onClick={() => remove.mutate(image.id)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        hidden
        type="file"
        accept={[...listingImageTypes].join(",")}
        multiple
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) upload.mutate(files);
        }}
      />
      <Button
        type="button"
        variant="outline"
        aria-describedby={helpId}
        disabled={!imageQuery.isSuccess || busy || remaining === 0}
        onClick={() => input.current?.click()}
      >
        <ImagePlus aria-hidden="true" />
        {upload.isPending ? "Uploading photos…" : "Choose photos"}
      </Button>
    </div>
  );
}
