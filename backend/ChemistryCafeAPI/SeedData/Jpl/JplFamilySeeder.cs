using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ChemistryCafeAPI.Models;
using Microsoft.EntityFrameworkCore;

namespace ChemistryCafeAPI.SeedData.Jpl;

/// <summary>
/// Adds the family of the JPL chemical kinetics evaluations from
/// SeedData/Jpl/jpl-seed.json.gz, when the family is not in the database yet.
/// The family has one mechanism for each full evaluation. The mechanisms
/// share the reactions that have the same parameters. convert.sh makes the
/// seed file from the JPL PDF files.
/// </summary>
public static class JplFamilySeeder
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    /// <summary>The id of the JPL family. The id is the same in each database, so the seed can find the family.</summary>
    public static readonly Guid FamilyId = new(MD5.HashData(Encoding.UTF8.GetBytes("jpl-kinetics-evaluations")));

    public static string DefaultPath => Path.Combine(AppContext.BaseDirectory, "SeedData", "Jpl", "jpl-seed.json.gz");

    /// <summary>Imports the JPL family if it is missing.</summary>
    /// <returns>True if the seed imported the family.</returns>
    public static async Task<bool> SeedAsync(
        DbContextOptions<ChemistryDbContext> options,
        Action<string> log,
        string? seedPath = null)
    {
        await using var context = new ChemistryDbContext(options);
        var existing = await context.Families
            .Include(f => f.Versions)
            .FirstOrDefaultAsync(f => f.Id == FamilyId);
        if (existing != null)
        {
            // The seed saves the current version in a second step. If that
            // step did not run, the family has no current version.
            if (existing.CurrentVersionId == null && existing.Versions.Count > 0)
            {
                existing.CurrentVersion = existing.Versions.First();
                await context.SaveChangesAsync();
            }
            return false;
        }

        string path = seedPath ?? DefaultPath;
        if (!File.Exists(path))
        {
            log($"The JPL family seed did not run: {path} does not exist.");
            return false;
        }

        SeedFamily seed;
        await using (var file = File.OpenRead(path))
        await using (var gzip = new GZipStream(file, CompressionMode.Decompress))
        {
            seed = await JsonSerializer.DeserializeAsync<SeedFamily>(gzip, JsonOptions)
                ?? throw new InvalidDataException($"{path} has no family.");
        }

        log("The JPL family seed started.");
        var family = DbInitializer.BuildFamily(seed, DbInitializer.FindOrCreateOwner(context), FamilyId);
        context.Families.Add(family);
        await context.SaveChangesAsync();

        // The version must be in the database before the family can point to it.
        family.CurrentVersion = family.Versions.First();
        await context.SaveChangesAsync();
        log($"The JPL family seed finished: {family.Mechanisms.Count} mechanisms, {seed.Reactions.Count} reactions.");
        return true;
    }
}
