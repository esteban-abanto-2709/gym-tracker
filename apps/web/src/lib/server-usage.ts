import type { UsageHit } from "@/lib/usage";

const UNKNOWN_COUNTRY = "XX";

export async function sendUsage({ screen, action }: UsageHit, from: Headers) {
  const url = process.env.UMAMI_URL;
  if (!url) return;
  const ip = from.get("cf-connecting-ip") ?? from.get("x-forwarded-for") ?? "";
  await fetch(`${url}/api/send`, {
    method: "POST",
    signal: AbortSignal.timeout(3000),
    headers: {
      "Content-Type": "application/json",
      "User-Agent": from.get("user-agent") ?? "",
      "X-Forwarded-For": ip,
      "CF-IPCountry": from.get("cf-ipcountry") ?? UNKNOWN_COUNTRY,
    },
    body: JSON.stringify({
      type: "event",
      payload: {
        website: process.env.UMAMI_WEBSITE_ID,
        url: screen,
        name: action,
      },
    }),
  }).catch(() => undefined);
}
