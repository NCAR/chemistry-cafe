using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.SeedData.Legacy;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ChemistryCafeAPI.Tests
{
    /// <summary>
    /// Seeds the legacy family from the snapshot of the old Chemistry Cafe
    /// database that the repository holds. The test fails when the import asks
    /// for a query that the snapshot does not have, so the snapshot must be
    /// exported again after such a change.
    /// </summary>
    [TestClass]
    public class LegacyFamilySeederTests
    {
        private static DbContextOptions<ChemistryDbContext> NewOptions() =>
            new DbContextOptionsBuilder<ChemistryDbContext>()
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .Options;

        private static async Task AddOwnerAsync(DbContextOptions<ChemistryDbContext> options)
        {
            await using var context = new ChemistryDbContext(options);
            context.Users.Add(new User { Id = Guid.NewGuid(), Username = "NCAR", Role = Role.Admin });
            await context.SaveChangesAsync();
        }

        [TestMethod]
        public async Task SeedAsync_AddsTheCurrentVersionOfTheLegacyFamilyOnce()
        {
            var options = NewOptions();
            await AddOwnerAsync(options);

            bool first = await LegacyFamilySeeder.SeedAsync(options, withTags: false, _ => { });
            bool second = await LegacyFamilySeeder.SeedAsync(options, withTags: false, _ => { });

            Assert.IsTrue(first);
            Assert.IsFalse(second, "The second seed must see the finished family and do nothing.");

            await using var context = new ChemistryDbContext(options);
            var family = await context.Families.SingleAsync();
            Assert.AreEqual(LegacyFamilyImporter.DefaultFamilyName, family.Name);
            Assert.IsTrue(family.IsPublic);
            Assert.IsNotNull(family.CurrentVersionId);
            Assert.AreEqual(1, await context.FamilyVersions.CountAsync(), "Without the tags, the seed writes only the current version.");
            Assert.AreEqual(0, await context.VerifiedMechanismVersions.CountAsync());

            // The counts of the current version of the old data.
            Assert.AreEqual(679, await context.Species.CountAsync());
            Assert.AreEqual(2605, await context.Reactions.CountAsync());
            Assert.AreEqual(73, await context.Mechanisms.CountAsync());

            // The comments of the old reactions, with the username and the date.
            var comments = (await context.Reactions.ToListAsync())
                .Where(r => r.OtherProperties != null && r.OtherProperties.ContainsKey("comments"))
                .Select(r => r.OtherProperties!["comments"])
                .ToList();
            Assert.IsTrue(comments.Count > 0, "Some reactions must have the old comments.");
            var comment = comments[0][0];
            Assert.IsTrue(comment.TryGetProperty("user", out _));
            Assert.IsTrue(comment.TryGetProperty("date", out _));
            Assert.IsTrue(comment.TryGetProperty("note", out _));

            // Each row of the old log is a change set with a note.
            Assert.AreEqual(11779, await context.ChangeSets.CountAsync(cs => cs.FamilyId == family.Id));
            Assert.IsTrue(await context.ChangeSets.AllAsync(cs => cs.Note != null && cs.UserId != null));

            // The old users keep their names. They have no sign-in account.
            var oldUsers = await context.Users.Where(u => u.Username != "NCAR").ToListAsync();
            Assert.IsTrue(oldUsers.Count > 0);
            Assert.IsTrue(oldUsers.All(u => u.GoogleId == null && u.OrcidId == null && u.Email == null));
        }

        [TestMethod]
        public async Task SeedAsync_DoesNothingWithoutTheSnapshot()
        {
            var options = NewOptions();
            var messages = new List<string>();

            bool seeded = await LegacyFamilySeeder.SeedAsync(options, withTags: false, messages.Add,
                snapshotPath: Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".json.gz"));

            Assert.IsFalse(seeded);
            StringAssert.Contains(messages.Single(), "does not exist");
        }
    }
}
