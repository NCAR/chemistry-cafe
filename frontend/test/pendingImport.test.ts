import { describe, expect, it } from "vitest";
import {
  savePendingImport,
  takePendingImport,
} from "../src/helpers/pendingImport";
import { Family } from "../src/types/chemistryModels";

const imported = { id: "imported", name: "File" } as unknown as Family;

describe("pending import", () => {
  it("gives the import to the editor of its family one time", () => {
    savePendingImport({ familyId: "f1", imported, mode: "replace" });

    expect(takePendingImport("f1")).toEqual({
      familyId: "f1",
      imported,
      mode: "replace",
    });
    expect(takePendingImport("f1")).toBeNull();
  });

  it("removes the import when the editor loads another family", () => {
    savePendingImport({ familyId: "f1", imported, mode: "reuse" });

    expect(takePendingImport("f2")).toBeNull();
    expect(takePendingImport("f1")).toBeNull();
  });
});
