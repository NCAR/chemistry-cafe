// Makes jpl-seed.json.gz from the family.json that jpl_parse.py writes.
// Run: `node generate-jpl-seed.mjs <family.json>` (convert.sh does this).
//
// The seed has one list of reactions for the family. Each mechanism lists
// the ids of its reactions, so the evaluations share the reactions that
// have the same parameters.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { reactionToSeed, speciesToSeed, withOtherProperties } from "../generate-seed.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const familyPath = process.argv[2];
if (!familyPath) {
  console.error("Usage: node generate-jpl-seed.mjs <family.json>");
  process.exit(1);
}

const family = JSON.parse(readFileSync(familyPath, "utf8"));

// The converter writes MUSICA v1 components ("species name"). The seed
// converter reads the normalized form ("name").
const normalize = (components) =>
  (components ?? []).map((c) => ({ name: c["species name"], coefficient: c.coefficient ?? 1 }));

const reactions = family.reactions.map(({ id, reaction }, index) => ({
  id,
  ...reactionToSeed(
    {
      ...reaction,
      reactants: normalize(reaction.reactants),
      products: normalize(reaction.products),
    },
    index,
  ),
}));
const reactionsById = new Map(reactions.map((r) => [r.id, r]));

const speciesNames = family.species.map((s) => s.name);
const mechanisms = family.mechanisms.map((m) => {
  const used = new Set(["M"]);
  for (const id of m.reactionIds) {
    const reaction = reactionsById.get(id);
    if (!reaction) throw new Error(`Mechanism "${m.name}" has the unknown reaction "${id}"`);
    for (const c of [...reaction.reactants, ...reaction.products]) used.add(c.name);
  }
  return withOtherProperties(
    {
      name: m.name,
      species: speciesNames.filter((name) => used.has(name)),
      phases: family.phases,
      reactionIds: m.reactionIds,
    },
    m,
  );
});

const seed = {
  name: family.name,
  species: family.species.map(speciesToSeed),
  phases: family.phases.map((name) => ({ name, species: speciesNames })),
  reactions,
  reactionGroups: family.reactionGroups ?? [],
  mechanisms,
};

writeFileSync(join(here, "jpl-seed.json.gz"), gzipSync(JSON.stringify(seed) + "\n", { level: 9 }));
console.log(
  `${seed.name}: ${seed.species.length} species, ${seed.reactions.length} reactions, ` +
    `${seed.reactionGroups.length} reaction groups, ` +
    `${seed.mechanisms.length} mechanisms (${mechanisms.map((m) => `${m.name}:${m.reactionIds.length}rx`).join(", ")})`,
);
