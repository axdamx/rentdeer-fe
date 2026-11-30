import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const moveSchema = z.object({
  id: z.uuid(),
  position: z.number().int().min(1).max(2147483647),
  expectedTargetId: z.uuid().optional(),
});

export async function PATCH(request: Request) {
  if (!(await getAdminUser())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const parsed = moveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid listing position." },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const { id, position, expectedTargetId } = parsed.data;
  const { error } = await supabase.rpc("move_property_listing", {
    listing_id: id,
    target_position: position,
    expected_target_id: expectedTargetId ?? null,
  });
  if (error) {
    if (
      error.code === "40001" ||
      error.code === "P0002" ||
      error.code === "22023"
    ) {
      return NextResponse.json(
        {
          error:
            "The listing order changed. Review the refreshed list and try again.",
        },
        { status: 409 },
      );
    }
    console.error("Unable to reorder listings", error);
    return NextResponse.json(
      { error: "Unable to reorder listings." },
      { status: 500 },
    );
  }

  revalidatePath("/properties");
  return NextResponse.json({ success: true });
}
