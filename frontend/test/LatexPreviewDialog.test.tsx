import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import katex from "katex";
import { LatexPreviewDialog } from "../src/exportFormats/latex/LatexPreviewDialog";
import { buildExportFamily } from "./fixtures/exportFixture";

const renderPreview = () => {
  const { family, mechanism } = buildExportFamily();
  const onDownloaded = vi.fn();
  render(
    <LatexPreviewDialog
      open
      onClose={vi.fn()}
      onDownloaded={onDownloaded}
      target={{ mechanism, family }}
      fileName="Chapman"
    />,
  );
  return { onDownloaded };
};

const source = () => screen.getByTestId("latex-source").textContent ?? "";

describe("LatexPreviewDialog", () => {
  let downloads: string[];

  beforeEach(() => {
    downloads = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("renders the table with KaTeX and shows the source", () => {
    renderPreview();
    const dialog = screen.getByTestId("latex-preview");
    expect(within(dialog).getByText("LaTeX table: Chapman")).toBeTruthy();
    expect(dialog.querySelectorAll(".katex").length).toBe(12);
    expect(dialog.querySelector(".katex-error")).toBeNull();
    expect(within(dialog).getByText("Arrhenius")).toBeTruthy();
    expect(source()).toContain("\\usepackage[version=4]{mhchem}");

    // The preview shows first. The source has its own tab.
    expect(screen.getByTestId("latex-source")).not.toBeVisible();
    fireEvent.click(screen.getByTestId("latex-tab-source"));
    expect(screen.getByTestId("latex-source")).toBeVisible();
    expect(screen.getByTestId("latex-tab-source")).toHaveTextContent(
      "LaTeX source (Chapman.tex)",
    );
  });

  it("does not render the math again for a tab change or a copy", () => {
    Object.assign(navigator, {
      clipboard: { writeText: () => Promise.resolve() },
    });
    const renderToString = vi.spyOn(katex, "renderToString");
    renderPreview();
    const calls = renderToString.mock.calls.length;
    expect(calls).toBe(12);

    fireEvent.click(screen.getByTestId("latex-tab-source"));
    fireEvent.click(screen.getByTestId("latex-copy"));
    fireEvent.click(screen.getByTestId("latex-tab-preview"));
    fireEvent.click(screen.getByTestId("latex-mhchem"));
    expect(renderToString).toHaveBeenCalledTimes(calls);
  });

  it("changes the source when the user changes an option", () => {
    renderPreview();
    fireEvent.click(screen.getByTestId("latex-mhchem"));
    expect(source()).not.toContain("mhchem");
    expect(source()).toContain("\\rightarrow");

    fireEvent.click(screen.getByLabelText("Full .tex document"));
    expect(source()).not.toContain("\\documentclass");

    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Group by" }));
    fireEvent.click(screen.getByRole("option", { name: "Reaction group" }));
    expect(source()).toContain("\\textbf{odd-oxygen}");
    expect(screen.getByText("No group")).toBeTruthy();
  });

  it("copies the source", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    renderPreview();
    fireEvent.click(screen.getByTestId("latex-copy"));

    await waitFor(() =>
      expect(screen.getByTestId("latex-copy")).toHaveTextContent("Copied"),
    );
    expect(writeText).toHaveBeenCalledWith(source());
  });

  it("downloads the .tex file", () => {
    const { onDownloaded } = renderPreview();
    fireEvent.click(screen.getByTestId("latex-download"));
    expect(downloads).toEqual(["Chapman.tex"]);
    expect(onDownloaded).toHaveBeenCalled();
  });
});
