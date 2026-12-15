import { ExportModel, property } from "../shared/exportModel";

/** Writes the Henry's law file of WRF-Chem (.hnr), as the old Chemistry Cafe did. */
export const henrysLawFile = (model: ExportModel) =>
  model.species
    .filter((s) => !["M", "O2", "N2", "H2O"].includes(s.name))
    .filter((s) => property(s.properties, "henrys_law") !== undefined)
    .map((s) => {
      const value = (...path: string[]) => {
        const v = property(s.properties, ...path);
        return v === undefined || v === null || v === "" ? "NULL" : String(v);
      };
      // The file uses g mol-1, and the app stores kg mol-1.
      const weight =
        s.molecularWeight === undefined
          ? "NULL"
          : String(Number((s.molecularWeight * 1000).toPrecision(10)));
      return [
        s.name,
        value("henrys_law", "type"),
        weight,
        ...["kh_298", "dh_r", "k1_298", "dh1_r", "k2_298", "dh2_r"].map((k) =>
          value("henrys_law", k),
        ),
      ].join(",");
    })
    .join("\n");
