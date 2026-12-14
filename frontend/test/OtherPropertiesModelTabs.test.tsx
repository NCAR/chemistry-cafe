import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  OtherProperties,
  OtherPropertiesModal,
} from "../src/components/modals/OtherPropertiesModal";
import {
  getIn,
  modelTabsFor,
  OtherPropertiesItem,
  setIn,
} from "../src/components/modals/otherProperties/ModelTabs";

afterEach(() => {
  cleanup();
});

const renderModal = (
  item: OtherPropertiesItem | undefined,
  properties: OtherProperties = {},
  readOnly = false,
) => {
  const onSubmit = vi.fn();
  render(
    <OtherPropertiesModal
      open
      item={item}
      properties={properties}
      readOnly={readOnly}
      onClose={() => {}}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
};

const tabNames = () =>
  screen.getAllByRole("tab").map((tab) => tab.textContent ?? "");

/** Chooses an option of the MUI select with this label. */
const choose = (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByLabelText(label));
  fireEvent.click(within(screen.getByRole("listbox")).getByText(option));
};

const save = () => fireEvent.click(screen.getByText("Save Changes"));

describe("getIn and setIn", () => {
  it("removes a cleared key and the objects that become empty", () => {
    const properties = { cam_chem: { solve: "implicit" }, scale: 1 };

    expect(getIn(properties, ["cam_chem", "solve"])).toBe("implicit");
    expect(setIn(properties, ["cam_chem", "solve"], undefined)).toEqual({
      scale: 1,
    });
    expect(setIn({}, ["henrys_law", "type"], 1)).toEqual({
      henrys_law: { type: 1 },
    });
  });
});

describe("OtherPropertiesModal model tabs", () => {
  it("shows the model tabs of each item in front of Key/Value and Edit JSON", () => {
    expect(modelTabsFor("species")).toEqual(["camChem", "henrysLaw"]);
    // The references show only in Key/Value and Edit JSON.
    expect(modelTabsFor("reaction")).toEqual(["camChem", "wrfChem"]);
    expect(modelTabsFor(undefined)).toEqual([]);

    renderModal("photolysis");
    expect(tabNames()).toEqual([
      "CAM-chem",
      "WRF-Chem",
      "TUV-x",
      "Key/Value",
      "Edit JSON",
    ]);
    cleanup();

    renderModal(undefined);
    expect(tabNames()).toEqual(["Key/Value", "Edit JSON"]);
  });

  it("asks before it shows the fields of a model that has no values", () => {
    const onSubmit = renderModal("species", { scale: 2 });

    expect(screen.getByText("This item has no CAM-chem values.")).toBeTruthy();
    fireEvent.click(screen.getByText("Add CAM-chem values"));
    choose("Solver method", "Explicit");
    save();

    expect(onSubmit).toHaveBeenCalledWith({
      scale: 2,
      cam_chem: { solve: "explicit" },
    });
  });

  it("keeps the other values of the model when one field changes", () => {
    const onSubmit = renderModal("species", {
      cam_chem: { solve: "implicit", wet_dep: 1, custom: "kept" },
    });

    choose("Wet deposition", "Not set");
    save();

    expect(onSubmit).toHaveBeenCalledWith({
      cam_chem: { solve: "implicit", custom: "kept" },
    });
  });

  it("shows a change of a model tab in the Key/Value and Edit JSON tabs", () => {
    renderModal("species", { henrys_law: { kh_298: "1.3E-03" } });

    fireEvent.click(screen.getByRole("tab", { name: "Henry's law" }));
    fireEvent.change(screen.getByLabelText("K1 at 298 K"), {
      target: { value: "4.5E-07" },
    });
    fireEvent.click(screen.getByRole("tab", { name: "Edit JSON" }));

    const json = (screen.getByRole("textbox") as HTMLTextAreaElement).value;
    expect(JSON.parse(json)).toEqual({
      __henrys_law: { kh_298: "1.3E-03", k1_298: "4.5E-07" },
    });
  });

  it("shows a change of the JSON in the model tabs", () => {
    renderModal("reaction");

    fireEvent.click(screen.getByRole("tab", { name: "Edit JSON" }));
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: '{"__wrf_chem": {"custom_rate": "usr_N2O5_aer"}}' },
    });
    fireEvent.click(screen.getByRole("tab", { name: "WRF-Chem" }));

    expect((screen.getByLabelText("WRF rate") as HTMLInputElement).value).toBe(
      "usr_N2O5_aer",
    );
  });

  it("saves a number field as a number, and blocks the save for other text", () => {
    const onSubmit = renderModal("reaction", { cam_chem: { cph: 1 } });

    const cph = screen.getByLabelText("Chemical potential heating rate");
    fireEvent.change(cph, { target: { value: "abc" } });
    save();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a number")).toBeTruthy();

    // JSON cannot store a number that is too large.
    fireEvent.change(cph, { target: { value: "1e400" } });
    save();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a number")).toBeTruthy();

    fireEvent.change(cph, { target: { value: "-2.5e3" } });
    save();
    expect(onSubmit).toHaveBeenCalledWith({ cam_chem: { cph: -2500 } });
  });

  it("keeps the form when the user clears the only field of a model", () => {
    const onSubmit = renderModal("photolysis", { tuvx: { label: "j_no2" } });

    fireEvent.click(screen.getByRole("tab", { name: "TUV-x" }));
    const label = () => screen.getByLabelText("TUV-x photolysis label");
    fireEvent.change(label(), { target: { value: "" } });
    fireEvent.change(label(), { target: { value: "j_o3" } });
    save();

    expect(onSubmit).toHaveBeenCalledWith({ tuvx: { label: "j_o3" } });
  });

  it("shows the imported values in the open model tab", async () => {
    renderModal("reaction", { cam_chem: { cph: 189.81 } });

    const cph = () =>
      screen.getByLabelText(
        "Chemical potential heating rate",
      ) as HTMLInputElement;
    fireEvent.change(cph(), { target: { value: "abc" } });
    const file = new File(['{"__cam_chem": {"cph": 5}}'], "properties.json", {
      type: "application/json",
    });
    fireEvent.change(document.querySelector('input[type="file"]')!, {
      target: { files: [file] },
    });

    await waitFor(() => expect(cph().value).toBe("5"));
    expect(screen.queryByText("Enter a number")).toBeNull();
  });

  it("stays on a model tab while a number field has an error", () => {
    renderModal("reaction", { cam_chem: { cph: 2 } });

    const cph = () =>
      screen.getByLabelText(
        "Chemical potential heating rate",
      ) as HTMLInputElement;
    fireEvent.change(cph(), { target: { value: "2e-" } });
    fireEvent.click(screen.getByRole("tab", { name: "WRF-Chem" }));

    expect(cph().value).toBe("2e-");
    expect(screen.getByText("Enter a number")).toBeTruthy();
  });

  it("adds and removes the rows of a table", () => {
    const onSubmit = renderModal("mechanism", {
      wrf_chem: {
        species_diagnostics: [
          {
            name: "VOC_OH",
            first: { group: "VOC" },
            second: { species: "OH" },
          },
        ],
      },
    });

    fireEvent.click(screen.getByRole("tab", { name: "WRF-Chem" }));
    expect((screen.getByLabelText("Name 1") as HTMLInputElement).value).toBe(
      "VOC_OH",
    );
    fireEvent.click(screen.getByLabelText("Add Species diagnostics"));
    fireEvent.change(screen.getByLabelText("Name 2"), {
      target: { value: "O3_NO" },
    });
    fireEvent.click(screen.getByLabelText("Remove Species diagnostics 1"));
    save();

    expect(onSubmit).toHaveBeenCalledWith({
      wrf_chem: {
        species_diagnostics: [
          { name: "O3_NO", first: { species: "" }, second: { species: "" } },
        ],
      },
    });
  });

  it("shows the Fortran code read-only in the WRF-Chem tab", () => {
    renderModal("reaction", {
      wrf_chem: {
        custom_rate: "usr_x",
        custom_rate_code: "REAL(KIND=dp) FUNCTION usr_x( temp )",
      },
    });

    fireEvent.click(screen.getByRole("tab", { name: "WRF-Chem" }));
    const code = screen.getByLabelText(
      "Fortran function (read only)",
    ) as HTMLTextAreaElement;
    expect(code.value).toBe("REAL(KIND=dp) FUNCTION usr_x( temp )");
    expect(code.readOnly).toBe(true);
  });

  it("sends a value of another shape to the Key/Value and Edit JSON tabs", () => {
    renderModal("reaction", { cam_chem: "text" });

    expect(screen.getByText(/Key\/Value or Edit JSON tab/)).toBeTruthy();
  });

  it("names the View JSON tab for a value of another shape in a read-only modal", () => {
    renderModal("reaction", { cam_chem: "text" }, true);

    expect(screen.getByText(/Key\/Value and View JSON tabs/)).toBeTruthy();
  });

  it("has no Add button and no Save in a read-only modal", () => {
    renderModal("species", {}, true);

    expect(screen.getByText("This item has no CAM-chem values.")).toBeTruthy();
    expect(screen.queryByText("Add CAM-chem values")).toBeNull();
    expect(screen.queryByText("Save Changes")).toBeNull();
    expect(tabNames()).toEqual([
      "CAM-chem",
      "Henry's law",
      "Key/Value",
      "View JSON",
    ]);
  });
});
