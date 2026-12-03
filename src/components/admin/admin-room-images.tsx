"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { withAdminFeedback } from "@/lib/admin-feedback";
import { apiRequest } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import {
  LISTING_IMAGE_MAX_BYTES,
  listingImageTypes,
  ROOM_IMAGE_LIMIT,
  safeListingImageName,
} from "@/lib/room-images";
import { createClient } from "@/lib/supabase/client";

export default function AdminRoomImages({ roomId }: { roomId: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["admin", "room-images", roomId];
  const imageQuery = useQuery({
    queryKey,
    queryFn: async () => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("media_assets")
        .select("id, bucket, object_path, alt_text")
        .eq("rental_option_id", roomId)
        .order("is_cover", { ascending: false })
        .order("sort_order")
        .order("id");
      if (error) throw error;
      return data.map((image) => ({
        id: image.id,
        alt: image.alt_text,
        url: supabase.storage.from(image.bucket).getPublicUrl(image.object_path)
          .data.publicUrl,
      }));
    },
    retry: false,
  });
  const images = imageQuery.data ?? [];
  const remaining = Math.max(0, ROOM_IMAGE_LIMIT - images.length);

  const refreshImages = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      queryClient.invalidateQueries({ queryKey: ["rental-options"] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.properties.all }),
    ]);

  const upload = useMutation({
    mutationFn: (files: File[]) =>
      withAdminFeedback(
        async () => {
          if (files.length > remaining) {
            throw new Error(
              `Choose up to ${remaining} more room ${remaining === 1 ? "image" : "images"}.`,
            );
          }
          if (
            files.some(
              (file) =>
                !listingImageTypes.has(file.type) ||
                file.size > LISTING_IMAGE_MAX_BYTES ||
                !file.size,
            )
          ) {
            throw new Error(
              "Use JPG, PNG, WebP or AVIF images up to 10 MB each.",
            );
          }

          // Upload straight to Storage so file bytes do not go through the app server.
          const supabase = createClient();
          const bucket = "listing-media";
          const storage = supabase.storage.from(bucket);
          const uploaded: {
            bucket: string;
            rental_option_id: string;
            object_path: string;
            alt_text: string;
            mime_type: string;
          }[] = [];
          let canRemoveUploadedFiles = true;
          try {
            for (const file of files) {
              const path = `rental-options/${roomId}/${crypto.randomUUID()}-${safeListingImageName(file.name)}`;
              const { error } = await storage.upload(path, file, {
                contentType: file.type,
                upsert: false,
              });
              if (error) throw new Error(error.message);
              uploaded.push({
                bucket,
                rental_option_id: roomId,
                object_path: path,
                alt_text: file.name
                  .replace(/\.[^.]+$/, "")
                  .replace(/[-_]+/g, " "),
                mime_type: file.type,
              });
            }

            // Keep files if a network failure leaves the metadata commit outcome unknown.
            canRemoveUploadedFiles = false;
            const { error } = await supabase
              .from("media_assets")
              .insert(uploaded);
            if (error) {
              canRemoveUploadedFiles = Boolean(error.code);
              if (error.code === "23514" || error.code === "23505") {
                throw new Error(
                  "A room can have up to 3 images. Refresh the photo list before adding more.",
                );
              }
              throw new Error(error.message);
            }
          } catch (error) {
            if (canRemoveUploadedFiles && uploaded.length) {
              await storage.remove(uploaded.map((image) => image.object_path));
            }
            throw error;
          }
        },
        {
          loadingMessage: "Uploading room images...",
          successMessage: "Room images saved.",
        },
      ),
    onSettled: refreshImages,
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      withAdminFeedback(
        () => apiRequest(`/api/admin/media/${id}`, { method: "DELETE" }),
        {
          loadingMessage: "Removing room image...",
          successMessage: "Room image removed.",
        },
      ),
    onSettled: refreshImages,
  });
  const busy = upload.isPending || remove.isPending;
  const inputId = `room-images-${roomId}`;

  return (
    <div className="admin-form-full admin-room-images">
      <Label htmlFor={inputId}>Room images</Label>
      <p id={`${inputId}-help`}>
        {imageQuery.isSuccess
          ? `${images.length} of ${ROOM_IMAGE_LIMIT} images. `
          : ""}
        JPG, PNG, WebP or AVIF, up to 10 MB each.
      </p>
      {imageQuery.isPending && <output>Loading room images…</output>}
      {imageQuery.isError && (
        <Button variant="outline" onClick={() => void imageQuery.refetch()}>
          Retry loading room images
        </Button>
      )}
      {images.length > 0 && (
        <ul className="admin-room-image-grid">
          {images.map((image, index) => (
            <li key={image.id}>
              <Image
                src={image.url}
                alt={image.alt || `Room photo ${index + 1}`}
                fill
                sizes="(max-width: 700px) 44vw, 220px"
                unoptimized
              />
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label={`Remove room photo ${index + 1}`}
                disabled={busy}
                onClick={() => remove.mutate(image.id)}
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={inputId}
        type="file"
        aria-describedby={`${inputId}-help`}
        accept={[...listingImageTypes].join(",")}
        multiple={remaining > 1}
        disabled={!imageQuery.isSuccess || busy || remaining === 0}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) upload.mutate(files);
        }}
      />
    </div>
  );
}
