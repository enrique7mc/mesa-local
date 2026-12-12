import { Profile, type Market } from "@/lib/contract";
import { draftAnswers } from "@/lib/claude";
import { claimRun } from "@/lib/limit";

export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const profile = Profile.safeParse(body?.profile);
  const market = body?.market as Market | undefined;
  const story = typeof body?.story === "string" ? body.story.slice(0, 2000) : "";
  if (!profile.success || !market?.form?.questions?.length || market.form.questions.length > 60)
    return Response.json({ error: "This market has no form to draft" }, { status: 400 });
  if (!(await claimRun("draft"))) return Response.json({ error: "The live drafts for this demo are finished." }, { status: 429 });
  try {
    return Response.json(await draftAnswers(profile.data, market, story));
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not draft the answers. Try again." }, { status: 502 });
  }
}
