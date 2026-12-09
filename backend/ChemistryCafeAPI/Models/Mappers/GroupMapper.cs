using ChemistryCafeAPI.Models.Dto;

namespace ChemistryCafeAPI.Models.Mappers;

public static class GroupMapper
{
    public static SpeciesGroupDto ToDto(this SpeciesGroup group)
    {
        return new SpeciesGroupDto
        {
            Id = group.Id,
            SourceObjectId = group.SourceObjectId,
            Name = group.Name,
            Description = group.Description,
            SortOrder = group.SortOrder,
            SpeciesIds = group.Members.Select(m => m.SpeciesId).ToList(),
            OtherProperties = group.OtherProperties,
        };
    }

    /// <summary>
    /// Maps the scalar fields to a SpeciesGroup entity. The members are
    /// resolved against the family during the family save.
    /// </summary>
    public static SpeciesGroup ToEntity(this SpeciesGroupDto groupDto)
    {
        return new SpeciesGroup
        {
            Id = groupDto.Id,
            SourceObjectId = groupDto.SourceObjectId,
            Name = groupDto.Name,
            Description = groupDto.Description,
            SortOrder = groupDto.SortOrder,
            OtherProperties = groupDto.OtherProperties,
        };
    }

    public static ReactionGroupDto ToDto(this ReactionGroup group)
    {
        return new ReactionGroupDto
        {
            Id = group.Id,
            SourceObjectId = group.SourceObjectId,
            Name = group.Name,
            Description = group.Description,
            SortOrder = group.SortOrder,
            OtherProperties = group.OtherProperties,
        };
    }

    public static ReactionGroup ToEntity(this ReactionGroupDto groupDto)
    {
        return new ReactionGroup
        {
            Id = groupDto.Id,
            SourceObjectId = groupDto.SourceObjectId,
            Name = groupDto.Name,
            Description = groupDto.Description,
            SortOrder = groupDto.SortOrder,
            OtherProperties = groupDto.OtherProperties,
        };
    }
}
