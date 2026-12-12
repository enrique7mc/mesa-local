import { list, put } from "@vercel/blob";

/** Hard stop on paid calls for the public site. Each kind has its own total, with no daily reset. */
export type RunKind = "search" | "draft" | "upload";
export const RUN_LIMIT = Number(process.env.LIVE_RUN_LIMIT ?? 10);

const slot = (kind: RunKind, n: number) => `runs/${kind}/${n}`;

export async function usedRuns(kind: RunKind): Promise<Set<string>> {
  const { blobs } = await list({ prefix: `runs/${kind}/`, limit: 1000 });
  return new Set(blobs.map((b) => b.pathname));
}

/**
 * Takes one numbered slot before a paid call. Blob refuses to create a file that exists,
 * so two requests cannot take the same slot. If the store fails, there is no live run.
 */
export async function claimRun(kind: RunKind): Promise<boolean> {
  if (!process.env.VERCEL) return true; // Local and Tailscale use is not limited.
  try {
    const used = await usedRuns(kind);
    for (let n = 1; n <= RUN_LIMIT; n++) {
      if (used.has(slot(kind, n))) continue;
      try {
        await put(slot(kind, n), new Date().toISOString(), { access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "text/plain" });
        return true;
      } catch {
        // Another request took this slot. Try the next one.
      }
    }
  } catch (e) {
    console.error(e);
  }
  return false;
}
