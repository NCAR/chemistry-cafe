import { APIFamilySummary } from "../API/API_Interfaces";
import { Family, FamilySummary } from "../types/chemistryModels";

/** Converts a family summary from the API to the frontend form. */
export function apiToFamilySummary(api: APIFamilySummary): FamilySummary {
  return {
    id: api.id,
    name: api.name,
    description: api.description ?? "",
    isPublic: api.isPublic,
    owner: api.owner,
    contributorIds: api.contributorIds ?? [],
    isInDatabase: true,
    mechanisms: api.mechanisms.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      reactionCount: m.reactionCount,
      verified: m.verified,
      verifiedDate: m.verifiedDate,
      verifiedBy: m.verifiedBy,
    })),
    species: api.species,
    reactions: api.reactions.map((r) => ({
      name: r.name,
      description: r.description,
      type: r.reactionType,
    })),
  };
}

/**
 * Makes the summary of a full family, for example a draft in the browser.
 */
export function familyToSummary(family: Family): FamilySummary {
  return {
    id: family.id,
    name: family.name,
    description: family.description,
    isPublic: family.isPublic,
    owner: family.owner,
    contributorIds: family.contributorIds,
    contributors: family.contributors,
    isInDatabase: family.isInDatabase,
    mechanisms: family.mechanisms.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description,
      reactionCount: m.reactionIds.length,
      verified: m.verified,
      verifiedDate: m.verifiedDate,
      verifiedBy: m.verifiedBy,
    })),
    species: family.species.map((s) => ({
      name: s.name,
      description: s.description,
    })),
    reactions: family.reactions.map((r) => ({
      name: r.name,
      description: r.description,
      type: r.type,
    })),
  };
}
