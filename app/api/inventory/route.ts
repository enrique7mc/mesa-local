import { z } from "zod";
import { readInventory } from "@/lib/claude";
import { claimRun } from "@/lib/limit";

export const maxDuration = 60;

const Body = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("text"), text: z.string().min(1).max(60_000) }),
  z.object({ kind: z.literal("image"), data: z.base64().max(4_000_000) }),
  z.object({ kind: z.literal("pdf"), data: z.base64().max(4_000_000) }),
]);

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "This file is too large or cannot be read. Use a CSV, PDF or photo under 3 MB." }, { status: 400 });
  if (!(await claimRun("upload"))) return Response.json({ error: "The live uploads for this demo are finished. Type your products in the table." }, { status: 429 });
  try {
    return Response.json(await readInventory(body.data));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not read this file. Try again, or type your products." }, { status: 502 });
  }
}
