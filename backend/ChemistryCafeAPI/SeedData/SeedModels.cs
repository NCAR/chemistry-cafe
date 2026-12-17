using System.Text.Json;
using ChemistryCafeAPI.Models.Dto;

namespace ChemistryCafeAPI.SeedData;

// Plain shapes that mirror SeedData/seed.json (produced by generate-seed.mjs).
// Deserialized case-insensitively, so PascalCase members match the camelCase keys.

public class SeedRoot
{
    public List<SeedFamily> Families { get; set; } = new();
}

public class SeedFamily
{
    public string Name { get; set; } = null!;
    public List<SeedSpecies> Species { get; set; } = new();
    public List<SeedPhase> Phases { get; set; } = new();
    // Reactions that the mechanisms share. A mechanism lists their ids in
    // ReactionIds. The JPL seed uses this list.
    public List<SeedReaction> Reactions { get; set; } = new();
    // Groups of the shared reactions, in the order of the list.
    public List<SeedReactionGroup> ReactionGroups { get; set; } = new();
    public List<SeedMechanism> Mechanisms { get; set; } = new();
}

public class SeedReactionGroup
{
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    // Ids of reactions in SeedFamily.Reactions. A reaction is in one group at most.
    public List<string> ReactionIds { get; set; } = new();
}

public class SeedSpecies
{
    public string Name { get; set; } = null!;
    public double? MolecularWeight { get; set; }
    public double? AbsoluteTolerance { get; set; }
    public double? ConstantConcentration { get; set; }
    public double? ConstantMixingRatio { get; set; }
    public bool? IsThirdBody { get; set; }
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }
}

public class SeedPhase
{
    public string Name { get; set; } = null!;
    public List<string> Species { get; set; } = new();
    // Diffusion coefficient [m2 s-1] of each member species, by species name
    public Dictionary<string, double> DiffusionCoefficients { get; set; } = new();
    // Density [kg m-3] of each member species, by species name
    public Dictionary<string, double> Densities { get; set; } = new();
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }
}

public class SeedMechanism
{
    public string Name { get; set; } = null!;
    public List<string> Species { get; set; } = new();
    public List<string> Phases { get; set; } = new();
    public List<SeedReaction> Reactions { get; set; } = new();
    // Ids of reactions in SeedFamily.Reactions.
    public List<string> ReactionIds { get; set; } = new();
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }
}

public class SeedReaction
{
    // Set only for a reaction in SeedFamily.Reactions.
    public string? Id { get; set; }
    public string Name { get; set; } = null!;
    public string Type { get; set; } = null!;
    public List<SeedComponent> Reactants { get; set; } = new();
    public List<SeedComponent> Products { get; set; } = new();
    public string? GasPhase { get; set; }
    public string? GasPhaseSpecies { get; set; }

    // Exactly one of these is populated, matching Type.
    public ArrheniusParametersDto? Arrhenius { get; set; }
    public TunnelingParametersDto? Tunneling { get; set; }
    public TroeParametersDto? Troe { get; set; }
    public TernaryChemicalActivationParametersDto? TernaryChemicalActivation { get; set; }
    public TernaryChemicalActivationJpl19ParametersDto? TernaryChemicalActivationJpl19 { get; set; }
    public BranchedParametersDto? Branched { get; set; }
    public TaylorSeriesParametersDto? TaylorSeries { get; set; }
    public SurfaceParametersDto? Surface { get; set; }
    public EmissionParametersDto? Emission { get; set; }
    public FirstOrderLossParametersDto? FirstOrderLoss { get; set; }
    public PhotolysisParametersDto? Photolysis { get; set; }
    public UserDefinedParametersDto? UserDefined { get; set; }
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }
}

public class SeedComponent
{
    public string Name { get; set; } = null!;
    public double Coefficient { get; set; } = 1;
    public string? Branch { get; set; }
}
