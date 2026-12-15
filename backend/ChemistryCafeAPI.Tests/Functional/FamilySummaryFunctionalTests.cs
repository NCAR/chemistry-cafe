using System.Net;
using System.Net.Http.Json;
using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.Models.Dto;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace ChemistryCafeAPI.Tests.Functional
{
    [TestClass]
    public class FamilySummaryFunctionalTests : BaseFunctionalTests
    {
        /// <summary>
        /// Creates a family with 2 species, 1 reaction, and 1 mechanism through the API.
        /// </summary>
        private async Task<FamilyDto> CreateFamilyWithMechanismAsync(User owner, bool isPublic)
        {
            var o3 = Guid.NewGuid();
            var reactionId = Guid.NewGuid();
            var phaseId = Guid.NewGuid();
            var familyId = Guid.NewGuid();
            var familyDto = new FamilyDto
            {
                Id = familyId,
                Name = $"Summary family {familyId}",
                Description = "Tropospheric ozone",
                IsPublic = isPublic,
                Species = new List<SpeciesDto>
                {
                    new() { Id = o3, Name = "O3", Description = "Ozone", MolecularWeight = 48.0 },
                    new() { Id = Guid.NewGuid(), Name = "NO", MolecularWeight = 30.0 },
                },
                Phases = new List<PhaseDto>
                {
                    new() { Id = phaseId, Name = "Gas", SpeciesIds = new List<Guid> { o3 } },
                },
                Reactions = new List<ReactionDto>
                {
                    new()
                    {
                        Id = reactionId,
                        Name = "O3 Photolysis",
                        Description = "Ozone breaks up in light",
                        ReactionType = "PHOTOLYSIS",
                        Reactants = new List<ReactantDto> { new() { SpeciesId = o3, Coefficient = 1.0 } },
                        Photolysis = new PhotolysisParametersDto { ScalingFactor = 1.0 },
                    },
                },
                Mechanisms = new List<MechanismDto>
                {
                    new()
                    {
                        Id = Guid.NewGuid(),
                        FamilyId = familyId,
                        Name = "Ozone Cycle",
                        Description = "The main ozone reactions",
                        SpeciesIds = new List<Guid> { o3 },
                        ReactionIds = new List<Guid> { reactionId },
                        PhaseIds = new List<Guid> { phaseId },
                    },
                },
            };

            var response = await CreateClient(true, owner).PostAsJsonAsync("/api/families", familyDto);
            Assert.AreEqual(HttpStatusCode.Created, response.StatusCode);
            return familyDto;
        }

        private static async Task<FamilySummaryDto?> GetSummaryAsync(HttpClient client, Guid familyId)
        {
            var summaries = await client.GetFromJsonAsync<List<FamilySummaryDto>>("/api/families/summary");
            Assert.IsNotNull(summaries);
            return summaries.SingleOrDefault(s => s.Id == familyId);
        }

        [TestMethod]
        public async Task GetFamilySummaries_GivesMetadataMechanismsAndSearchText()
        {
            var owner = await CreateUserAsync(Role.None);
            var family = await CreateFamilyWithMechanismAsync(owner, isPublic: true);

            var summary = await GetSummaryAsync(AnonymousClient, family.Id);

            Assert.IsNotNull(summary);
            Assert.AreEqual(family.Name, summary.Name);
            Assert.AreEqual("Tropospheric ozone", summary.Description);
            Assert.IsTrue(summary.IsPublic);
            Assert.AreEqual(owner.Id, summary.Owner?.Id);
            Assert.AreEqual(owner.Username, summary.Owner?.Username);

            Assert.AreEqual(1, summary.Mechanisms.Count);
            var mechanism = summary.Mechanisms[0];
            Assert.AreEqual(family.Mechanisms[0].Id, mechanism.Id);
            Assert.AreEqual("Ozone Cycle", mechanism.Name);
            Assert.AreEqual("The main ozone reactions", mechanism.Description);
            Assert.AreEqual(1, mechanism.ReactionCount);
            Assert.IsFalse(mechanism.Verified);
            Assert.AreEqual(0, mechanism.VerifiedVersionCount);
            Assert.IsNull(mechanism.LastVerifiedDate);

            CollectionAssert.AreEquivalent(new[] { "O3", "NO" }, summary.Species.Select(s => s.Name).ToList());
            Assert.AreEqual("Ozone", summary.Species.Single(s => s.Name == "O3").Description);
            Assert.AreEqual(1, summary.Reactions.Count);
            Assert.AreEqual("O3 Photolysis", summary.Reactions[0].Name);
            Assert.AreEqual("Ozone breaks up in light", summary.Reactions[0].Description);
            Assert.AreEqual("PHOTOLYSIS", summary.Reactions[0].ReactionType);
        }

        [TestMethod]
        public async Task GetFamilySummaries_PrivateFamily_OnlyForOwnerAndContributors()
        {
            var owner = await CreateUserAsync(Role.None);
            var contributor = await CreateUserAsync(Role.None);
            var stranger = await CreateUserAsync(Role.None);
            var family = await CreateFamilyWithMechanismAsync(owner, isPublic: false);
            await AddContributorAsync(family.Id, contributor, ContributorRole.Viewer);

            Assert.IsNull(await GetSummaryAsync(AnonymousClient, family.Id));
            Assert.IsNull(await GetSummaryAsync(CreateClient(true, stranger), family.Id));
            Assert.IsNotNull(await GetSummaryAsync(CreateClient(true, owner), family.Id));

            var asContributor = await GetSummaryAsync(CreateClient(true, contributor), family.Id);
            Assert.IsNotNull(asContributor);
            CollectionAssert.Contains(asContributor.ContributorIds, contributor.Id);
        }

        [TestMethod]
        public async Task GetFamilySummaries_VerifiedMechanism_MatchesFullFamily()
        {
            var owner = await CreateUserAsync(Role.None);
            var verifier = await CreateUserAsync(Role.Verifier);
            var family = await CreateFamilyWithMechanismAsync(owner, isPublic: true);
            var mechanismId = family.Mechanisms[0].Id;

            var verifierClient = CreateClient(true, verifier);
            var verifyResponse = await verifierClient.PostAsJsonAsync(
                $"/api/families/{family.Id}/mechanisms/{mechanismId}/verify",
                new VerifyMechanismRequest { Name = "Ozone-V1" });
            Assert.AreEqual(HttpStatusCode.OK, verifyResponse.StatusCode);

            // The frozen copy is not in the summary, and the mechanism is verified.
            var summary = await GetSummaryAsync(AnonymousClient, family.Id);
            var full = await AnonymousClient.GetFromJsonAsync<FamilyDto>($"/api/families/{family.Id}");
            Assert.IsNotNull(summary);
            Assert.IsNotNull(full);
            Assert.AreEqual(1, summary.Mechanisms.Count);
            Assert.AreEqual(mechanismId, summary.Mechanisms[0].Id);
            Assert.IsTrue(summary.Mechanisms[0].Verified);
            Assert.AreEqual(full.Mechanisms[0].VerifiedDate, summary.Mechanisms[0].VerifiedDate);
            Assert.AreEqual(full.Mechanisms[0].VerifiedBy, summary.Mechanisms[0].VerifiedBy);
            Assert.AreEqual(1, summary.Mechanisms[0].VerifiedVersionCount);
            Assert.AreEqual(summary.Mechanisms[0].VerifiedDate, summary.Mechanisms[0].LastVerifiedDate);

            // A change after the verification removes the verified status.
            await Task.Delay(10);
            full.Mechanisms[0].Description = "Changed after the verification";
            var updateResponse = await CreateClient(true, owner).PatchAsJsonAsync($"/api/families/{family.Id}", full);
            Assert.AreEqual(HttpStatusCode.NoContent, updateResponse.StatusCode);

            summary = await GetSummaryAsync(AnonymousClient, family.Id);
            Assert.IsNotNull(summary);
            Assert.AreEqual(1, summary.Mechanisms.Count);
            Assert.IsFalse(summary.Mechanisms[0].Verified);
            Assert.IsNull(summary.Mechanisms[0].VerifiedDate);
            Assert.IsNull(summary.Mechanisms[0].VerifiedBy);

            // The verified version still counts after the change.
            Assert.AreEqual(1, summary.Mechanisms[0].VerifiedVersionCount);
            Assert.IsNotNull(summary.Mechanisms[0].LastVerifiedDate);
        }
    }
}
