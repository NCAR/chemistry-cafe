using ChemistryCafeAPI.Models;
using Microsoft.EntityFrameworkCore;

namespace ChemistryCafeAPI.SeedData.Legacy;

/// <summary>
/// Adds the "Legacy Chemistry Cafe" family from the snapshot of the old
/// database, when the family is not in the database yet. The app runs it in
/// the background after it starts, because the import takes longer than the
/// health checks wait.
/// </summary>
public static class LegacyFamilySeeder
{
    /// <summary>
    /// Imports the legacy family if it is missing or if an earlier seed did
    /// not finish. A finished family has a current version. With the tags, a
    /// finished family also has a verified version for each imported tag.
    /// </summary>
    /// <param name="withTags">Also writes a verified version for each old tag. The app always does. A test can skip the tags, because they make many more rows.</param>
    /// <returns>True if the seed imported the family.</returns>
    public static async Task<bool> SeedAsync(
        DbContextOptions<ChemistryDbContext> options,
        bool withTags,
        Action<string> log,
        string? snapshotPath = null)
    {
        Guid familyId = LegacyFamilyImporter.FamilyIdFor(LegacyFamilyImporter.DefaultFamilyName);
        bool hasCurrentVersion;
        int verifiedCount;
        await using (var context = new ChemistryDbContext(options))
        {
            hasCurrentVersion = await context.Families.AnyAsync(f => f.Id == familyId && f.CurrentVersionId != null);
            verifiedCount = await context.VerifiedMechanismVersions.CountAsync(v => v.FamilyId == familyId);
        }
        if (hasCurrentVersion && !withTags)
        {
            return false;
        }

        string path = snapshotPath ?? OldCafeSnapshot.DefaultPath;
        if (!File.Exists(path))
        {
            log($"The legacy family seed did not run: {path} does not exist.");
            return false;
        }

        OldCafeData data = await OldCafeData.LoadAsync(await OldCafeSnapshot.ReadAsync(path));
        if (hasCurrentVersion)
        {
            // The current version is written before the tags. A seed that
            // stopped during the tags, or an earlier seed without the tags,
            // has fewer verified versions than tags.
            int tagCount = LegacyFamilyImporter.ImportedTags(data).Count;
            if (verifiedCount >= tagCount)
            {
                return false;
            }
            log($"The legacy family has {verifiedCount} of {tagCount} tags, so the seed imports it again.");
        }

        log("The legacy family seed started.");
        await LegacyFamilyImporter.RunAsync(options, data, new LegacyImportOptions
        {
            IsPublic = true,
            SkipTags = !withTags,
        }, log);
        log("The legacy family seed finished.");
        return true;
    }
}
