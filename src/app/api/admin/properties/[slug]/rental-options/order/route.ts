import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const roomIds = z.array(z.uuid()).min(2);
const orderSchema = z.object({ order: roomIds, expectedOrder: roomIds });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid rental option order." },
      { status: 400 },
    );
  }

  const { slug } = await params;
  const supabase = await createClient();
  const { data: property, error: lookupError } = await supabase
    .from("properties")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (lookupError) {
    console.error("Unable to look up listing for room reordering", lookupError);
    return NextResponse.json(
      { error: "Unable to load the listing." },
      { status: 500 },
    );
  }
  if (!property) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }
  const { error } = await supabase.rpc("set_rental_option_order", {
    listing_id: property.id,
    ordered_room_ids: parsed.data.order,
    expected_room_ids: parsed.data.expectedOrder,
  });
  if (error?.code === "40001") {
    return NextResponse.json(
      {
        error:
          "The saved room order changed. Reopen the listing before reordering.",
      },
      { status: 409 },
    );
  }
  if (error) {
    console.error("Unable to reorder rental options", error);
    return NextResponse.json(
      { error: "Unable to save the rental option order." },
      { status: 500 },
    );
  }

  revalidatePath(`/properties/${slug}`);
  return NextResponse.json({ success: true });
}
