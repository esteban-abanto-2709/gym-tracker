import { describe, expect, it } from "vitest";
import {
  SESSION_GAP_MS,
  createDaySession,
  readDaySession,
  saveDaySession,
} from "./daySession";
import { freeSessionId } from "./freeSession";
import type { Routine } from "./types";

const MIN = 60 * 1000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const routine: Routine = {
  id: "r-upper",
  name: "Upper A",
  programId: null,
  createdAt: "2026-10-01T00:00:00Z",
  items: [],
};

const training = (userId: string, startedAt: string) => {
  const session = {
    ...createDaySession(userId, routine, { routineId: routine.id, items: [] }),
    startedAt,
  };
  saveDaySession(session);
  return session.sessionId;
};

describe("freeSessionId", () => {
  it("free sets in a row share the session", () => {
    expect(freeSessionId("u-1")).toBe(freeSessionId("u-1"));
  });

  it("after 3 hours without sets a free set opens a new session", () => {
    localStorage.setItem(
      "gymtrack-free-session",
      JSON.stringify({ id: "s-old", lastSetAt: ago(SESSION_GAP_MS + MIN) }),
    );
    expect(freeSessionId("u-1")).not.toBe("s-old");
  });

  it("joins the routine being trained", () => {
    const open = training("u-1", ago(10 * MIN));
    expect(freeSessionId("u-1")).toBe(open);
  });

  it("does not join a routine left more than 3 hours ago", () => {
    const expired = training("u-1", ago(SESSION_GAP_MS + MIN));
    expect(freeSessionId("u-1")).not.toBe(expired);
    expect(readDaySession("u-1")).toBeNull();
  });

  it("does not join the routine of another account", () => {
    const other = training("u-2", ago(10 * MIN));
    expect(freeSessionId("u-1")).not.toBe(other);
  });
});
