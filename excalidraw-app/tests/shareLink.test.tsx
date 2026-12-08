import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import { vi } from "vitest";

import { STORAGE_KEYS } from "../app_constants";

import ExcalidrawApp from "../App";

const { h } = window;

vi.mock("../../excalidraw-app/data/firebase.ts", () => ({
  loadFromFirebase: async () => null,
  saveToFirebase: () => {},
  isSavedToFirebase: () => true,
  loadFilesFromFirebase: async () => ({ loadedFiles: [], erroredFiles: [] }),
  saveFilesToFirebase: async () => ({
    savedFiles: new Map(),
    erroredFiles: new Map(),
  }),
}));

vi.mock("socket.io-client", () => ({
  default: () => ({
    close: () => {},
    on: () => {},
    once: () => {},
    off: () => {},
    emit: () => {},
  }),
}));

describe("share link import", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    window.history.replaceState({}, "", "/");
  });

  it("keeps the local drawing when the share link fails to load", async () => {
    const rect = API.createElement({
      type: "rectangle",
      width: 100,
      height: 100,
    });
    localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS,
      JSON.stringify([rect]),
    );
    window.history.replaceState({}, "", "/#json=abc123,0123456789012345678901");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 404 })),
    );

    await render(<ExcalidrawApp />);

    // the app asks before replacing the current drawing
    const replaceButton = await waitFor(() => {
      const button = [...document.querySelectorAll("button")].find((b) =>
        /replace my content/i.test(b.textContent || ""),
      );
      expect(button).toBeTruthy();
      return button!;
    });
    fireEvent.click(replaceButton);

    await waitFor(() => {
      expect(h.state.errorMessage).toBeTruthy();
    });
    expect(h.elements.filter((el) => !el.isDeleted)).toHaveLength(1);
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS)!),
    ).toHaveLength(1);
  });

  it.each(["a save is still pending", "browser storage is full"])(
    "keeps unsaved changes in an open tab when %s",
    async (reason) => {
      const createRect = (id: string) =>
        API.createElement({ type: "rectangle", id, width: 100, height: 100 });
      localStorage.setItem(
        STORAGE_KEYS.LOCAL_STORAGE_ELEMENTS,
        JSON.stringify([createRect("saved")]),
      );
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({ ok: false, status: 404 })),
      );
      await render(<ExcalidrawApp />);
      await waitFor(() => {
        expect(h.state.isLoading).toBe(false);
        expect(h.elements).toHaveLength(1);
      });

      if (reason === "browser storage is full") {
        vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
          throw new DOMException("full", "QuotaExceededError");
        });
      }
      act(() => {
        h.app.updateScene({
          elements: [...h.elements, createRect("unsaved")],
        });
      });

      window.history.replaceState(
        {},
        "",
        "/#json=abc123,0123456789012345678901",
      );
      act(() => {
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      });
      const replaceButton = await waitFor(() => {
        const button = [...document.querySelectorAll("button")].find((b) =>
          /replace my content/i.test(b.textContent || ""),
        );
        expect(button).toBeTruthy();
        return button!;
      });
      fireEvent.click(replaceButton);

      await waitFor(() => {
        expect(h.state.errorMessage).toBeTruthy();
      });
      expect(h.state.isLoading).toBe(false);
      expect(h.elements.map((el) => el.id)).toEqual(["saved", "unsaved"]);
    },
  );
});
