using System.Text.Json;

namespace ChemistryCafeAPI.Models.Dto;

/// <summary>
/// Data transfer object for the SpeciesGroup model. The members are a list of
/// species ids.
/// </summary>
public class SpeciesGroupDto
{
    public Guid Id { get; set; }
    public Guid? SourceObjectId { get; set; }
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    public int? SortOrder { get; set; }
    public List<Guid> SpeciesIds { get; set; } = new();
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }
}

/// <summary>
/// Data transfer object for the ReactionGroup model. A reaction refers to its
/// group with ReactionDto.ReactionGroupId.
/// </summary>
public class ReactionGroupDto
{
    public Guid Id { get; set; }
    public Guid? SourceObjectId { get; set; }
    public string Name { get; set; } = null!;
    public string? Description { get; set; }
    public int? SortOrder { get; set; }
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }
}
