using System.Text.Json;
using ChemistryCafeAPI.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ChemistryCafeAPI.Tests
{
    /// <summary>
    /// Checks that EF compares OtherProperties by content and not by reference.
    /// </summary>
    [TestClass]
    public class OtherPropertiesComparerTests
    {
        private static Dictionary<string, JsonElement> Properties(string json) =>
            JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(json)!;

        private static ChemistryDbContext NewContext() =>
            new(new DbContextOptionsBuilder<ChemistryDbContext>()
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .Options);

        [TestMethod]
        public void EqualDictionaryDoesNotMarkThePropertyModified()
        {
            using var context = NewContext();
            var species = new Species
            {
                Id = Guid.NewGuid(),
                Name = "O3",
                OtherProperties = Properties("{\"__note\": \"a\", \"__value\": 1}"),
            };
            context.Attach(species);

            // A new dictionary with the same content, as UpdateFrom assigns it.
            species.OtherProperties = Properties("{\"__note\": \"a\", \"__value\": 1.0}");
            context.ChangeTracker.DetectChanges();

            Assert.IsFalse(context.Entry(species).Property(s => s.OtherProperties).IsModified);
        }

        [TestMethod]
        public void DifferentDictionaryMarksThePropertyModified()
        {
            using var context = NewContext();
            var species = new Species
            {
                Id = Guid.NewGuid(),
                Name = "O3",
                OtherProperties = Properties("{\"__note\": \"a\"}"),
            };
            context.Attach(species);

            species.OtherProperties = Properties("{\"__note\": \"b\"}");
            context.ChangeTracker.DetectChanges();

            Assert.IsTrue(context.Entry(species).Property(s => s.OtherProperties).IsModified);
        }
    }
}
