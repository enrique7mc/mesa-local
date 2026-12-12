import { connection } from "next/server";
import { RUN_LIMIT, usedRuns } from "@/lib/limit";

/** Shows how many live runs are used. It makes no paid call. */
export async function GET() {
  await connection();
  try {
    const [search, draft, upload] = await Promise.all((["search", "draft", "upload"] as const).map(async (k) => (await usedRuns(k)).size));
    return Response.json({ limit: RUN_LIMIT, used: { search, draft, upload } }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The run counter is not available" }, { status: 503 });
  }
}
