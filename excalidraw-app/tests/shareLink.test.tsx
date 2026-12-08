import { fireEvent, render, waitFor } from "@testing-library/react";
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
    vi.unstubAllGlobals();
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
});
