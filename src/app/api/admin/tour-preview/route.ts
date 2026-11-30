import { getAdminUser } from "@/lib/auth";
import { streamDriveTour } from "@/lib/drive-tour-media";

export async function GET(request: Request) {
  if (!(await getAdminUser())) return new Response(null, { status: 401 });

  const source = new URL(request.url).searchParams.get("source") ?? "";
  return streamDriveTour(source, request);
}
