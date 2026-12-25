import { currentSlot, getRadar } from "@/lib/radar";

export async function GET(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
  const url = new URL(req.url);
  const rawSlot = url.searchParams.get("slot");
  const slot = rawSlot !== null && /^\d{1,10}$/.test(rawSlot) ? Number(rawSlot) : currentSlot();
  const refresh = url.searchParams.get("refresh") === "1";
  try {
    const snapshot = await getRadar(slot, refresh);
    return Response.json(snapshot, {
      headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" },
    });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}
