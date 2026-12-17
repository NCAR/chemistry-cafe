using System.Text.Json;
using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.Models.Mappers;
using Microsoft.EntityFrameworkCore;

namespace ChemistryCafeAPI.SeedData;

// Seeds the database with the default families (Mozart, Test) on a fresh
// database. Idempotent: it does nothing if any family already exists. The
// caller gates this with SEED_DATABASE (default: Development only).
public static class DbInitializer
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    public static void Seed(ChemistryDbContext context)
    {
        if (context.Families.Any())
        {
            return;
        }

        var path = Path.Combine(AppContext.BaseDirectory, "SeedData", "seed.json");
        if (!File.Exists(path))
        {
            return;
        }

        var root = JsonSerializer.Deserialize<SeedRoot>(File.ReadAllText(path), JsonOptions);
        if (root is null || root.Families.Count == 0)
        {
            return;
        }

        var owner = FindOrCreateOwner(context);

        foreach (var seedFamily in root.Families)
        {
            context.Families.Add(BuildFamily(seedFamily, owner));
        }

        context.SaveChanges();

        // With the families and versions saved in the database,
        // now CurrentVersion can be set without a circular dependency error.
        foreach (var family in context.Families.Include(family => family.Versions))
        {
            family.CurrentVersion = family.Versions.First();
        }

        context.SaveChanges();
    }

    /// <summary>
    /// Gives the "NCAR" user that owns the seeded families. An older database
    /// calls this user "seed", so the method renames it. The caller saves a
    /// new user with the family.
    /// </summary>
    internal static User FindOrCreateOwner(ChemistryDbContext context)
    {
        var owner = context.Users.FirstOrDefault(u => u.Username == "NCAR")
            ?? context.Users.FirstOrDefault(u => u.Username == "seed")
            ?? new User { Id = Guid.NewGuid(), Username = "NCAR", FirstName = "NCAR", Role = Role.Admin };
        if (owner.Username == "seed")
        {
            owner.Username = "NCAR";
            owner.FirstName = "NCAR";
        }
        return owner;
    }

    // Builds a whole Family graph wired by navigation properties. A single
    // SaveChanges cascade-inserts species, phases, reactions (with their
    // reactants/products/attributes) and the mechanism join rows.
    internal static Family BuildFamily(SeedFamily seedFamily, User owner, Guid? familyId = null)
    {
        var version = new FamilyVersion
        {
            Id = Guid.NewGuid(),
        };

        var family = new Family
        {
            Id = familyId ?? Guid.NewGuid(),
            Name = seedFamily.Name,
            Owner = owner,
            IsPublic = true,
        };

        version.Family = family;
        version.FamilyId = family.Id;
        family.Versions.Add(version);

        var speciesByName = new Dictionary<string, Species>();
        foreach (var seedSpecies in seedFamily.Species)
        {
            var species = new Species
            {
                Id = Guid.NewGuid(),
                Name = seedSpecies.Name,
                MolecularWeight = seedSpecies.MolecularWeight,
                AbsoluteTolerance = seedSpecies.AbsoluteTolerance,
                ConstantConcentration = seedSpecies.ConstantConcentration,
                ConstantMixingRatio = seedSpecies.ConstantMixingRatio,
                IsThirdBody = seedSpecies.IsThirdBody,
                OtherProperties = seedSpecies.OtherProperties,
                FamilyVersion = version,
            };
            speciesByName[species.Name] = species;
            version.Species.Add(species);
        }

        var phaseByName = new Dictionary<string, Phase>();
        foreach (var seedPhase in seedFamily.Phases)
        {
            var phase = new Phase
            {
                Id = Guid.NewGuid(),
                Name = seedPhase.Name,
                OtherProperties = seedPhase.OtherProperties,
                FamilyVersion = version,
            };
            foreach (var speciesName in seedPhase.Species)
            {
                phase.PhaseSpecies.Add(new PhaseSpecies
                {
                    Species = speciesByName[speciesName],
                    DiffusionCoefficient = seedPhase.DiffusionCoefficients.TryGetValue(speciesName, out double coefficient)
                        ? coefficient
                        : null,
                    Density = seedPhase.Densities.TryGetValue(speciesName, out double density)
                        ? density
                        : null,
                });
            }
            phaseByName[phase.Name] = phase;
            version.Phases.Add(phase);
        }

        var sharedReactions = new Dictionary<string, Reaction>();
        foreach (var seedReaction in seedFamily.Reactions)
        {
            var reaction = BuildReaction(seedReaction, version, speciesByName, phaseByName);
            sharedReactions.Add(seedReaction.Id
                ?? throw new InvalidOperationException($"The shared reaction \"{seedReaction.Name}\" has no id."), reaction);
            version.Reactions.Add(reaction);
        }

        for (int i = 0; i < seedFamily.ReactionGroups.Count; i++)
        {
            var seedGroup = seedFamily.ReactionGroups[i];
            var group = new ReactionGroup
            {
                Id = Guid.NewGuid(),
                Name = seedGroup.Name,
                Description = seedGroup.Description,
                SortOrder = i,
                FamilyVersion = version,
            };
            foreach (var reactionId in seedGroup.ReactionIds)
            {
                sharedReactions[reactionId].ReactionGroup = group;
            }
            version.ReactionGroups.Add(group);
        }

        foreach (var seedMechanism in seedFamily.Mechanisms)
        {
            var mechanism = new Mechanism
            {
                Id = Guid.NewGuid(),
                Name = seedMechanism.Name,
                OtherProperties = seedMechanism.OtherProperties,
                Family = family,
                FamilyId = family.Id,
                FamilyVersion = version,
                FamilyVersionId = version.Id,
            };

            foreach (var speciesName in seedMechanism.Species)
            {
                mechanism.Species.Add(speciesByName[speciesName]);
            }
            foreach (var phaseName in seedMechanism.Phases)
            {
                mechanism.Phases.Add(phaseByName[phaseName]);
            }

            foreach (var seedReaction in seedMechanism.Reactions)
            {
                var reaction = BuildReaction(seedReaction, version, speciesByName, phaseByName);
                version.Reactions.Add(reaction);
                mechanism.Reactions.Add(reaction);
            }
            foreach (var reactionId in seedMechanism.ReactionIds)
            {
                mechanism.Reactions.Add(sharedReactions[reactionId]);
            }

            family.Mechanisms.Add(mechanism);
        }

        return family;
    }

    private static Reaction BuildReaction(
        SeedReaction seedReaction,
        FamilyVersion version,
        Dictionary<string, Species> speciesByName,
        Dictionary<string, Phase> phaseByName)
    {
        var reaction = new Reaction
        {
            Id = Guid.NewGuid(),
            Name = seedReaction.Name,
            ReactionType = seedReaction.Type,
            FamilyVersion = version,
            GasPhase = seedReaction.GasPhase is null ? null : phaseByName[seedReaction.GasPhase],
            GasPhaseSpecies = seedReaction.GasPhaseSpecies is null
                ? null
                : speciesByName[seedReaction.GasPhaseSpecies],
            // Exactly one of these is set, matching seedReaction.Type
            // (see the dedicated-table conversions tracked in #268).
            Arrhenius = seedReaction.Arrhenius?.ToEntity(),
            Tunneling = seedReaction.Tunneling?.ToEntity(),
            Troe = seedReaction.Troe?.ToEntity(),
            TernaryChemicalActivation = seedReaction.TernaryChemicalActivation?.ToEntity(),
            TernaryChemicalActivationJpl19 = seedReaction.TernaryChemicalActivationJpl19?.ToEntity(),
            Branched = seedReaction.Branched?.ToEntity(),
            TaylorSeries = seedReaction.TaylorSeries?.ToEntity(),
            Surface = seedReaction.Surface?.ToEntity(),
            Emission = seedReaction.Emission?.ToEntity(),
            FirstOrderLoss = seedReaction.FirstOrderLoss?.ToEntity(),
            Photolysis = seedReaction.Photolysis?.ToEntity(),
            UserDefined = seedReaction.UserDefined?.ToEntity(),
            OtherProperties = seedReaction.OtherProperties,
        };

        foreach (var reactant in seedReaction.Reactants)
        {
            reaction.Reactants.Add(new Reactant
            {
                Species = speciesByName[reactant.Name],
                Coefficient = reactant.Coefficient,
            });
        }
        foreach (var product in seedReaction.Products)
        {
            reaction.Products.Add(new Product
            {
                Species = speciesByName[product.Name],
                Coefficient = product.Coefficient,
                Branch = product.Branch,
            });
        }
        return reaction;
    }
}
