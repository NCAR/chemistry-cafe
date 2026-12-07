import { describe, expect, it } from "vitest";
import {
  computePropertyDiffs,
  computeStructuralChanges,
  createEntityNameResolver,
  formatFieldLabel,
  formatFieldValue,
  formatLocalDateTime,
  groupChangeEntries,
  isIdOrInternalKey,
  isUuidString,
} from "../src/helpers/historyFormatting";
import { ChangeEntry, ChangeSet, Family } from "../src/types/chemistryModels";
import { UUID } from "crypto";

describe("historyFormatting helper", () => {
  describe("formatLocalDateTime", () => {
    it("returns empty string for null or undefined", () => {
      expect(formatLocalDateTime(null)).toBe("");
      expect(formatLocalDateTime(undefined)).toBe("");
    });

    it("parses UTC timestamp and localizes correctly", () => {
      const utcString = "2026-11-10T22:30:00Z";
      const formatted = formatLocalDateTime(utcString);
      expect(formatted).toBeTruthy();
      expect(formatted).toContain("2026");
    });

    it("appends Z if missing timezone offset so local time is parsed from UTC", () => {
      const naiveString = "2026-11-10T22:30:00";
      const withZ = "2026-11-10T22:30:00Z";
      expect(formatLocalDateTime(naiveString)).toBe(formatLocalDateTime(withZ));
    });
  });

  describe("isIdOrInternalKey and isUuidString", () => {
    it("identifies ID keys", () => {
      expect(isIdOrInternalKey("id")).toBe(true);
      expect(isIdOrInternalKey("Id")).toBe(true);
      expect(isIdOrInternalKey("familyVersionId")).toBe(true);
      expect(isIdOrInternalKey("sourceObjectId")).toBe(true);
      expect(isIdOrInternalKey("speciesIds")).toBe(true);
      expect(isIdOrInternalKey("reactionIds")).toBe(true);
      expect(isIdOrInternalKey("phaseIds")).toBe(true);
      expect(isIdOrInternalKey("createdDate")).toBe(true);
      expect(isIdOrInternalKey("name")).toBe(false);
      expect(isIdOrInternalKey("description")).toBe(false);
    });

    it("identifies UUID strings", () => {
      expect(isUuidString("9361526d-3af1-4aea-98cc-bd96f03d7094")).toBe(true);
      expect(isUuidString("test")).toBe(false);
      expect(isUuidString(null)).toBe(false);
      expect(isUuidString(123)).toBe(false);
    });
  });

  describe("computePropertyDiffs", () => {
    it("filters out ID fields and unchanged fields", () => {
      const before = JSON.stringify({
        id: "9361526d-3af1-4aea-98cc-bd96f03d7094",
        name: "test",
        description: "",
        absoluteTolerance: 1,
        constantConcentration: null,
      });

      const after = JSON.stringify({
        id: "9361526d-3af1-4aea-98cc-bd96f03d7094",
        name: "test",
        description: "test description",
        absoluteTolerance: 1,
        constantConcentration: null,
      });

      const diffs = computePropertyDiffs(before, after);

      // ONLY Description should be in diffs!
      expect(diffs).toHaveLength(1);
      expect(diffs[0].key).toBe("description");
      expect(diffs[0].label).toBe("Description");
      expect(diffs[0].before).toBe("(empty)");
      expect(diffs[0].after).toBe("test description");
    });

    it("formats visibility properly", () => {
      const before = JSON.stringify({ isPublic: false });
      const after = JSON.stringify({ isPublic: true });

      const diffs = computePropertyDiffs(before, after);
      expect(diffs).toHaveLength(1);
      expect(diffs[0].label).toBe("Visibility");
      expect(diffs[0].before).toBe("Private");
      expect(diffs[0].after).toBe("Public");
    });

    it("shows species names for the species ids in the densities of a phase", () => {
      const ozoneId = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
      const before = JSON.stringify({ Densities: { [ozoneId]: 1000 } });
      const after = JSON.stringify({ Densities: { [ozoneId]: 1200 } });
      const resolve = (id: string) => (id === ozoneId ? "O3" : "Unknown");

      const diffs = computePropertyDiffs(before, after, resolve);
      expect(diffs).toHaveLength(1);
      expect(diffs[0].before).toBe("O3: 1000");
      expect(diffs[0].after).toBe("O3: 1200");

      // Without a resolver, the key is short and not the full id.
      const plain = computePropertyDiffs(before, after);
      expect(plain[0].before).toBe("3fa85f64: 1000");
    });
  });

  describe("computeStructuralChanges for Mechanism", () => {
    it("extracts added and removed reactions, species, and phases with resolved names", () => {
      const resolver = (id: string, prefix = "Item") => {
        if (id === "rx-1") return "O3 -> O2 + O";
        if (id === "rx-2") return "NO + O3 -> NO2 + O2";
        if (id === "sp-1") return "O3";
        if (id === "sp-2") return "NO";
        if (id === "ph-1") return "gas";
        return `${prefix} (${id})`;
      };

      const before = JSON.stringify({
        reactionIds: ["rx-1"],
        speciesIds: ["sp-1"],
        phaseIds: ["ph-1"],
      });

      const after = JSON.stringify({
        reactionIds: ["rx-2"],
        speciesIds: ["sp-1", "sp-2"],
        phaseIds: ["ph-1"],
      });

      const changes = computeStructuralChanges(
        "Mechanism",
        before,
        after,
        resolver,
      );

      expect(changes.addedReactions).toEqual([
        { id: "rx-2", name: "NO + O3 -> NO2 + O2", reaction: null },
      ]);
      expect(changes.removedReactions).toEqual([
        { id: "rx-1", name: "O3 -> O2 + O", reaction: null },
      ]);
      expect(changes.addedSpecies).toEqual(["NO"]);
      expect(changes.removedSpecies).toEqual([]);
      expect(changes.addedPhases).toEqual([]);
      expect(changes.removedPhases).toEqual([]);
    });
  });

  describe("createEntityNameResolver", () => {
    it("resolves names from family and history entries", () => {
      const family: Family = {
        id: "fam-1" as UUID,
        name: "Test Fam",
        description: "",
        isPublic: true,
        mechanisms: [],
        species: [{ id: "sp-1" as UUID, name: "Ozone", description: "" }],
        reactions: [{ id: "rx-1" as UUID, name: "Reaction Alpha" } as any],
        phases: [
          {
            id: "ph-1" as UUID,
            name: "Gas Phase",
            description: "",
            speciesIds: [],
          },
        ],
      };

      const history: ChangeSet[] = [
        {
          id: "cs-1",
          familyId: "fam-1" as UUID,
          timestamp: "2026-11-10T12:00:00Z",
          entries: [
            {
              id: "e-1",
              changeSetId: "cs-1",
              targetType: "Species",
              targetId: "sp-deleted" as UUID,
              targetName: "Old Deleted Species",
              action: "Deleted",
            },
          ],
        },
      ];

      const resolve = createEntityNameResolver(family, history);

      expect(resolve("sp-1")).toBe("Ozone");
      expect(resolve("rx-1")).toBe("Reaction Alpha");
      expect(resolve("ph-1")).toBe("Gas Phase");
      expect(resolve("sp-deleted")).toBe("Old Deleted Species");
      expect(resolve("unknown-id")).toBe("Item (unknown-)");
    });

    it("keeps the current name of a renamed item, and the last name of a deleted item", () => {
      const family = {
        id: "fam-1" as UUID,
        name: "Test Fam",
        description: "",
        isPublic: true,
        mechanisms: [],
        species: [{ id: "sp-1" as UUID, name: "Ozone", description: "" }],
        reactions: [],
        phases: [],
      } as Family;
      const entry = (
        id: string,
        targetId: string,
        targetName: string,
        action: ChangeEntry["action"],
      ): ChangeEntry => ({
        id,
        changeSetId: id,
        targetType: "Species",
        targetId: targetId as UUID,
        targetName,
        action,
      });
      // The history is newest first, as the backend returns it.
      const history: ChangeSet[] = [
        ["e-4", "sp-gone", "Last Name", "Deleted"],
        ["e-3", "sp-gone", "First Name", "Added"],
        ["e-2", "sp-1", "Ozone", "Updated"],
        ["e-1", "sp-1", "O3", "Added"],
      ].map(([id, targetId, targetName, action]) => ({
        id,
        familyId: "fam-1" as UUID,
        timestamp: "2026-11-10T12:00:00Z",
        entries: [
          entry(id, targetId, targetName, action as ChangeEntry["action"]),
        ],
      }));

      const resolve = createEntityNameResolver(family, history);

      expect(resolve("sp-1")).toBe("Ozone");
      expect(resolve("sp-gone")).toBe("Last Name");
    });
  });

  describe("groupChangeEntries", () => {
    const makeEntry = (
      id: string,
      targetType: ChangeEntry["targetType"],
      action: ChangeEntry["action"],
      targetName: string,
    ): ChangeEntry => ({
      id: id as UUID,
      changeSetId: "cs-1" as UUID,
      targetType,
      targetId: `${id}-target` as UUID,
      targetName,
      action,
    });

    it("groups single added species and reactions consistently", () => {
      const entries: ChangeEntry[] = [
        makeEntry("e1", "Species", "Added", "O3"),
        makeEntry("e2", "Reaction", "Added", "R1"),
      ];

      const grouped = groupChangeEntries(entries);
      expect(grouped).toHaveLength(2);
      expect(grouped[0]).toEqual({
        kind: "group",
        key: "Species:Added",
        targetType: "Species",
        action: "Added",
        entries: [entries[0]],
      });
      expect(grouped[1]).toEqual({
        kind: "group",
        key: "Reaction:Added",
        targetType: "Reaction",
        action: "Added",
        entries: [entries[1]],
      });
    });

    it("consolidates multiple added species and reactions while keeping updated entries separate", () => {
      const entries: ChangeEntry[] = [
        makeEntry("e1", "Family", "Updated", "My Family"),
        makeEntry("e2", "Species", "Added", "O3"),
        makeEntry("e3", "Species", "Added", "O2"),
        makeEntry("e4", "Reaction", "Added", "R1"),
        makeEntry("e5", "Species", "Updated", "NO"),
        makeEntry("e6", "Reaction", "Added", "R2"),
        makeEntry("e7", "Species", "Added", "NO2"),
      ];

      const grouped = groupChangeEntries(entries);
      expect(grouped).toHaveLength(4);
      expect(grouped[0]).toEqual({ kind: "single", entry: entries[0] });
      expect(grouped[1]).toEqual({
        kind: "group",
        key: "Species:Added",
        targetType: "Species",
        action: "Added",
        entries: [entries[1], entries[2], entries[6]],
      });
      expect(grouped[2]).toEqual({
        kind: "group",
        key: "Reaction:Added",
        targetType: "Reaction",
        action: "Added",
        entries: [entries[3], entries[5]],
      });
      expect(grouped[3]).toEqual({ kind: "single", entry: entries[4] });
    });
  });
});
