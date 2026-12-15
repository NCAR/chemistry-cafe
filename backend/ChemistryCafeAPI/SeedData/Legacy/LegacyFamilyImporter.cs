using System.Security.Cryptography;
using System.Text;
using ChemistryCafeAPI.Models;
using Microsoft.EntityFrameworkCore;

namespace ChemistryCafeAPI.SeedData.Legacy;

/// <summary>The choices of one import of the old Chemistry Cafe data.</summary>
public sealed record LegacyImportOptions
{
    public string FamilyName { get; init; } = LegacyFamilyImporter.DefaultFamilyName;

    /// <summary>The username of the owner. The user must exist.</summary>
    public string OwnerName { get; init; } = "NCAR";

    public bool IsPublic { get; init; }

    /// <summary>Writes only the current version, without a verified version for each tag.</summary>
    public bool SkipTags { get; init; }
}

/// <summary>
/// Imports the old Chemistry Cafe data (git tag v1.0.0) as one family. A
/// second import with the same family name replaces the first one. See
/// backend/OldCafeImport/README.md for the rules.
/// </summary>
public static class LegacyFamilyImporter
{
    public const string DefaultFamilyName = "Legacy Chemistry Cafe";

    /// <summary>The same name always gives the same family id.</summary>
    public static Guid FamilyIdFor(string familyName) =>
        new(MD5.HashData(Encoding.UTF8.GetBytes("old-chemistry-cafe:" + familyName)));

    /// <summary>The tags that the import writes: the tags of the branches that are not deprecated.</summary>
    public static List<OldTag> ImportedTags(OldCafeData data)
    {
        var liveBranchIds = data.Branches.Where(b => !b.Deprecated).Select(b => b.Id).ToHashSet();
        return data.Tags.Where(t => liveBranchIds.Contains(t.BranchId)).ToList();
    }

    public static async Task RunAsync(
        DbContextOptions<ChemistryDbContext> options,
        OldCafeData data,
        LegacyImportOptions importOptions,
        Action<string> log)
    {
        string familyName = importOptions.FamilyName;
        string ownerName = importOptions.OwnerName;
        bool isPublic = importOptions.IsPublic;
        bool skipTags = importOptions.SkipTags;
        Guid familyId = FamilyIdFor(familyName);

        // The earlier import has more than a million rows. One cascade delete of the
        // family takes too long, so the script deletes one version at a time.
        await using (var context = new ChemistryDbContext(options))
        {
            // One version of the earlier import can have more than 100,000 rows.
            if (context.Database.IsRelational())
            {
                context.Database.SetCommandTimeout(TimeSpan.FromMinutes(10));
            }
            if (await context.Families.AnyAsync(f => f.Id == familyId))
            {
                await context.Families.Where(f => f.Id == familyId)
                    .ExecuteUpdateAsync(s => s.SetProperty(f => f.CurrentVersionId, (Guid?)null));
                List<Guid> versionIds = await context.FamilyVersions.Where(v => v.FamilyId == familyId).Select(v => v.Id).ToListAsync();
                foreach (Guid versionId in versionIds)
                {
                    await context.FamilyVersions.Where(v => v.Id == versionId).ExecuteDeleteAsync();
                }
                await context.Families.Where(f => f.Id == familyId).ExecuteDeleteAsync();
                log($"Deleted the earlier import of \"{familyName}\" ({versionIds.Count} versions).");
            }
        }

        DateTime now = DateTime.UtcNow;
        var liveBranches = data.Branches.Where(b => !b.Deprecated).ToList();
        var rowsInLiveBranches = liveBranches.SelectMany(b => data.BranchReactions.GetValueOrDefault(b.Id) ?? new()).ToHashSet();
        var rowsInTags = data.TagReactions.Values.SelectMany(s => s).ToHashSet();

        // The users.
        Dictionary<int, Guid> userIds = new();
        Guid ownerId;
        await using (var context = new ChemistryDbContext(options))
        {
            User owner = await context.Users.FirstOrDefaultAsync(u => u.Username == ownerName)
                ?? throw new InvalidOperationException($"The owner \"{ownerName}\" is not a user of the new database.");
            ownerId = owner.Id;

            foreach (OldUser old in data.Users)
            {
                // Match by username. An old user with no match gets a placeholder
                // user with the same username. It has no sign-in account, so nobody
                // can sign in as it.
                User? match = await context.Users.FirstOrDefaultAsync(u => u.Username == old.Username);
                if (match == null)
                {
                    match = new User
                    {
                        Id = Guid.NewGuid(),
                        Username = old.Username,
                        FirstName = old.FirstName,
                        LastName = old.LastName,
                        Role = Role.None,
                    };
                    context.Users.Add(match);
                }
                userIds[old.Id] = match.Id;
            }
            await context.SaveChangesAsync();
        }

        // The current version: each row that a live branch uses, and each row that no
        // live branch and no tag uses. The second kind is marked obsolete.
        Dictionary<string, Guid> currentReactionIds = new();
        Dictionary<int, Guid> mechanismIds = new();
        await using (var context = new ChemistryDbContext(options))
        {
            var version = new FamilyVersion { Id = Guid.NewGuid(), FamilyId = familyId, CreatedDate = now };
            var family = new Family
            {
                Id = familyId,
                Name = familyName,
                Description = $"Imported from the old Chemistry Cafe database (v1.0.0) on {now:yyyy-MM-dd}.",
                CreatedDate = now,
                OwnerId = ownerId,
                IsPublic = isPublic,
            };
            version.Family = family;
            family.Versions.Add(version);

            var builder = new VersionBuilder(data, version, now);
            foreach (OldMolecule molecule in data.Molecules)
            {
                builder.EnsureSpecies(molecule.Name);
            }
            foreach (OldGroup group in data.ReactionGroups)
            {
                builder.EnsureReactionGroup(group);
            }
            foreach (OldReaction old in data.Reactions.Values.OrderBy(r => r.Key))
            {
                bool live = rowsInLiveBranches.Contains(old.Key);
                if (live || !rowsInTags.Contains(old.Key))
                {
                    builder.AddReaction(old, obsolete: !live, sourceObjectId: null);
                }
            }
            builder.AddSpeciesGroups();

            foreach (OldBranch branch in liveBranches)
            {
                var reactions = (data.BranchReactions.GetValueOrDefault(branch.Id) ?? new())
                    .Select(key => builder.Reactions[key]);
                var properties = new Dictionary<string, object> { ["oldcafe_id"] = branch.Id };
                if (data.MechanismCamChem.TryGetValue(branch.Id, out var cam))
                {
                    properties["cam_chem"] = cam;
                }
                if (data.MechanismWrfChem.TryGetValue(branch.Id, out var wrf))
                {
                    properties["wrf_chem"] = wrf;
                }
                Mechanism mechanism = builder.BuildMechanism(branch.Name, family, familyId, reactions,
                    data.MechanismListSpecies.GetValueOrDefault(branch.Id) ?? new(), properties, now);
                family.Mechanisms.Add(mechanism);
                mechanismIds[branch.Id] = mechanism.Id;
            }

            foreach (OldUser old in data.Users.Where(u => u.CanEdit))
            {
                Guid contributorId = userIds[old.Id];
                if (contributorId != ownerId)
                {
                    family.Contributors.Add(new FamilyContributor { FamilyId = familyId, UserId = contributorId, Role = ContributorRole.Editor });
                }
            }

            context.Families.Add(family);
            await context.SaveChangesAsync();
            family.CurrentVersionId = version.Id;
            await context.SaveChangesAsync();

            foreach (var (key, reaction) in builder.Reactions)
            {
                currentReactionIds[key] = reaction.Id;
            }
            log($"Saved the current version: {version.Species.Count} species, {version.Reactions.Count} reactions, {family.Mechanisms.Count} mechanisms.");
            if (builder.MissingSpecies.Count > 0)
            {
                log($"These species are not in the old molecules table: {string.Join(", ", builder.MissingSpecies.Order())}.");
            }
        }

        // Each row of the old log becomes a change set with a note. The text
        // of a row has no state before and after the change, so the change
        // set has no entries.
        await using (var context = new ChemistryDbContext(options))
        {
            context.ChangeTracker.AutoDetectChangesEnabled = false;
            foreach (OldLogEntry entry in data.Log)
            {
                context.ChangeSets.Add(new ChangeSet
                {
                    Id = Guid.NewGuid(),
                    FamilyId = familyId,
                    UserId = entry.UserId is int oldUserId && userIds.TryGetValue(oldUserId, out Guid userId) ? userId : null,
                    Timestamp = entry.Date,
                    Note = string.IsNullOrEmpty(entry.Comment) ? entry.Change : $"{entry.Change}\n\n{entry.Comment}",
                });
            }
            context.ChangeTracker.DetectChanges();
            await context.SaveChangesAsync();
            log($"Saved {data.Log.Count} rows of the old log as change sets.");
        }

        // Each tag becomes a verified mechanism version with its own frozen family
        // version. The frozen version holds only the species and reactions of the tag.
        var tags = ImportedTags(data);
        if (skipTags)
        {
            log("Skipped the tags.");
        }
        else
        {
            int done = 0;
            foreach (OldTag tag in tags)
            {
                await using var context = new ChemistryDbContext(options);
                context.ChangeTracker.AutoDetectChangesEnabled = false;

                var version = new FamilyVersion { Id = Guid.NewGuid(), FamilyId = familyId, CreatedDate = tag.Date };
                var builder = new VersionBuilder(data, version, tag.Date);
                var reactions = new List<Reaction>();
                foreach (string key in (data.TagReactions.GetValueOrDefault(tag.Id) ?? new()).Order())
                {
                    if (data.Reactions.TryGetValue(key, out var old))
                    {
                        reactions.Add(builder.AddReaction(old, obsolete: false,
                            sourceObjectId: currentReactionIds.TryGetValue(key, out Guid sourceId) ? sourceId : null));
                    }
                }
                builder.AddSpeciesGroups();

                var properties = new Dictionary<string, object> { ["oldcafe_tag_id"] = tag.Id };
                if (tag.FileName != null)
                {
                    properties["oldcafe_tag_file"] = tag.FileName;
                }
                Mechanism mechanism = builder.BuildMechanism(tag.Name, null, familyId, reactions,
                    Array.Empty<int>(), properties, tag.Date);
                mechanism.SourceObjectId = mechanismIds[tag.BranchId];

                string? notes = data.TagComments.TryGetValue(tag.Id, out var comments) ? string.Join("\n\n", comments) : null;
                var verified = new VerifiedMechanismVersion
                {
                    Id = Guid.NewGuid(),
                    FamilyId = familyId,
                    FamilyVersionId = version.Id,
                    FamilyVersion = version,
                    SourceMechanismId = mechanismIds[tag.BranchId],
                    MechanismId = mechanism.Id,
                    Mechanism = mechanism,
                    Name = tag.Name,
                    Notes = notes,
                    VerifiedDate = tag.Date,
                    VerifierId = tag.UserId is int oldUserId && userIds.TryGetValue(oldUserId, out Guid verifierId) ? verifierId : ownerId,
                };

                context.FamilyVersions.Add(version);
                context.Mechanisms.Add(mechanism);
                context.VerifiedMechanismVersions.Add(verified);
                context.ChangeTracker.DetectChanges();
                await context.SaveChangesAsync();

                done++;
                if (done % 25 == 0 || done == tags.Count)
                {
                    log($"Saved {done} of {tags.Count} tags.");
                }
            }
        }
    }
}
