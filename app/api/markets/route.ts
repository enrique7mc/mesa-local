import { Profile, type StreamEvent } from "@/lib/contract";
import { extractMarkets } from "@/lib/claude";
import { findPages, permitPage, readLinked, readPages } from "@/lib/search";
import { verify } from "@/lib/verify";
import { claimRun } from "@/lib/limit";

export const maxDuration = 120;

export async function POST(req: Request) {
  const parsed = Profile.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Check the form values" }, { status: 400 });
  const profile = parsed.data;
  if (!(await claimRun("search"))) return Response.json({ error: "The live searches for this demo are finished." }, { status: 429 });
  const enc = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        send({ type: "step", text: `Searching for markets near ${profile.area}` });
        const [found, permit] = await Promise.all([findPages(profile), permitPage().catch(() => [])]);
        send({ type: "step", text: `Reading ${found.length} organizer pages` });
        const read = await readPages(found);
        const linked = await readLinked(read);
        const pages = [...read, ...linked, ...permit];
        if (linked.length) send({ type: "step", text: `Opened ${linked.length} linked application forms and price sheets` });
        send({ type: "step", text: "Comparing fees, minimums and rules" });
        const extraction = await extractMarkets(profile, pages);
        send({ type: "step", text: "Checking every quote and finding organizer contacts" });
        const markets = await verify(extraction, pages);
        if (!markets.length) throw new Error("No markets found");
        send({ type: "result", result: { markets, checkedAt: new Date().toISOString(), pagesRead: pages.length } });
      } catch (e) {
        console.error(e);
        send({ type: "error", message: "The live search did not finish." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store" } });
}
