using System.Globalization;
using System.Text.Json;
using ChemistryCafeAPI.Models;

namespace ChemistryCafeAPI.SeedData.Legacy;

/// <summary>
/// Builds the species, the gas phase, the groups, and the reactions of one
/// family version from the old rows. The import uses one builder for the
/// current version and one builder for each tag snapshot.
/// </summary>
public class VersionBuilder
{
    // Converts (cm3 molecule-1) to (m3 mol-1): 1e-6 m3/cm3 times the Avogadro constant.
    private const double MoleculeToSi = 1e-6 * 6.02214076e23;

    private readonly OldCafeData _data;
    private readonly Dictionary<string, OldMolecule> _moleculesByName;
    private readonly Dictionary<string, Species> _species = new();
    private readonly Dictionary<string, ReactionGroup> _reactionGroupsByName = new();
    private readonly Dictionary<string, OldGroup> _oldReactionGroups;
    private readonly Dictionary<string, Reaction> _reactions = new();

    public FamilyVersion Version { get; }
    public Phase GasPhase { get; }

    /// <summary>The names of species that the old reactions use but that are not in the molecules table.</summary>
    public HashSet<string> MissingSpecies { get; } = new();

    public VersionBuilder(OldCafeData data, FamilyVersion version, DateTime timestamp)
    {
        _data = data;
        _moleculesByName = data.Molecules.ToDictionary(m => m.Name);
        _oldReactionGroups = data.ReactionGroups.ToDictionary(g => g.Key);
        Version = version;
        GasPhase = new Phase
        {
            Id = Guid.NewGuid(),
            Name = "gas",
            CreatedDate = timestamp,
            UpdatedDate = timestamp,
            FamilyVersionId = version.Id,
            FamilyVersion = version,
        };
        version.Phases.Add(GasPhase);
    }

    public IReadOnlyDictionary<string, Reaction> Reactions => _reactions;

    public Species? SpeciesOfMolecule(int moleculeId)
    {
        OldMolecule? molecule = _data.Molecules.FirstOrDefault(m => m.Id == moleculeId);
        return molecule == null ? null : EnsureSpecies(molecule.Name);
    }

    /// <summary>
    /// Gives the species with the given name. The method adds the species to
    /// the version and to the gas phase the first time.
    /// </summary>
    public Species EnsureSpecies(string name)
    {
        if (_species.TryGetValue(name, out var existing))
        {
            return existing;
        }

        var properties = new Dictionary<string, object>();
        var species = new Species
        {
            Id = Guid.NewGuid(),
            Name = name,
            CreatedDate = Version.CreatedDate,
            UpdatedDate = Version.CreatedDate,
            FamilyVersionId = Version.Id,
            FamilyVersion = Version,
            IsThirdBody = name == "M" ? true : null,
        };

        if (_moleculesByName.TryGetValue(name, out var molecule))
        {
            species.Description = string.IsNullOrWhiteSpace(molecule.Description) ? null : molecule.Description.Trim();
            // The old app stores the molecular weight in g mol-1. The new app uses kg mol-1.
            if (double.TryParse(molecule.MolecularWeight, NumberStyles.Float, CultureInfo.InvariantCulture, out double weight))
            {
                species.MolecularWeight = weight / 1000.0;
            }
            else if (!string.IsNullOrWhiteSpace(molecule.MolecularWeight))
            {
                molecule.CamChem["molecular_weight"] = molecule.MolecularWeight.Trim();
            }
            if (!string.IsNullOrWhiteSpace(molecule.Formula))
            {
                properties["formula"] = molecule.Formula.Trim();
            }
            if (molecule.CamChem.Count > 0)
            {
                properties["cam_chem"] = molecule.CamChem;
            }
            if (molecule.HenrysLaw.Count > 0)
            {
                properties["henrys_law"] = molecule.HenrysLaw;
            }
            properties["oldcafe_id"] = molecule.Id;
        }
        else
        {
            // A reaction uses a name that the molecules table does not have.
            MissingSpecies.Add(name);
            properties["not_in_molecules"] = true;
        }

        species.OtherProperties = ToJson(properties);
        _species[name] = species;
        Version.Species.Add(species);
        GasPhase.PhaseSpecies.Add(new PhaseSpecies { Phase = GasPhase, Species = species });
        return species;
    }

    /// <summary>
    /// Adds one old reaction row to the version and gives the new reaction.
    /// </summary>
    public Reaction AddReaction(OldReaction old, bool obsolete, Guid? sourceObjectId)
    {
        if (_reactions.TryGetValue(old.Key, out var existing))
        {
            return existing;
        }

        var properties = new Dictionary<string, object> { ["oldcafe_id"] = old.Key };
        var camChem = new Dictionary<string, object>();
        var wrfChem = new Dictionary<string, object>();
        if (obsolete)
        {
            properties["obsolete"] = true;
        }

        var reaction = new Reaction
        {
            Id = Guid.NewGuid(),
            SourceObjectId = sourceObjectId,
            Name = old.Label,
            CreatedDate = Version.CreatedDate,
            UpdatedDate = Version.CreatedDate,
            FamilyVersionId = Version.Id,
            FamilyVersion = Version,
            GasPhase = GasPhase,
            GasPhaseId = GasPhase.Id,
        };

        double?[] r = old.Rates;
        List<string> reactantNames = old.Reactants;
        List<OldProduct> products = old.Products;

        if (old.IsPhotolysis)
        {
            reaction.ReactionType = "PHOTOLYSIS";
            reaction.Photolysis = new PhotolysisParameters { ScalingFactor = old.TuvCoefficient ?? 1.0 };
            camChem["rate"] = old.PhotolysisRate ?? old.Label;
            if (old.TuvLabel != null)
            {
                properties["tuvx"] = new Dictionary<string, object> { ["label"] = old.TuvLabel };
            }
            if (old.WrfPhotoRate != null)
            {
                wrfChem["photo_rate"] = old.WrfPhotoRate;
                if (old.WrfPhotoCoefficient != null)
                {
                    wrfChem["photo_rate_coefficient"] = old.WrfPhotoCoefficient;
                }
            }
        }
        else if (r.All(v => v != null))
        {
            // The old Troe form is k0 = r1 (300/T)^r2, kinf = r3 (300/T)^r4, Fc = r5.
            // The new Troe type includes [M], so M is not a reactant or a product.
            reaction.ReactionType = "TROE";
            reactantNames = reactantNames.Where(n => n != "M").ToList();
            products = products.Where(p => p.Name != "M").ToList();
            int order = reactantNames.Count;
            reaction.Troe = new TroeParameters
            {
                K0A = r[0] * Math.Pow(MoleculeToSi, order),
                K0B = -r[1],
                K0C = 0,
                KinfA = r[2] * Math.Pow(MoleculeToSi, order - 1),
                KinfB = -r[3],
                KinfC = 0,
                Fc = r[4],
                N = 1,
            };
        }
        else if (r[0] != null && r[2] == null && r[3] == null && r[4] == null)
        {
            // The old Arrhenius form is k = r1 exp(r2 / T).
            reaction.ReactionType = "ARRHENIUS";
            int order = reactantNames.Count;
            reaction.Arrhenius = new ArrheniusParameters
            {
                A = r[0] * Math.Pow(MoleculeToSi, order - 1),
                B = 0,
                C = r[1] ?? 0,
                D = 300,
                E = 0,
            };
        }
        else
        {
            // A CAM-chem user rate (usr_*), or a parameter set that has no new type.
            reaction.ReactionType = "USER_DEFINED";
            reaction.UserDefined = new UserDefinedParameters { ScalingFactor = 1.0 };
            if (r.Any(v => v != null))
            {
                camChem["rate_parameters"] = r;
            }
        }

        if (!string.IsNullOrWhiteSpace(old.Cph))
        {
            camChem["cph"] = double.Parse(old.Cph, CultureInfo.InvariantCulture);
        }
        if (old.WrfCustomRate != null)
        {
            wrfChem["custom_rate"] = old.WrfCustomRate;
            // The Fortran function that the KPP .def file needs for this rate.
            if (!string.IsNullOrWhiteSpace(old.WrfCustomRateCode))
            {
                wrfChem["custom_rate_code"] = old.WrfCustomRateCode.Replace("\r\n", "\n").TrimEnd();
            }
        }
        if (_data.ReactionRdiags.TryGetValue(old.Key, out var rdiags))
        {
            camChem["rdiags"] = rdiags;
        }
        if (_data.ReactionReferences.TryGetValue(old.Key, out var references))
        {
            properties["references"] = references;
        }
        if (_data.ReactionComments.TryGetValue(old.Key, out var comments))
        {
            properties["comments"] = comments;
        }
        if (camChem.Count > 0)
        {
            properties["cam_chem"] = camChem;
        }
        if (wrfChem.Count > 0)
        {
            properties["wrf_chem"] = wrfChem;
        }
        reaction.OtherProperties = ToJson(properties);

        // The old app lists a reactant one time for each molecule.
        foreach (var group in reactantNames.GroupBy(n => n))
        {
            Species species = EnsureSpecies(group.Key);
            reaction.Reactants.Add(new Reactant
            {
                ReactionId = reaction.Id,
                SpeciesId = species.Id,
                Species = species,
                Coefficient = group.Count(),
            });
        }
        foreach (var group in products.GroupBy(p => p.Name))
        {
            Species species = EnsureSpecies(group.Key);
            reaction.Products.Add(new Product
            {
                ReactionId = reaction.Id,
                SpeciesId = species.Id,
                Species = species,
                Coefficient = group.Sum(p => p.Coefficient),
            });
        }

        if (old.GroupKey != null && _oldReactionGroups.TryGetValue(old.GroupKey, out var oldGroup))
        {
            reaction.ReactionGroup = EnsureReactionGroup(oldGroup);
        }

        _reactions[old.Key] = reaction;
        Version.Reactions.Add(reaction);
        return reaction;
    }

    /// <summary>
    /// Gives the reaction group for an old group. A reaction group and a
    /// photolysis group with the same name become one group.
    /// </summary>
    public ReactionGroup EnsureReactionGroup(OldGroup old)
    {
        string name = string.IsNullOrWhiteSpace(old.Name) ? $"Group {old.Key}" : old.Name;
        if (_reactionGroupsByName.TryGetValue(name, out var existing))
        {
            return existing;
        }
        var group = new ReactionGroup
        {
            Id = Guid.NewGuid(),
            Name = name,
            Description = old.Description,
            SortOrder = old.Ordering,
            CreatedDate = Version.CreatedDate,
            UpdatedDate = Version.CreatedDate,
            FamilyVersionId = Version.Id,
            FamilyVersion = Version,
        };
        _reactionGroupsByName[name] = group;
        Version.ReactionGroups.Add(group);
        return group;
    }

    /// <summary>
    /// Adds a species group for each old family. A group has only the
    /// members that are species of this version.
    /// </summary>
    public void AddSpeciesGroups()
    {
        var moleculesById = _data.Molecules.ToDictionary(m => m.Id);
        foreach (OldGroup old in _data.SpeciesGroups)
        {
            var group = new SpeciesGroup
            {
                Id = Guid.NewGuid(),
                Name = old.Name,
                Description = string.IsNullOrWhiteSpace(old.Description) ? null : old.Description.Trim(),
                SortOrder = old.Ordering,
                CreatedDate = Version.CreatedDate,
                UpdatedDate = Version.CreatedDate,
                FamilyVersionId = Version.Id,
                FamilyVersion = Version,
            };
            foreach (int moleculeId in _data.SpeciesGroupMembers.GetValueOrDefault(old.Key) ?? new())
            {
                if (moleculesById.TryGetValue(moleculeId, out var molecule)
                    && _species.TryGetValue(molecule.Name, out var species)
                    && group.Members.All(m => m.Species != species))
                {
                    group.Members.Add(new SpeciesGroupMember { SpeciesGroup = group, Species = species });
                }
            }
            Version.SpeciesGroups.Add(group);
        }
    }

    /// <summary>
    /// Builds a mechanism that holds the given reactions, every species that
    /// they use, the given extra species, and the gas phase.
    /// </summary>
    public Mechanism BuildMechanism(string name, Family? family, Guid familyId, IEnumerable<Reaction> reactions,
        IEnumerable<int> extraMoleculeIds, Dictionary<string, object> properties, DateTime timestamp)
    {
        var reactionList = reactions.ToList();
        var species = new HashSet<Species>();
        foreach (Reaction reaction in reactionList)
        {
            species.UnionWith(reaction.Reactants.Select(x => x.Species!));
            species.UnionWith(reaction.Products.Select(x => x.Species!));
        }
        foreach (int moleculeId in extraMoleculeIds)
        {
            Species? extra = SpeciesOfMolecule(moleculeId);
            if (extra != null)
            {
                species.Add(extra);
            }
        }

        var mechanism = new Mechanism
        {
            Id = Guid.NewGuid(),
            Name = name,
            CreatedDate = timestamp,
            UpdatedDate = timestamp,
            FamilyId = familyId,
            FamilyVersionId = Version.Id,
            FamilyVersion = Version,
            OtherProperties = properties.Count > 0 ? ToJson(properties) : null,
            Reactions = reactionList,
            Species = species.OrderBy(s => s.Name, StringComparer.Ordinal).ToList(),
            Phases = new List<Phase> { GasPhase },
        };
        if (family != null)
        {
            mechanism.Family = family;
        }
        return mechanism;
    }

    public static Dictionary<string, JsonElement> ToJson(Dictionary<string, object> properties) =>
        properties.ToDictionary(p => p.Key, p => JsonSerializer.SerializeToElement(p.Value));
}
