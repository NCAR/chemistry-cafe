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
    /// not finish. A finished family has a current version.
    /// </summary>
    /// <param name="withTags">Also writes a verified version for each old tag. This makes many more rows.</param>
    /// <returns>True if the seed imported the family.</returns>
    public static async Task<bool> SeedAsync(
        DbContextOptions<ChemistryDbContext> options,
        bool withTags,
        Action<string> log,
        string? snapshotPath = null)
    {
        Guid familyId = LegacyFamilyImporter.FamilyIdFor(LegacyFamilyImporter.DefaultFamilyName);
        await using (var context = new ChemistryDbContext(options))
        {
            bool finished = await context.Families.AnyAsync(f => f.Id == familyId && f.CurrentVersionId != null);
            if (finished)
            {
                return false;
            }
        }

        string path = snapshotPath ?? OldCafeSnapshot.DefaultPath;
        if (!File.Exists(path))
        {
            log($"The legacy family seed did not run: {path} does not exist.");
            return false;
        }

        log("The legacy family seed started.");
        OldCafeData data = await OldCafeData.LoadAsync(await OldCafeSnapshot.ReadAsync(path));
        await LegacyFamilyImporter.RunAsync(options, data, new LegacyImportOptions
        {
            IsPublic = true,
            SkipTags = !withTags,
        }, log);
        log("The legacy family seed finished.");
        return true;
    }
}
