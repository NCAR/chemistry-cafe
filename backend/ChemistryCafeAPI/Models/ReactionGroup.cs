using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;
using System.Text.Json.Serialization;
using ChemistryCafeAPI.Models.Dto;
using ChemistryCafeAPI.Models.Mappers;

namespace ChemistryCafeAPI.Models;

/// <summary>
/// A named group of reactions in a family, for example "odd-oxygen" or "C5".
/// A reaction is in one group or in no group. A group has no effect on a
/// mechanism.
/// </summary>
[Table("ReactionGroups")]
public class ReactionGroup
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? SourceObjectId { get; set; }
    public DateTime CreatedDate { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedDate { get; set; } = DateTime.UtcNow;
    public string Name { get; set; } = null!;
    public string? Description { get; set; }

    // The position of the group in a list. A lower value comes first.
    public int? SortOrder { get; set; }

    [Column(TypeName = "json")]
    public Dictionary<string, JsonElement>? OtherProperties { get; set; }

    // FamilyVersion this group is a part of
    [ForeignKey("FamilyVersion")]
    public Guid FamilyVersionId { get; set; }
    [JsonIgnore]
    public FamilyVersion FamilyVersion { get; set; } = null!;

    // The reactions in this group
    [JsonIgnore]
    public ICollection<Reaction> Reactions { get; set; } = new List<Reaction>();

    /// <summary>
    /// Determines whether this group differs from the given DTO.
    /// </summary>
    public bool IsDifferent(ReactionGroupDto other)
    {
        return (Name ?? "") != (other.Name ?? "")
            || (Description ?? "") != (other.Description ?? "")
            || SortOrder != other.SortOrder
            || OtherProperties.IsDifferentFrom(other.OtherProperties);
    }

    /// <summary>
    /// Updates this group in place from the given DTO.
    /// </summary>
    public void UpdateFrom(ReactionGroupDto other)
    {
        Name = other.Name;
        Description = other.Description;
        SortOrder = other.SortOrder;
        OtherProperties = other.OtherProperties;
    }

    /// <summary>
    /// Creates a copy of this group for a new family version snapshot.
    /// </summary>
    public ReactionGroup Clone(FamilyVersion targetVersion)
    {
        return new ReactionGroup
        {
            Id = Guid.NewGuid(),
            SourceObjectId = Id,
            FamilyVersionId = targetVersion.Id,
            FamilyVersion = targetVersion,
            Name = Name,
            Description = Description,
            SortOrder = SortOrder,
            OtherProperties = OtherProperties.CloneDictionary(),
        };
    }
}
