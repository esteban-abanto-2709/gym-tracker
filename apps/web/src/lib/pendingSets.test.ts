import { afterEach, describe, it, expect, vi } from "vitest";
import { ApiError, api } from "@/lib/api";
import { getQueryClient } from "@/lib/query";
import {
  activeProgramQuery,
  exerciseSheetQuery,
  progressQuery,
  sessionsQuery,
} from "@/lib/queries";
import {
  type PendingSet,
  addPendingSets,
  discardPendingSets,
  discardRejectedSets,
  flushPendingSets,
  readPendingSets,
  readRejectedSets,
  removePendingSet,
  savePendingSet,
  setPendingOwner,
} from "@/lib/pendingSets";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

const pending = (clientId: string): PendingSet => ({
  clientId,
  label: `Press banca · ${clientId}`,
  body: {
    exerciseId: "ex-bench",
    routineId: null,
    sessionId: "s-1",
    performedAt: "2026-10-27T10:00:00.000Z",
    timeZone: "America/Lima",
    reps: 8,
    weight: 60,
    durationSec: null,
    equipmentId: null,
    setType: "WORKING",
    step: null,
  },
});

const deferred = () => {
  let resolve: (v: unknown) => void = () => {};
  let reject: (e: unknown) => void = () => {};
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const queued = () => readPendingSets().map((s) => s.clientId);

const sent = () =>
  vi
    .mocked(api.post)
    .mock.calls.map(([, body]) => (body as { clientId: string }).clientId);

describe("pendingSets", () => {
  it("sends the queue in order with the clientId in the body", async () => {
    vi.mocked(api.post).mockResolvedValue(undefined);
    addPendingSets([pending("a"), pending("b"), pending("c")]);

    expect(await flushPendingSets()).toBe(0);

    expect(sent()).toEqual(["a", "b", "c"]);
    expect(api.post).toHaveBeenCalledWith(
      "/workouts",
      expect.objectContaining({ clientId: "a", exerciseId: "ex-bench" }),
    );
    expect(queued()).toEqual([]);
  });

  it("drops a set only after the API accepts it", async () => {
    const answer = deferred();
    vi.mocked(api.post).mockReturnValueOnce(answer.promise);
    addPendingSets([pending("a")]);

    const flush = flushPendingSets();
    expect(api.post).toHaveBeenCalledOnce();
    expect(queued()).toEqual(["a"]);

    answer.resolve(undefined);
    expect(await flush).toBe(0);
    expect(queued()).toEqual([]);
  });

  it("keeps the failed set and the ones after it", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(api.post)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("offline"));
    addPendingSets([pending("a"), pending("b"), pending("c")]);

    expect(await flushPendingSets()).toBe(2);

    expect(sent()).toEqual(["a", "b"]);
    expect(queued()).toEqual(["b", "c"]);
  });

  it("sends each set once when two flushes run at the same time", async () => {
    vi.mocked(api.post).mockResolvedValue(undefined);
    addPendingSets([pending("a"), pending("b")]);

    const results = await Promise.all([flushPendingSets(), flushPendingSets()]);

    expect(results).toEqual([0, 0]);
    expect(sent()).toEqual(["a", "b"]);
  });

  it("drains again when a flush is requested while one is failing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answer = deferred();
    vi.mocked(api.post)
      .mockReturnValueOnce(answer.promise)
      .mockResolvedValue(undefined);
    addPendingSets([pending("a")]);

    const first = flushPendingSets();
    addPendingSets([pending("b")]);
    const second = flushPendingSets();
    answer.reject(new Error("offline"));

    expect(await first).toBe(0);
    expect(await second).toBe(0);
    expect(sent()).toEqual(["a", "a", "b"]);
    expect(queued()).toEqual([]);
  });

  it("keeps a set added while another one is in flight", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answer = deferred();
    vi.mocked(api.post)
      .mockReturnValueOnce(answer.promise)
      .mockRejectedValueOnce(new Error("offline"));
    addPendingSets([pending("a")]);

    const flush = flushPendingSets();
    addPendingSets([pending("b")]);
    answer.resolve(undefined);

    expect(await flush).toBe(1);
    expect(queued()).toEqual(["b"]);
  });

  it("reads an empty queue from corrupt storage", () => {
    localStorage.setItem("gymtrack-pending-sets", "{not json");
    expect(readPendingSets()).toEqual([]);
  });

  it("discards the whole queue", () => {
    addPendingSets([pending("a"), pending("b")]);
    discardPendingSets();
    expect(readPendingSets()).toEqual([]);
    expect(localStorage.getItem("gymtrack-pending-sets")).toBeNull();
  });

  it("sets a rejected set aside and keeps sending the rest", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        new ApiError("reps must be a positive number", 400),
      )
      .mockResolvedValueOnce(undefined);
    addPendingSets([pending("a"), pending("b"), pending("c")]);

    expect(await flushPendingSets()).toBe(0);

    expect(sent()).toEqual(["a", "b", "c"]);
    expect(queued()).toEqual([]);
    expect(readRejectedSets()).toEqual([
      expect.objectContaining({
        clientId: "b",
        reason: "reps must be a positive number",
        status: 400,
      }),
    ]);
    expect(readRejectedSets()).toHaveLength(1);
  });

  it("keeps a set the server could not process and sends the rest", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(api.post)
      .mockResolvedValue(undefined)
      .mockRejectedValueOnce(new ApiError("boom", 500));
    addPendingSets([pending("a"), pending("b"), pending("c")]);

    expect(await flushPendingSets()).toBe(1);

    expect(sent()).toEqual(["a", "b", "c"]);
    expect(queued()).toEqual(["a"]);
    expect(readRejectedSets()).toEqual([]);

    expect(await flushPendingSets()).toBe(0);
    expect(sent()).toEqual(["a", "b", "c", "a"]);
    expect(queued()).toEqual([]);
  });

  it("tries each set once and keeps the order when all of them fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (let i = 0; i < 3; i++)
      vi.mocked(api.post).mockRejectedValueOnce(new ApiError("boom", 500));
    addPendingSets([pending("a"), pending("b"), pending("c")]);

    expect(await flushPendingSets()).toBe(3);

    expect(sent()).toEqual(["a", "b", "c"]);
    expect(queued()).toEqual(["a", "b", "c"]);
  });

  it.each([502, 503, 504])(
    "stops when the server is not available (%i)",
    async (status) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(api.post).mockRejectedValueOnce(new ApiError("down", status));
      addPendingSets([pending("a"), pending("b")]);

      expect(await flushPendingSets()).toBe(2);

      expect(sent()).toEqual(["a"]);
      expect(queued()).toEqual(["a", "b"]);
    },
  );

  it.each([401, 408, 429])(
    "retries later on status %i instead of setting the set aside",
    async (status) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.mocked(api.post).mockRejectedValueOnce(new ApiError("nope", status));
      addPendingSets([pending("a")]);

      expect(await flushPendingSets()).toBe(1);

      expect(queued()).toEqual(["a"]);
      expect(readRejectedSets()).toEqual([]);
    },
  );

  it("discards the rejected sets", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new ApiError("bad", 400));
    addPendingSets([pending("a")]);
    await flushPendingSets();
    expect(readRejectedSets()).toHaveLength(1);

    discardRejectedSets();

    expect(readRejectedSets()).toEqual([]);
    expect(localStorage.getItem("gymtrack-rejected-sets")).toBeNull();
  });
});

describe("pendingSets edits and undos", () => {
  const withWeight = (clientId: string, weight: number): PendingSet => {
    const set = pending(clientId);
    return { ...set, body: { ...set.body, weight } };
  };
  const url = (clientId: string) => `/workouts/client/${clientId}`;
  const weightSent = () =>
    vi
      .mocked(api.put)
      .mock.calls.map(([path, body]) => [
        path,
        (body as PendingSet["body"]).weight,
      ]);

  const reject = async (clientId: string) => {
    vi.mocked(api.post).mockRejectedValueOnce(new ApiError("bad", 400));
    addPendingSets([pending(clientId)]);
    await flushPendingSets();
    expect(readRejectedSets()).toHaveLength(1);
  };

  it("sends only the final weight of a set logged, undone and logged again offline", async () => {
    addPendingSets([pending("a"), pending("b")]);
    removePendingSet(pending("a"));
    savePendingSet(withWeight("a", 65));
    expect(queued()).toEqual(["a", "b"]);

    expect(await flushPendingSets()).toBe(0);

    expect(weightSent()).toEqual([[url("a"), 65]]);
    expect(sent()).toEqual(["b"]);
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("sends the fix of a set whose first request is still in flight", async () => {
    const answer = deferred();
    vi.mocked(api.post).mockReturnValueOnce(answer.promise);
    addPendingSets([pending("a")]);

    const flush = flushPendingSets();
    savePendingSet(withWeight("a", 65));
    answer.resolve(undefined);

    expect(await flush).toBe(0);
    expect(sent()).toEqual(["a"]);
    expect(weightSent()).toEqual([[url("a"), 65]]);
    expect(queued()).toEqual([]);
  });

  it("deletes a set undone while its first request is in flight", async () => {
    const answer = deferred();
    vi.mocked(api.post).mockReturnValueOnce(answer.promise);
    addPendingSets([pending("a")]);

    const flush = flushPendingSets();
    removePendingSet(pending("a"));
    expect(api.delete).not.toHaveBeenCalled();
    answer.resolve(undefined);

    expect(await flush).toBe(0);
    expect(api.delete).toHaveBeenCalledExactlyOnceWith(url("a"));
    expect(queued()).toEqual([]);
  });

  it("does not set a set aside when the rejection arrives after its fix", async () => {
    const answer = deferred();
    vi.mocked(api.post).mockReturnValueOnce(answer.promise);
    addPendingSets([pending("a")]);

    const flush = flushPendingSets();
    savePendingSet(withWeight("a", 65));
    answer.reject(new ApiError("bad", 400));

    expect(await flush).toBe(0);
    expect(weightSent()).toEqual([[url("a"), 65]]);
    expect(readRejectedSets()).toEqual([]);
  });

  it("sends the fix of a set whose request in flight ends in a server error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const answer = deferred();
    vi.mocked(api.post).mockReturnValueOnce(answer.promise);
    addPendingSets([pending("a"), pending("b")]);

    const flush = flushPendingSets();
    savePendingSet(withWeight("a", 65));
    answer.reject(new ApiError("boom", 500));

    expect(await flush).toBe(0);
    expect(weightSent()).toEqual([[url("a"), 65]]);
    expect(sent()).toEqual(["a", "b"]);
    expect(queued()).toEqual([]);
  });

  it("sends a rejected set again once it is fixed", async () => {
    await reject("a");

    savePendingSet(withWeight("a", 65));
    expect(readRejectedSets()).toEqual([]);

    expect(await flushPendingSets()).toBe(0);
    expect(weightSent()).toEqual([[url("a"), 65]]);
  });

  it("drops the notice of a rejected set once it is undone", async () => {
    await reject("a");

    removePendingSet(pending("a"));

    expect(readRejectedSets()).toEqual([]);
    expect(queued()).toEqual(["a"]);
  });

  it("sends an entry queued by an older version with POST", async () => {
    localStorage.setItem(
      "gymtrack-pending-sets",
      JSON.stringify([pending("old")]),
    );

    expect(await flushPendingSets()).toBe(0);

    expect(sent()).toEqual(["old"]);
    expect(api.put).not.toHaveBeenCalled();
  });

  it("keeps the order when the network drops between two actions", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(api.delete).mockRejectedValueOnce(new Error("offline"));
    savePendingSet(pending("a"));
    removePendingSet(pending("b"));
    savePendingSet(pending("c"));

    expect(await flushPendingSets()).toBe(2);
    expect(weightSent()).toEqual([[url("a"), 60]]);
    expect(queued()).toEqual(["b", "c"]);

    expect(await flushPendingSets()).toBe(0);
    expect(api.delete).toHaveBeenCalledTimes(2);
    expect(weightSent()).toEqual([
      [url("a"), 60],
      [url("c"), 60],
    ]);
  });
});

describe("pendingSets per account", () => {
  afterEach(() => setPendingOwner(null));

  it("keeps one account's sets away from the next account on the device", async () => {
    vi.mocked(api.post).mockResolvedValue(undefined);
    setPendingOwner("u-ana");
    addPendingSets([pending("a")]);

    setPendingOwner(null);
    setPendingOwner("u-ben");
    expect(readPendingSets()).toEqual([]);
    expect(await flushPendingSets()).toBe(0);
    expect(api.post).not.toHaveBeenCalled();

    setPendingOwner("u-ana");
    expect(queued()).toEqual(["a"]);
    expect(await flushPendingSets()).toBe(0);
    expect(sent()).toEqual(["a"]);
  });

  it("keeps one account's rejected sets away from the next account on the device", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new ApiError("bad", 400));
    setPendingOwner("u-ana");
    addPendingSets([pending("a")]);
    await flushPendingSets();
    expect(readRejectedSets()).toHaveLength(1);

    setPendingOwner("u-ben");
    expect(readRejectedSets()).toEqual([]);

    setPendingOwner("u-ana");
    expect(readRejectedSets()).toHaveLength(1);
  });

  it("gives a queue saved before accounts to the first one that signs in", () => {
    addPendingSets([pending("a")]);

    setPendingOwner("u-ana");
    expect(queued()).toEqual(["a"]);
    expect(localStorage.getItem("gymtrack-pending-sets")).toBeNull();

    setPendingOwner("u-ben");
    expect(readPendingSets()).toEqual([]);
  });

  it("discards only the signed-in account's sets", () => {
    setPendingOwner("u-ana");
    addPendingSets([pending("a")]);
    setPendingOwner("u-ben");
    addPendingSets([pending("b")]);

    discardPendingSets();
    setPendingOwner("u-ana");
    expect(queued()).toEqual(["a"]);
  });

  it("marks today's routine, the history, the sheets and the progress stale once a set reaches the API", async () => {
    const client = getQueryClient();
    client.setQueryData(activeProgramQuery.queryKey, {
      program: null,
      nextRoutineId: "r-1",
    });
    client.setQueryData(sessionsQuery.queryKey, {
      pages: [],
      pageParams: [],
    });
    vi.mocked(api.post).mockResolvedValue({});
    const sheetKey = exerciseSheetQuery("ex-1", null).queryKey;
    client.setQueryData(sheetKey, {
      exerciseId: "ex-1",
      equipmentId: null,
      byEquipment: [],
    });
    const progress = progressQuery({ from: "2026-10-01", to: "2026-10-31" });
    client.setQueryData(progress.queryKey, { first: null, exercises: [] });
    addPendingSets([pending("c-today")]);

    await flushPendingSets();

    expect(client.getQueryState(progress.queryKey)?.isInvalidated).toBe(true);
    expect(client.getQueryState(sheetKey)?.isInvalidated).toBe(true);

    expect(
      client.getQueryState(activeProgramQuery.queryKey)?.isInvalidated,
    ).toBe(true);
    expect(client.getQueryState(sessionsQuery.queryKey)?.isInvalidated).toBe(
      true,
    );
  });
});
