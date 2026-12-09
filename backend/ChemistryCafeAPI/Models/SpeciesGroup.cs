using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json;
using System.Text.Json.Serialization;
using ChemistryCafeAPI.Models.Dto;
using ChemistryCafeAPI.Models.Mappers;

namespace ChemistryCafeAPI.Models;

/// <summary>
/// A named group of species in a family, for example "VOC" or "RO2". A species
/// can be in more than one group. A group has no effect on a mechanism.
/// </summary>
[Table("SpeciesGroups")]
public class SpeciesGroup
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

    // The join rows for the species in this group
    [JsonIgnore]
    public ICollection<SpeciesGroupMember> Members { get; set; } = new List<SpeciesGroupMember>();

    /// <summary>
    /// Determines whether this group differs from the given DTO.
    /// </summary>
    public bool IsDifferent(SpeciesGroupDto other)
    {
        return (Name ?? "") != (other.Name ?? "")
            || (Description ?? "") != (other.Description ?? "")
            || SortOrder != other.SortOrder
            || OtherProperties.IsDifferentFrom(other.OtherProperties)
            || !Members.Select(m => m.SpeciesId).ToHashSet().SetEquals(other.SpeciesIds);
    }

    /// <summary>
    /// Updates this group in place from the given DTO. The method adds and
    /// removes join rows so that the members match the DTO.
    /// </summary>
    public void UpdateFrom(SpeciesGroupDto other, ICollection<Species> familySpecies, Action<SpeciesGroupMember> removeOrphan)
    {
        Name = other.Name;
        Description = other.Description;
        SortOrder = other.SortOrder;
        OtherProperties = other.OtherProperties;

        var toRemove = Members
            .Where(m => !other.SpeciesIds.Contains(m.SpeciesId))
            .ToList();
        foreach (var member in toRemove)
        {
            Members.Remove(member);
            removeOrphan(member);
        }

        foreach (Guid sid in other.SpeciesIds.Distinct())
        {
            if (Members.Any(m => m.SpeciesId == sid))
            {
                continue;
            }
            var species = familySpecies.Single(s => s.Id == sid);
            Members.Add(new SpeciesGroupMember { SpeciesId = sid, Species = species });
        }
    }

    /// <summary>
    /// Creates a deep copy of this group for a new family version snapshot.
    /// </summary>
    public SpeciesGroup Clone(FamilyVersion targetVersion, IReadOnlyDictionary<Guid, Species> speciesMap)
    {
        var clonedGroup = new SpeciesGroup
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

        clonedGroup.Members = Members
            .Where(m => speciesMap.ContainsKey(m.SpeciesId))
            .Select(m => new SpeciesGroupMember
            {
                SpeciesGroupId = clonedGroup.Id,
                SpeciesGroup = clonedGroup,
                SpeciesId = speciesMap[m.SpeciesId].Id,
                Species = speciesMap[m.SpeciesId],
            })
            .ToList();

        return clonedGroup;
    }
}

/// <summary>
/// Joins a species group and a species.
/// </summary>
[Table("SpeciesGroupMembers")]
public class SpeciesGroupMember
{
    public Guid SpeciesGroupId { get; set; }
    [JsonIgnore]
    public SpeciesGroup SpeciesGroup { get; set; } = null!;

    public Guid SpeciesId { get; set; }
    [JsonIgnore]
    public Species Species { get; set; } = null!;
}
