import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SortableExerciseItem } from "./SortableExerciseItem";
import { IntlWrapper } from "@/i18n/testing";

describe("SortableExerciseItem", () => {
  it("shows the video button before the exercise name", () => {
    render(
      <SortableExerciseItem
        item={{
          key: "k-1",
          exerciseId: "e-1",
          exerciseName: "Press banca",
          blocks: [],
        }}
        index={0}
        onChangeBlock={vi.fn()}
        onAddBlock={vi.fn()}
        onRemoveBlock={vi.fn()}
        onRemove={vi.fn()}
      />,
      { wrapper: IntlWrapper },
    );

    expect(
      screen.getByRole("button", { name: "Ver Press banca en TikTok" }),
    ).toBeTruthy();
  });
});
