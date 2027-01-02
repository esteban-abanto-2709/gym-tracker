import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { ProgramEditor } from "./ProgramEditor";
import { api } from "@/lib/api";
import { queryWrapper } from "@/lib/queryTesting";

const push = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: { get: vi.fn(), delete: vi.fn() },
}));

const openDialog = async () => {
  render(<ProgramEditor programId="p-1" />, queryWrapper());
  fireEvent.change(await screen.findByLabelText("Nombre del programa"), {
    target: { value: "Sin guardar" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Eliminar programa" }));
  return screen.findByRole("alertdialog", { name: '¿Eliminar "Upper/Lower"?' });
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.get).mockImplementation(async (url: string) =>
    url.startsWith("/programs")
      ? [{ id: "p-1", name: "Upper/Lower", routines: [] }]
      : [],
  );
  vi.mocked(api.delete).mockResolvedValue(undefined);
});

describe("ProgramEditor", () => {
  it("deletes the program only after confirming in the dialog", async () => {
    const dialog = await openDialog();
    expect(api.delete).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Eliminar programa" }),
    );

    await waitFor(() => expect(push).toHaveBeenCalledWith("/programs"));
    expect(api.delete).toHaveBeenCalledWith("/programs/p-1");
  });

  it("keeps the program when the dialog is cancelled", async () => {
    const dialog = await openDialog();

    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.delete).not.toHaveBeenCalled();
  });
});
