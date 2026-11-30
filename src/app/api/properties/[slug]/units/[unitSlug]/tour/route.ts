import { streamDriveTour } from "@/lib/drive-tour-media";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; unitSlug: string }> },
) {
  if (!hasSupabaseEnv()) return new Response(null, { status: 404 });

  const { slug, unitSlug } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rental_options")
    .select("virtual_tour_url, properties!inner(slug, status)")
    .eq("slug", unitSlug)
    .eq("status", "published")
    .eq("properties.slug", slug)
    .eq("properties.status", "published")
    .maybeSingle();
  if (error) return new Response(null, { status: 502 });

  return streamDriveTour(data?.virtual_tour_url ?? "", request);
}
