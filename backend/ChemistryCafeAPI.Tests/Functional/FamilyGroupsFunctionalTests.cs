using System.Net;
using System.Net.Http.Json;
using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.Models.Dto;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ChemistryCafeAPI.Tests.Functional
{
    /// <summary>
    /// Tests the species groups and the reaction groups through the family API:
    /// create, load, update, delete, validation, history, and verification.
    /// </summary>
    [TestClass]
    public class FamilyGroupsFunctionalTests : BaseFunctionalTests
    {
        private sealed record Ids(
            Guid Family,
            Guid No,
            Guid No2,
            Guid O3,
            Guid Reaction,
            Guid Mechanism,
            Guid NoxGroup,
            Guid OxGroup);

        /// <summary>
        /// Builds a public family with three species, one reaction in the
        /// "odd-oxygen" group, one mechanism, and two species groups whose names
        /// differ only in case.
        /// </summary>
        private static (FamilyDto Dto, Ids Ids) BuildFamily()
        {
            var ids = new Ids(
                Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(),
                Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
            Guid noxLowerGroup = Guid.NewGuid();

            var dto = new FamilyDto
            {
                Id = ids.Family,
                Name = "Groups Family",
                IsPublic = true,
                Species = new List<SpeciesDto>
                {
                    new() { Id = ids.No, Name = "NO" },
                    new() { Id = ids.No2, Name = "NO2" },
                    new() { Id = ids.O3, Name = "O3" },
                },
                Reactions = new List<ReactionDto>
                {
                    new()
                    {
                        Id = ids.Reaction,
                        Name = "O3 + NO",
                        ReactionType = "ARRHENIUS",
                        Reactants = new List<ReactantDto>
                        {
                            new() { SpeciesId = ids.O3, Coefficient = 1 },
                            new() { SpeciesId = ids.No, Coefficient = 1 },
                        },
                        Products = new List<ProductDto> { new() { SpeciesId = ids.No2, Coefficient = 1 } },
                        Arrhenius = new ArrheniusParametersDto { A = 3e-12 },
                        ReactionGroupId = ids.OxGroup,
                    },
                },
                Mechanisms = new List<MechanismDto>
                {
                    new()
                    {
                        Id = ids.Mechanism,
                        FamilyId = ids.Family,
                        Name = "NOx cycle",
                        SpeciesIds = new List<Guid> { ids.No, ids.No2, ids.O3 },
                        ReactionIds = new List<Guid> { ids.Reaction },
                    },
                },
                SpeciesGroups = new List<SpeciesGroupDto>
                {
                    new()
                    {
                        Id = ids.NoxGroup,
                        Name = "NOX",
                        Description = "NO + NO2 + NO3 + N2O5 + HONO + HO2NO2",
                        SortOrder = 11,
                        SpeciesIds = new List<Guid> { ids.No, ids.No2 },
                    },
                    new() { Id = noxLowerGroup, Name = "NOx", SortOrder = 12, SpeciesIds = new List<Guid> { ids.No2 } },
                },
                ReactionGroups = new List<ReactionGroupDto>
                {
                    new() { Id = ids.OxGroup, Name = "odd-oxygen", SortOrder = 12 },
                },
            };
            return (dto, ids);
        }

        private async Task<(HttpClient Client, Ids Ids)> CreateFamilyWithGroupsAsync(User owner)
        {
            var (dto, ids) = BuildFamily();
            var client = CreateClient(true, owner);
            var response = await client.PostAsJsonAsync("/api/families", dto);
            Assert.AreEqual(HttpStatusCode.Created, response.StatusCode);
            return (client, ids);
        }

        private static async Task<FamilyDto> GetAsync(HttpClient client, Guid familyId)
        {
            var family = await client.GetFromJsonAsync<FamilyDto>($"/api/families/{familyId}");
            Assert.IsNotNull(family);
            return family;
        }

        [TestMethod]
        public async Task CreateFamily_SavesAndLoadsGroups()
        {
            var owner = await CreateUserAsync(Role.None);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);

            var family = await GetAsync(client, ids.Family);

            Assert.AreEqual(2, family.SpeciesGroups.Count);
            var nox = family.SpeciesGroups.Single(g => g.Name == "NOX");
            Assert.AreEqual(ids.NoxGroup, nox.Id);
            Assert.AreEqual(11, nox.SortOrder);
            Assert.AreEqual("NO + NO2 + NO3 + N2O5 + HONO + HO2NO2", nox.Description);
            CollectionAssert.AreEquivalent(new[] { ids.No, ids.No2 }, nox.SpeciesIds);
            Assert.IsTrue(family.SpeciesGroups.Any(g => g.Name == "NOx"));

            Assert.AreEqual("odd-oxygen", family.ReactionGroups.Single().Name);
            Assert.AreEqual(ids.OxGroup, family.Reactions.Single().ReactionGroupId);
        }

        /// <summary>
        /// The read queries load only the ids of the mechanism members. The
        /// family and the expanded family list must still give all of them.
        /// </summary>
        [TestMethod]
        public async Task GetFamily_GivesTheMechanismMemberIds()
        {
            var owner = await CreateUserAsync(Role.None);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);

            var family = await GetAsync(client, ids.Family);
            var listed = (await client.GetFromJsonAsync<List<FamilyDto>>("/api/families?expand=true"))!
                .Single(f => f.Id == ids.Family);

            foreach (var mechanism in new[] { family.Mechanisms.Single(), listed.Mechanisms.Single() })
            {
                CollectionAssert.AreEquivalent(new[] { ids.No, ids.No2, ids.O3 }, mechanism.SpeciesIds);
                CollectionAssert.AreEqual(new[] { ids.Reaction }, mechanism.ReactionIds);
            }
        }

        [TestMethod]
        public async Task UpdateFamily_ChangesGroups_AndRecordsHistory()
        {
            var owner = await CreateUserAsync(Role.None);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);
            var family = await GetAsync(client, ids.Family);

            // Rename NOX and change its members, delete NOx, add VOC, and
            // move the reaction to a new reaction group.
            var nox = family.SpeciesGroups.Single(g => g.Name == "NOX");
            nox.Name = "NOy";
            nox.SpeciesIds = new List<Guid> { ids.No };
            family.SpeciesGroups.RemoveAll(g => g.Name == "NOx");
            Guid vocId = Guid.NewGuid();
            family.SpeciesGroups.Add(new SpeciesGroupDto { Id = vocId, Name = "VOC", SortOrder = 1, SpeciesIds = new List<Guid> { ids.O3 } });
            Guid c5Id = Guid.NewGuid();
            family.ReactionGroups.Add(new ReactionGroupDto { Id = c5Id, Name = "C5", SortOrder = 26 });
            family.Reactions.Single().ReactionGroupId = c5Id;

            var patch = await client.PatchAsJsonAsync($"/api/families/{ids.Family}", family);
            Assert.AreEqual(HttpStatusCode.NoContent, patch.StatusCode);

            var updated = await GetAsync(client, ids.Family);
            CollectionAssert.AreEquivalent(new[] { "NOy", "VOC" }, updated.SpeciesGroups.Select(g => g.Name).ToList());
            CollectionAssert.AreEqual(new[] { ids.No }, updated.SpeciesGroups.Single(g => g.Name == "NOy").SpeciesIds);
            Assert.AreEqual(c5Id, updated.Reactions.Single().ReactionGroupId);
            Assert.AreEqual(2, updated.ReactionGroups.Count);

            var history = await client.GetFromJsonAsync<List<ChangeSetDto>>($"/api/families/{ids.Family}/history");
            Assert.IsNotNull(history);
            var entries = history.First().Entries;
            Assert.IsTrue(entries.Any(e => e.TargetType == "SpeciesGroup" && e.Action == "Updated" && e.TargetName == "NOy"));
            Assert.IsTrue(entries.Any(e => e.TargetType == "SpeciesGroup" && e.Action == "Deleted" && e.TargetName == "NOx"));
            Assert.IsTrue(entries.Any(e => e.TargetType == "SpeciesGroup" && e.Action == "Added" && e.TargetName == "VOC"));
            Assert.IsTrue(entries.Any(e => e.TargetType == "ReactionGroup" && e.Action == "Added" && e.TargetName == "C5"));
            Assert.IsTrue(entries.Any(e => e.TargetType == "Reaction" && e.Action == "Updated"));
        }

        [TestMethod]
        public async Task UpdateFamily_DeleteReactionGroup_LeavesReactionWithNoGroup()
        {
            var owner = await CreateUserAsync(Role.None);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);
            var family = await GetAsync(client, ids.Family);

            family.ReactionGroups.Clear();
            family.Reactions.Single().ReactionGroupId = null;

            var patch = await client.PatchAsJsonAsync($"/api/families/{ids.Family}", family);
            Assert.AreEqual(HttpStatusCode.NoContent, patch.StatusCode);

            var updated = await GetAsync(client, ids.Family);
            Assert.AreEqual(0, updated.ReactionGroups.Count);
            Assert.AreEqual(1, updated.Reactions.Count);
            Assert.IsNull(updated.Reactions.Single().ReactionGroupId);
        }

        [TestMethod]
        public async Task UpdateFamily_DeleteSpecies_RemovesItFromItsGroups()
        {
            var owner = await CreateUserAsync(Role.None);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);
            var family = await GetAsync(client, ids.Family);

            // Remove NO2 from the family, its products, and its groups.
            family.Species.RemoveAll(s => s.Id == ids.No2);
            family.Reactions.Single().Products.Clear();
            family.Mechanisms.Single().SpeciesIds.Remove(ids.No2);
            foreach (var group in family.SpeciesGroups)
            {
                group.SpeciesIds.Remove(ids.No2);
            }

            var patch = await client.PatchAsJsonAsync($"/api/families/{ids.Family}", family);
            Assert.AreEqual(HttpStatusCode.NoContent, patch.StatusCode);

            var updated = await GetAsync(client, ids.Family);
            CollectionAssert.AreEqual(new[] { ids.No }, updated.SpeciesGroups.Single(g => g.Name == "NOX").SpeciesIds);
            Assert.AreEqual(0, updated.SpeciesGroups.Single(g => g.Name == "NOx").SpeciesIds.Count);
        }

        [TestMethod]
        [DataRow("duplicate species group name")]
        [DataRow("duplicate reaction group name")]
        [DataRow("empty group name")]
        [DataRow("unknown group member")]
        [DataRow("unknown reaction group")]
        [DataRow("duplicate group id")]
        public async Task CreateFamily_InvalidGroups_ReturnsBadRequest(string problem)
        {
            var owner = await CreateUserAsync(Role.None);
            var (dto, ids) = BuildFamily();
            switch (problem)
            {
                case "duplicate species group name":
                    dto.SpeciesGroups[1].Name = "NOX";
                    break;
                case "duplicate reaction group name":
                    dto.ReactionGroups.Add(new ReactionGroupDto { Id = Guid.NewGuid(), Name = "odd-oxygen" });
                    break;
                case "empty group name":
                    dto.ReactionGroups[0].Name = " ";
                    break;
                case "unknown group member":
                    dto.SpeciesGroups[0].SpeciesIds.Add(Guid.NewGuid());
                    break;
                case "unknown reaction group":
                    dto.Reactions[0].ReactionGroupId = Guid.NewGuid();
                    break;
                case "duplicate group id":
                    dto.SpeciesGroups[1].Id = ids.NoxGroup;
                    break;
            }

            var response = await CreateClient(true, owner).PostAsJsonAsync("/api/families", dto);

            Assert.AreEqual(HttpStatusCode.BadRequest, response.StatusCode);
        }

        [TestMethod]
        public async Task UpdateFamily_ReactionInDeletedGroup_ReturnsBadRequest()
        {
            var owner = await CreateUserAsync(Role.None);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);
            var family = await GetAsync(client, ids.Family);

            // The reaction still refers to the group that the save deletes.
            family.ReactionGroups.Clear();

            var patch = await client.PatchAsJsonAsync($"/api/families/{ids.Family}", family);
            Assert.AreEqual(HttpStatusCode.BadRequest, patch.StatusCode);
        }

        [TestMethod]
        public async Task GroupChanges_DoNotChangeVerification_AndTheSnapshotKeepsTheGroups()
        {
            var owner = await CreateUserAsync(Role.None);
            var verifier = await CreateUserAsync(Role.Verifier);
            var (client, ids) = await CreateFamilyWithGroupsAsync(owner);

            var verify = await CreateClient(true, verifier).PostAsJsonAsync(
                $"/api/families/{ids.Family}/mechanisms/{ids.Mechanism}/verify",
                new VerifyMechanismRequest { Name = "NOx-V1" });
            Assert.AreEqual(HttpStatusCode.OK, verify.StatusCode);
            var verified = await verify.Content.ReadFromJsonAsync<VerifiedMechanismVersionDto>();
            Assert.IsNotNull(verified);

            // Change the groups of the species and of the reaction in the mechanism.
            var family = await GetAsync(client, ids.Family);
            Assert.IsTrue(family.Mechanisms.Single(m => m.Id == ids.Mechanism).Verified);
            family.SpeciesGroups.Single(g => g.Name == "NOX").SpeciesIds.Add(ids.O3);
            family.SpeciesGroups.Single(g => g.Name == "NOx").Name = "NOx (2)";
            family.Reactions.Single().ReactionGroupId = null;
            family.ReactionGroups.Single().SortOrder = 1;

            var patch = await client.PatchAsJsonAsync($"/api/families/{ids.Family}", family);
            Assert.AreEqual(HttpStatusCode.NoContent, patch.StatusCode);

            var updated = await GetAsync(client, ids.Family);
            Assert.IsTrue(updated.Mechanisms.Single(m => m.Id == ids.Mechanism).Verified,
                "A group change must not remove the verification of a mechanism.");

            // The frozen version keeps the groups as they were at verification.
            var frozen = await client.GetFromJsonAsync<FamilyDto>(
                $"/api/families/{ids.Family}/versions/{verified.FamilyVersionId}");
            Assert.IsNotNull(frozen);
            var frozenNox = frozen.SpeciesGroups.Single(g => g.Name == "NOX");
            Assert.AreNotEqual(ids.NoxGroup, frozenNox.Id);
            Assert.AreEqual(ids.NoxGroup, frozenNox.SourceObjectId);
            Assert.AreEqual(2, frozenNox.SpeciesIds.Count);
            Assert.IsTrue(frozenNox.SpeciesIds.All(id => frozen.Species.Any(s => s.Id == id)));
            var frozenOx = frozen.ReactionGroups.Single();
            Assert.AreEqual(12, frozenOx.SortOrder);
            Assert.AreEqual(frozenOx.Id, frozen.Reactions.Single().ReactionGroupId);
        }
    }
}
