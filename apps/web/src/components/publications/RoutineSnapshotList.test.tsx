import { describe, it, expect } from "vitest";
import { screen } from "@testing-library/react";
import { RoutineSnapshotList } from "./RoutineSnapshotList";
import { renderWithIntl } from "@/i18n/testing";
import type { RoutineBlock } from "@/lib/types";

const sets: RoutineBlock[] = [
  { kind: "weight_reps", sets: 3, reps: 8, repsMax: 10 },
];

describe("RoutineSnapshotList", () => {
  it.each<[string, string | null, RoutineBlock[], string]>([
    ["equipment and target", "barra", sets, "Barra · 3 × 8–10"],
    ["only the equipment", "barra", [], "Barra"],
    ["only the target", null, sets, "3 × 8–10"],
    ["neither", null, [], ""],
  ])("reads %s and the video action", (_label, equipmentId, blocks, shown) => {
    renderWithIntl(
      <RoutineSnapshotList
        routines={[
          {
            id: "r-1",
            name: "Torso A",
            items: [
              {
                id: "i-1",
                exerciseId: "e-1",
                exercise: { id: "e-1", name: "Press banca" },
                equipmentId,
                position: 0,
                blocks,
              },
            ],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("button", {
        name: `Press banca${shown}Ver en TikTok`,
      }),
    ).toBeTruthy();
  });
});
