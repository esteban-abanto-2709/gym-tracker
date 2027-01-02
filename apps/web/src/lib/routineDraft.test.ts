import { describe, expect, it } from "vitest";
import {
  clearRoutineDraft,
  readRoutineDrafts,
  sameRoutine,
  saveRoutineDraft,
  type RoutineDraft,
} from "./routineDraft";

const push: RoutineDraft = {
  name: "Push",
  items: [
    {
      key: "a",
      exerciseId: "e-1",
      exerciseName: "Press banca",
      equipmentId: null,
      blocks: [],
    },
  ],
};

describe("routine drafts", () => {
  it("keeps one draft per routine and per account", () => {
    saveRoutineDraft("u-1", "new", push);
    saveRoutineDraft("u-1", "r-1", { ...push, name: "Torso" });

    expect(readRoutineDrafts("u-1").new).toEqual(push);
    expect(readRoutineDrafts("u-2")).toEqual({});

    clearRoutineDraft("u-1", "new");
    expect(Object.keys(readRoutineDrafts("u-1"))).toEqual(["r-1"]);
    clearRoutineDraft("u-1", "r-1");
    expect(localStorage.length).toBe(0);
  });

  it("reads nothing when the stored value is broken", () => {
    localStorage.setItem("gymtrack-routine-drafts:u-1", "{");

    expect(readRoutineDrafts("u-1")).toEqual({});
  });

  it("compares what would be saved, not the keys", () => {
    const [item] = push.items;

    expect(
      sameRoutine(push, { name: "Push ", items: [{ ...item, key: "b" }] }),
    ).toBe(true);
    expect(
      sameRoutine(push, {
        ...push,
        items: [{ ...item, equipmentId: "barra" }],
      }),
    ).toBe(false);
  });
});
