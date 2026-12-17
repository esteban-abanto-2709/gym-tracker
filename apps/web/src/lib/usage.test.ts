import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseUsageHit, screenOf } from "./usage";

const pages = readdirSync(resolve(import.meta.dirname, "../app"), {
  recursive: true,
  encoding: "utf8",
})
  .map((file) => `/${file.replaceAll("\\", "/")}`)
  .filter((file) => file.endsWith("/page.tsx"))
  .map((file) => file.replace(/\/page\.tsx$/, "") || "/");

describe("screenOf", () => {
  it.each(pages)("names %s without the value of its parameters", (page) => {
    const visited = page.replace(/\[\w+\]/g, "5f0c-secret");
    expect(screenOf(visited)).toBe(page.replace(/\[(\w+)\]/g, ":$1"));
  });

  it("ignores addresses that are not a screen", () => {
    expect(screenOf("/no-existe")).toBeNull();
    expect(screenOf("/workout/r1/other")).toBeNull();
  });
});

describe("parseUsageHit", () => {
  it("keeps only the screen and the action", () => {
    expect(
      parseUsageHit({
        screen: "/workout/:routineId",
        action: "workout_started",
        email: "a@b.c",
      }),
    ).toEqual({ screen: "/workout/:routineId", action: "workout_started" });
    expect(parseUsageHit({ screen: "/" })).toEqual({ screen: "/" });
  });

  it.each([
    null,
    "text",
    {},
    { screen: "/workout/5f0c" },
    { screen: "/history?day=1" },
    { screen: "/", action: "a@b.c" },
  ])("rejects %j", (body) => {
    expect(parseUsageHit(body)).toBeNull();
  });
});
