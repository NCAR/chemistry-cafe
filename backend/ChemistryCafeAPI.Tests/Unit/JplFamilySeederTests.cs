using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.SeedData.Jpl;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ChemistryCafeAPI.Tests
{
    /// <summary>
    /// Seeds the JPL family from the seed file that the repository holds.
    /// </summary>
    [TestClass]
    public class JplFamilySeederTests
    {
        private static DbContextOptions<ChemistryDbContext> NewOptions() =>
            new DbContextOptionsBuilder<ChemistryDbContext>()
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .Options;

        [TestMethod]
        public async Task SeedAsync_AddsTheJplFamilyOnce()
        {
            var options = NewOptions();

            bool first = await JplFamilySeeder.SeedAsync(options, _ => { });
            bool second = await JplFamilySeeder.SeedAsync(options, _ => { });

            Assert.IsTrue(first);
            Assert.IsFalse(second, "The second seed must find the family and do nothing.");

            await using var context = new ChemistryDbContext(options);
            var family = await context.Families
                .Include(f => f.Owner)
                .Include(f => f.Mechanisms).ThenInclude(m => m.Reactions)
                .SingleAsync();
            Assert.AreEqual(JplFamilySeeder.FamilyId, family.Id);
            Assert.AreEqual("JPL Chemical Kinetics Evaluations", family.Name);
            Assert.AreEqual("NCAR", family.Owner.Username);
            Assert.IsTrue(family.IsPublic);
            Assert.IsNotNull(family.CurrentVersionId);

            CollectionAssert.AreEqual(
                new[] { 12, 14, 15, 17, 18, 19, 20 }.Select(n => $"JPL Evaluation {n}").ToList(),
                family.Mechanisms.Select(m => m.Name).OrderBy(n => n.Length).ThenBy(n => n).ToList());

            // The mechanisms share the reactions with the same parameters, so
            // the family has fewer reactions than the sum of the mechanisms.
            int reactionCount = await context.Reactions.CountAsync();
            int mechanismSum = family.Mechanisms.Sum(m => m.Reactions.Count);
            Assert.IsTrue(reactionCount < mechanismSum,
                $"The family has {reactionCount} reactions, and the mechanisms list {mechanismSum}.");

            // O + O3 -> 2 O2 has the same parameters in each evaluation.
            var ozone = await context.Reactions.Include(r => r.Arrhenius).SingleAsync(r => r.Name == "O + O3 -> 2 O2");
            Assert.AreEqual(7, family.Mechanisms.Count(m => m.Reactions.Any(r => r.Id == ozone.Id)));
            Assert.AreEqual(-2060, ozone.Arrhenius!.C);

            // Each reaction is in the group of its JPL subsection, in the JPL order.
            var groups = await context.ReactionGroups.OrderBy(g => g.SortOrder).ToListAsync();
            CollectionAssert.AreEqual(
                new[] { "Ox", "O(1D)", "Singlet O2", "HOx", "NOx", "Organic", "FOx", "ClOx", "BrOx", "IOx", "SOx", "Metal" },
                groups.Select(g => g.Name).ToArray());
            Assert.AreEqual(reactionCount, await context.Reactions.CountAsync(r => r.ReactionGroupId != null));
            Assert.AreEqual(groups.Single(g => g.Name == "Ox").Id, ozone.ReactionGroupId);
            var chlorine = await context.Reactions.FirstAsync(r => r.Name.StartsWith("ClO + O -> Cl + O2"));
            Assert.AreEqual(groups.Single(g => g.Name == "ClOx").Id, chlorine.ReactionGroupId);

            // JPL 19 and 20 use the JPL-19 chemical activation type.
            Assert.IsTrue(await context.Reactions.AnyAsync(r =>
                r.ReactionType == "TERNARY_CHEMICAL_ACTIVATION_JPL19" && r.TernaryChemicalActivationJpl19 != null));

            // A reaction without product names has the "products" species as its product.
            var placeholder = await context.Species.SingleAsync(s => s.Name == "products");
            Assert.IsTrue(await context.Products.AnyAsync(p => p.SpeciesId == placeholder.Id));
            Assert.IsTrue(await context.Species.AnyAsync(s => s.Name == "M" && s.IsThirdBody == true));
        }

        [TestMethod]
        public async Task SeedAsync_DoesNothingWithoutTheSeedFile()
        {
            var options = NewOptions();
            var messages = new List<string>();

            bool seeded = await JplFamilySeeder.SeedAsync(options, messages.Add,
                seedPath: Path.Combine(Path.GetTempPath(), Guid.NewGuid() + ".json.gz"));

            Assert.IsFalse(seeded);
            StringAssert.Contains(messages.Single(), "does not exist");
        }
    }
}
