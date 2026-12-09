using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.Models.Dto;
using ChemistryCafeAPI.Models.Mappers;
using Microsoft.VisualStudio.TestTools.UnitTesting;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;

namespace ChemistryCafeAPI.Tests
{
    /// <summary>
    /// Tests the diff, update, and clone methods of the species and reaction
    /// groups. These tests do not use a database.
    /// </summary>
    [TestClass]
    public class GroupModelTests
    {
        private static SpeciesGroup BuildSpeciesGroup(params Species[] members)
        {
            var group = new SpeciesGroup
            {
                Id = Guid.NewGuid(),
                Name = "RO2",
                Description = "peroxy radicals",
                SortOrder = 3,
                OtherProperties = new Dictionary<string, JsonElement>
                {
                    ["cam_chem"] = JsonSerializer.SerializeToElement("RO2"),
                },
            };
            group.Members = members
                .Select(s => new SpeciesGroupMember { SpeciesGroupId = group.Id, SpeciesId = s.Id, Species = s })
                .ToList();
            return group;
        }

        [TestMethod]
        public void SpeciesGroup_IsDifferent_FindsEachChange()
        {
            var a = new Species { Id = Guid.NewGuid(), Name = "ALKO2" };
            var b = new Species { Id = Guid.NewGuid(), Name = "ISOPO2" };
            var group = BuildSpeciesGroup(a, b);

            SpeciesGroupDto Same() => group.ToDto();

            Assert.IsFalse(group.IsDifferent(Same()));

            var renamed = Same();
            renamed.Name = "ro2";
            Assert.IsTrue(group.IsDifferent(renamed), "The name comparison must use the case.");

            var described = Same();
            described.Description = "other";
            Assert.IsTrue(group.IsDifferent(described));

            var reordered = Same();
            reordered.SortOrder = 4;
            Assert.IsTrue(group.IsDifferent(reordered));

            var fewer = Same();
            fewer.SpeciesIds = new List<Guid> { a.Id };
            Assert.IsTrue(group.IsDifferent(fewer));

            var otherProps = Same();
            otherProps.OtherProperties = null;
            Assert.IsTrue(group.IsDifferent(otherProps));

            var shuffled = Same();
            shuffled.SpeciesIds = new List<Guid> { b.Id, a.Id };
            Assert.IsFalse(group.IsDifferent(shuffled), "The order of the members does not matter.");
        }

        [TestMethod]
        public void SpeciesGroup_UpdateFrom_AddsAndRemovesMembers()
        {
            var a = new Species { Id = Guid.NewGuid(), Name = "A" };
            var b = new Species { Id = Guid.NewGuid(), Name = "B" };
            var c = new Species { Id = Guid.NewGuid(), Name = "C" };
            var group = BuildSpeciesGroup(a, b);
            var removed = new List<SpeciesGroupMember>();

            var dto = group.ToDto();
            dto.Name = "VOC";
            dto.SortOrder = null;
            dto.SpeciesIds = new List<Guid> { b.Id, c.Id, c.Id };
            group.UpdateFrom(dto, new List<Species> { a, b, c }, removed.Add);

            Assert.AreEqual("VOC", group.Name);
            Assert.IsNull(group.SortOrder);
            CollectionAssert.AreEquivalent(new[] { b.Id, c.Id }, group.Members.Select(m => m.SpeciesId).ToList());
            Assert.AreEqual(1, removed.Count);
            Assert.AreEqual(a.Id, removed[0].SpeciesId);
        }

        [TestMethod]
        public void SpeciesGroup_Clone_MapsMembersToTheNewSpecies()
        {
            var a = new Species { Id = Guid.NewGuid(), Name = "A" };
            var b = new Species { Id = Guid.NewGuid(), Name = "B" };
            var group = BuildSpeciesGroup(a, b);
            var version = new FamilyVersion { Id = Guid.NewGuid() };
            var newA = new Species { Id = Guid.NewGuid(), Name = "A" };
            // B is not in the map, so the clone drops it.
            var speciesMap = new Dictionary<Guid, Species> { [a.Id] = newA };

            var cloned = group.Clone(version, speciesMap);

            Assert.AreNotEqual(group.Id, cloned.Id);
            Assert.AreEqual(group.Id, cloned.SourceObjectId);
            Assert.AreEqual(version.Id, cloned.FamilyVersionId);
            Assert.AreEqual(group.Name, cloned.Name);
            Assert.AreEqual(group.Description, cloned.Description);
            Assert.AreEqual(group.SortOrder, cloned.SortOrder);
            Assert.AreNotSame(group.OtherProperties, cloned.OtherProperties);
            Assert.AreEqual(1, cloned.Members.Count);
            Assert.AreEqual(newA.Id, cloned.Members.Single().SpeciesId);
            Assert.AreEqual(cloned.Id, cloned.Members.Single().SpeciesGroupId);
        }

        [TestMethod]
        public void ReactionGroup_IsDifferent_UpdateFrom_Clone()
        {
            var group = new ReactionGroup
            {
                Id = Guid.NewGuid(),
                Name = "odd-oxygen",
                SortOrder = 12,
            };

            Assert.IsFalse(group.IsDifferent(group.ToDto()));

            var dto = group.ToDto();
            dto.Name = "Odd-oxygen";
            dto.Description = "Ox";
            dto.SortOrder = 1;
            Assert.IsTrue(group.IsDifferent(dto));

            group.UpdateFrom(dto);
            Assert.IsFalse(group.IsDifferent(dto));
            Assert.AreEqual("Odd-oxygen", group.Name);

            var version = new FamilyVersion { Id = Guid.NewGuid() };
            var cloned = group.Clone(version);
            Assert.AreEqual(group.Id, cloned.SourceObjectId);
            Assert.AreEqual(version.Id, cloned.FamilyVersionId);
            Assert.AreEqual("Ox", cloned.Description);
            Assert.AreEqual(1, cloned.SortOrder);
        }

        [TestMethod]
        public void Reaction_GroupIsNotPartOfIsDifferent_ButUpdateFromSetsIt()
        {
            var groupId = Guid.NewGuid();
            var reaction = new Reaction { Id = Guid.NewGuid(), Name = "R1", ReactionType = "ARRHENIUS" };

            var dto = reaction.ToDto();
            dto.ReactionGroupId = groupId;

            Assert.IsFalse(reaction.IsDifferent(dto), "A group change must not change the mechanisms that use the reaction.");
            reaction.UpdateFrom(dto);
            Assert.AreEqual(groupId, reaction.ReactionGroupId);
            Assert.AreEqual(groupId, reaction.ToDto().ReactionGroupId);
        }

        [TestMethod]
        public void CloneSnapshot_CopiesGroupsAndLinksTheClonedReactions()
        {
            var version = new FamilyVersion { Id = Guid.NewGuid(), FamilyId = Guid.NewGuid() };
            var species = new Species { Id = Guid.NewGuid(), Name = "O3", FamilyVersionId = version.Id };
            var reactionGroup = new ReactionGroup { Id = Guid.NewGuid(), Name = "odd-oxygen", FamilyVersionId = version.Id };
            var grouped = new Reaction
            {
                Id = Guid.NewGuid(),
                Name = "grouped",
                ReactionType = "ARRHENIUS",
                ReactionGroupId = reactionGroup.Id,
                FamilyVersionId = version.Id,
            };
            var ungrouped = new Reaction { Id = Guid.NewGuid(), Name = "ungrouped", ReactionType = "ARRHENIUS", FamilyVersionId = version.Id };
            version.Species.Add(species);
            version.ReactionGroups.Add(reactionGroup);
            version.Reactions.Add(grouped);
            version.Reactions.Add(ungrouped);
            version.SpeciesGroups.Add(BuildSpeciesGroup(species));

            var (newVersion, speciesMap, _, reactionMap) = version.CloneSnapshot();

            ReactionGroup clonedReactionGroup = newVersion.ReactionGroups.Single();
            Assert.AreEqual(reactionGroup.Id, clonedReactionGroup.SourceObjectId);
            Assert.AreEqual(clonedReactionGroup.Id, reactionMap[grouped.Id].ReactionGroupId);
            Assert.IsNull(reactionMap[ungrouped.Id].ReactionGroupId);

            SpeciesGroup clonedSpeciesGroup = newVersion.SpeciesGroups.Single();
            Assert.AreEqual(newVersion.Id, clonedSpeciesGroup.FamilyVersionId);
            Assert.AreEqual(speciesMap[species.Id].Id, clonedSpeciesGroup.Members.Single().SpeciesId);
        }
    }
}
