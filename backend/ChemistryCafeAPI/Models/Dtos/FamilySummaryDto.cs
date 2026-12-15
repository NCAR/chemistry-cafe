namespace ChemistryCafeAPI.Models.Dto;

/// <summary>
/// The small form of a family that the browse page uses. It has the
/// metadata, the mechanisms, and the text that the browse search looks at.
/// It does not have the rate parameters, the reactants and products, or the
/// phases, so it is much smaller than <see cref="FamilyDto"/>.
/// </summary>
public class FamilySummaryDto
{
    public Guid Id { get; set; }
    public OwnerDto? Owner { get; set; }
    public List<Guid> ContributorIds { get; set; } = new();
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    public bool IsPublic { get; set; }
    public Guid? CurrentVersionId { get; set; }
    public List<MechanismSummaryDto> Mechanisms { get; set; } = new();

    /// <summary>The species of the current version, for the search.</summary>
    public List<SpeciesSummaryDto> Species { get; set; } = new();

    /// <summary>The reactions of the current version, for the search.</summary>
    public List<ReactionSummaryDto> Reactions { get; set; } = new();
}

/// <summary>
/// A mechanism of the current version. The verified fields use the same rule
/// as <see cref="FamilyDto"/>.
/// </summary>
public class MechanismSummaryDto
{
    public Guid Id { get; set; }
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    public int ReactionCount { get; set; }
    public bool Verified { get; set; }
    public DateTime? VerifiedDate { get; set; }
    public string? VerifiedBy { get; set; }

    /// <summary>The number of verified versions that are not archived.</summary>
    public int VerifiedVersionCount { get; set; }

    /// <summary>The date of the newest verified version that is not archived.</summary>
    public DateTime? LastVerifiedDate { get; set; }
}

public class SpeciesSummaryDto
{
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
}

public class ReactionSummaryDto
{
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    public string ReactionType { get; set; } = null!;
}
