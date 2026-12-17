import { after } from "next/server";
import { sendUsage } from "@/lib/server-usage";
import { parseUsageHit } from "@/lib/usage";

export async function POST(request: Request) {
  const hit = parseUsageHit(await request.json().catch(() => null));
  if (!hit) return new Response(null, { status: 400 });
  after(() => sendUsage(hit, request.headers));
  return new Response(null, { status: 204 });
}
