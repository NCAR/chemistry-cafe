using Microsoft.EntityFrameworkCore;

namespace ChemistryCafeAPI.Models;

/// <summary>
/// Reusable EF Core query extensions for loading Family and FamilyVersion graphs.
/// </summary>
public static class FamilyQueryExtensions
{
    /// <summary>
    /// Includes Owner, Contributors, and VerifiedVersions with their Verifier, DeprecatedBy, and ArchivedBy users.
    /// </summary>
    public static IQueryable<Family> IncludeMetadataAndVerifiedVersions(this IQueryable<Family> query)
    {
        return query
            .AsSplitQuery()
            .Include(f => f.Owner)
            .Include(f => f.Contributors)
            .Include(f => f.VerifiedVersions)
                .ThenInclude(v => v.Verifier)
            .Include(f => f.VerifiedVersions)
                .ThenInclude(v => v.DeprecatedBy)
            .Include(f => f.VerifiedVersions)
                .ThenInclude(v => v.ArchivedBy);
    }

    /// <summary>
    /// Includes CurrentVersion (with Species, Phases, PhaseSpecies, species and reaction groups, Reactions, Reactants, Products, and all 11 rate parameter tables)
    /// as well as the Mechanisms of the current version (with Species, Reactions, and Phases).
    /// </summary>
    /// <param name="withMechanismMembers">
    /// When false, the mechanisms come without their Species and Reactions. A
    /// query that does not track loads a full copy of each member row for each
    /// mechanism, so a read-only query sets this to false and then calls
    /// <see cref="AttachMechanismMembersAsync"/>, which reads only the ids.
    /// </param>
    public static IQueryable<Family> IncludeFullCurrentVersion(this IQueryable<Family> query, bool withMechanismMembers = true)
    {
        query = query
            .AsSplitQuery()
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Species)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Reactants)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Products)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Arrhenius)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Tunneling)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Troe)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.TernaryChemicalActivation)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.TernaryChemicalActivationJpl19)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Branched)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.TaylorSeries)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Surface)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Emission)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.FirstOrderLoss)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.Photolysis)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Reactions)
                .ThenInclude(r => r.UserDefined)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Phases)
                .ThenInclude(p => p.Species)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.Phases)
                .ThenInclude(p => p.PhaseSpecies)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.SpeciesGroups)
                .ThenInclude(g => g.Members)
            .Include(f => f.CurrentVersion)
                .ThenInclude(v => v.ReactionGroups)
            // Only the mechanisms of the current version. A verified mechanism
            // uses a frozen version, and each frozen version has its own copy
            // of the species and reactions. A family with many verified
            // versions would load all of those copies.
            .Include(f => f.Mechanisms.Where(m => m.FamilyVersion!.Family.CurrentVersionId == m.FamilyVersionId))
                .ThenInclude(m => m.Phases);

        if (withMechanismMembers)
        {
            query = query
                .Include(f => f.Mechanisms.Where(m => m.FamilyVersion!.Family.CurrentVersionId == m.FamilyVersionId))
                    .ThenInclude(m => m.Species)
                .Include(f => f.Mechanisms.Where(m => m.FamilyVersion!.Family.CurrentVersionId == m.FamilyVersionId))
                    .ThenInclude(m => m.Reactions);
        }

        return query;
    }

    /// <summary>
    /// Fills the Species and Reactions of the mechanisms of families that were
    /// loaded with <c>IncludeFullCurrentVersion(withMechanismMembers: false)</c>.
    /// It reads only the ids from the join tables, and it uses the species and
    /// reactions of the current version that are already loaded. Only for
    /// families that EF does not track.
    /// </summary>
    public static async Task AttachMechanismMembersAsync(this ChemistryDbContext context, IEnumerable<Family> families)
    {
        var mechanisms = families.SelectMany(f => f.Mechanisms).ToList();
        if (mechanisms.Count == 0)
        {
            return;
        }
        var mechanismIds = mechanisms.Select(m => m.Id).ToList();

        var speciesLinks = (await context.Set<MechanismSpecies>()
            .Where(l => mechanismIds.Contains(l.MechanismId))
            .Select(l => new { l.MechanismId, l.SpeciesId })
            .ToListAsync())
            .ToLookup(l => l.MechanismId, l => l.SpeciesId);
        var reactionLinks = (await context.Set<MechanismReaction>()
            .Where(l => mechanismIds.Contains(l.MechanismId))
            .Select(l => new { l.MechanismId, l.ReactionId })
            .ToListAsync())
            .ToLookup(l => l.MechanismId, l => l.ReactionId);

        foreach (var family in families)
        {
            var speciesById = family.Species.ToDictionary(s => s.Id);
            var reactionsById = family.Reactions.ToDictionary(r => r.Id);
            foreach (var mechanism in family.Mechanisms)
            {
                // A member that is not in the current version still keeps its
                // id, as the full include did.
                mechanism.Species = speciesLinks[mechanism.Id]
                    .Select(id => speciesById.GetValueOrDefault(id) ?? new Species { Id = id })
                    .ToList();
                mechanism.Reactions = reactionLinks[mechanism.Id]
                    .Select(id => reactionsById.GetValueOrDefault(id) ?? new Reaction { Id = id })
                    .ToList();
            }
        }
    }

    /// <summary>
    /// Includes all Species, Phases (with Species and PhaseSpecies), species groups (with members), reaction groups, and Reactions (with Reactants, Products, and all 11 rate parameter tables)
    /// for a FamilyVersion query.
    /// </summary>
    public static IQueryable<FamilyVersion> IncludeFullVersionGraph(this IQueryable<FamilyVersion> query)
    {
        return query
            .AsSplitQuery()
            .Include(v => v.Species)
            .Include(v => v.Phases)
                .ThenInclude(p => p.Species)
            .Include(v => v.Phases)
                .ThenInclude(p => p.PhaseSpecies)
            .Include(v => v.SpeciesGroups)
                .ThenInclude(g => g.Members)
            .Include(v => v.ReactionGroups)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Reactants)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Products)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Arrhenius)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Tunneling)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Troe)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.TernaryChemicalActivation)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.TernaryChemicalActivationJpl19)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Branched)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.TaylorSeries)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Surface)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Emission)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.FirstOrderLoss)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.Photolysis)
            .Include(v => v.Reactions)
                .ThenInclude(r => r.UserDefined);
    }
}

