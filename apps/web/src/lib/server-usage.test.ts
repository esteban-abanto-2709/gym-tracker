import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendUsage } from "./server-usage";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("UMAMI_URL", "http://umami:3000");
  vi.stubEnv("UMAMI_WEBSITE_ID", "site-1");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(new Response());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("sendUsage", () => {
  it("sends the screen and the action, never the session cookie", async () => {
    await sendUsage(
      { screen: "/workout/:routineId", action: "workout_started" },
      new Headers({
        cookie: "token=secret",
        referer: "https://app.test/workout/5f0c",
        "user-agent": "iPhone",
        "cf-connecting-ip": "203.0.113.7",
        "cf-ipcountry": "PE",
        "cf-ipcity": "Lima",
      }),
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://umami:3000/api/send");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      "User-Agent": "iPhone",
      "X-Forwarded-For": "203.0.113.7",
      "CF-IPCountry": "PE",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      type: "event",
      payload: {
        website: "site-1",
        url: "/workout/:routineId",
        name: "workout_started",
      },
    });
  });

  it("always sends a country, so Umami does not load its location database", async () => {
    await sendUsage({ screen: "/" }, new Headers());
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      "CF-IPCountry": "XX",
    });
  });

  it("stays quiet when Umami is down", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(
      sendUsage({ screen: "/" }, new Headers()),
    ).resolves.toBeUndefined();
  });

  it("sends nothing without an Umami address", async () => {
    vi.stubEnv("UMAMI_URL", "");
    await sendUsage({ screen: "/" }, new Headers());
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
