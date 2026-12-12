import type { Inventory } from "./contract";

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Could not open this file."));
    r.readAsDataURL(blob);
  });

/** Phone photos are large. Resize to what Claude needs to read text. */
async function toJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error("This image type is not supported. Use a JPEG or PNG.");
  });
  const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Could not read this image."))), "image/jpeg", 0.88));
}

export async function uploadInventory(file: File): Promise<Inventory> {
  let body: unknown;
  if (file.type.startsWith("image/")) body = { kind: "image", data: await base64(await toJpeg(file)) };
  else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) body = { kind: "pdf", data: await base64(file) };
  else if (/\.(csv|tsv|txt)$/i.test(file.name)) body = { kind: "text", text: await file.text() };
  else throw new Error("Use a CSV, a PDF or a photo. From Excel or Google Sheets, save the sheet as CSV first.");
  const res = await fetch("/api/inventory", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Could not read this file.");
  return json;
}
