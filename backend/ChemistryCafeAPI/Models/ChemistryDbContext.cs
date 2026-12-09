using System;
using System.Collections.Generic;
using System.Diagnostics.CodeAnalysis;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Pomelo.EntityFrameworkCore.MySql.Scaffolding.Internal;

namespace ChemistryCafeAPI.Models;

public partial class ChemistryDbContext : DbContext
{
    /// <summary>
    /// Compares the content of an OtherProperties dictionary. Without it, EF
    /// compares the dictionary by reference, and it writes the column on each
    /// save that assigns a new dictionary, also when the content is the same.
    /// </summary>
    private static readonly ValueComparer<Dictionary<string, JsonElement>?> OtherPropertiesComparer = new(
        (a, b) => PropertyComparisonHelper.AreEqual(a, b),
        // AreEqual treats null and empty as equal, and 1 and 1.0 as equal, so
        // the hash uses only the count.
        v => v == null ? 0 : v.Count,
        v => PropertyComparisonHelper.CloneDictionary(v));

    public ChemistryDbContext(DbContextOptions<ChemistryDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<User> Users { get; set; }
    public virtual DbSet<UserPreferences> UserPreferences { get; set; }
    public virtual DbSet<Family> Families { get; set; }
    public virtual DbSet<FamilyVersion> FamilyVersions { get; set; }
    public virtual DbSet<Species> Species { get; set; }
    public virtual DbSet<Phase> Phases { get; set; }
    public virtual DbSet<SpeciesGroup> SpeciesGroups { get; set; }
    public virtual DbSet<SpeciesGroupMember> SpeciesGroupMembers { get; set; }
    public virtual DbSet<ReactionGroup> ReactionGroups { get; set; }
    public virtual DbSet<Mechanism> Mechanisms { get; set; }
    public virtual DbSet<Reaction> Reactions { get; set; }
    public virtual DbSet<Reactant> Reactants { get; set; }
    public virtual DbSet<Product> Products { get; set; }
    public virtual DbSet<FamilyContributor> FamilyContributors { get; set; }
    public virtual DbSet<VerifiedMechanismVersion> VerifiedMechanismVersions { get; set; }
    public virtual DbSet<ChangeSet> ChangeSets { get; set; }
    public virtual DbSet<ChangeEntry> ChangeEntries { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // User preferences share the user primary key (one-to-one).
        modelBuilder.Entity<UserPreferences>()
            .HasOne(p => p.User)
            .WithOne()
            .HasForeignKey<UserPreferences>(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Configure Family and FamilyVersion Relations
        modelBuilder.Entity<Family>()
            .HasOne(f => f.Owner)
            .WithMany()
            .HasForeignKey(f => f.OwnerId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Family>()
            .HasOne(f => f.CurrentVersion)
            .WithMany()
            .HasForeignKey(f => f.CurrentVersionId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<FamilyVersion>()
            .HasOne(fv => fv.Family)
            .WithMany(f => f.Versions)
            .HasForeignKey(fv => fv.FamilyId)
            .OnDelete(DeleteBehavior.Cascade);

        // Configure FamilyContributors Relations
        modelBuilder.Entity<FamilyContributor>()
            .HasKey(fc => new { fc.FamilyId, fc.UserId });

        modelBuilder.Entity<FamilyContributor>()
            .HasOne(fc => fc.Family)
            .WithMany(f => f.Contributors)
            .HasForeignKey(fc => fc.FamilyId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<FamilyContributor>()
            .HasOne(fc => fc.User)
            .WithMany()
            .HasForeignKey(fc => fc.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        // Configure Species Relations
        modelBuilder.Entity<Species>()
            .Property(s => s.OtherProperties)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(v, (JsonSerializerOptions?)null) ?? new Dictionary<string, JsonElement>(),
                OtherPropertiesComparer);

        modelBuilder.Entity<Species>()
            .HasOne(s => s.FamilyVersion)
            .WithMany(fv => fv.Species)
            .HasForeignKey(s => s.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Configure Reaction Relations
        modelBuilder.Entity<Reaction>()
            .Property(s => s.OtherProperties)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(v, (JsonSerializerOptions?)null) ?? new Dictionary<string, JsonElement>(),
                OtherPropertiesComparer);
        
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.FamilyVersion)
            .WithMany(fv => fv.Reactions)
            .HasForeignKey(r => r.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Arrhenius parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Arrhenius)
            .WithOne(a => a.Reaction)
            .HasForeignKey<ArrheniusParameters>(a => a.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Tunneling parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Tunneling)
            .WithOne(t => t.Reaction)
            .HasForeignKey<TunnelingParameters>(t => t.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Troe parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Troe)
            .WithOne(t => t.Reaction)
            .HasForeignKey<TroeParameters>(t => t.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Ternary Chemical Activation parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.TernaryChemicalActivation)
            .WithOne(t => t.Reaction)
            .HasForeignKey<TernaryChemicalActivationParameters>(t => t.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Branched (no RO2) parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Branched)
            .WithOne(b => b.Reaction)
            .HasForeignKey<BranchedParameters>(b => b.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Taylor Series parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.TaylorSeries)
            .WithOne(t => t.Reaction)
            .HasForeignKey<TaylorSeriesParameters>(t => t.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<TaylorSeriesParameters>()
            .Property(t => t.TaylorCoefficients)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<List<double>>(v, (JsonSerializerOptions?)null));

        // Surface parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Surface)
            .WithOne(s => s.Reaction)
            .HasForeignKey<SurfaceParameters>(s => s.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Emission parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Emission)
            .WithOne(e => e.Reaction)
            .HasForeignKey<EmissionParameters>(e => e.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // First Order Loss parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.FirstOrderLoss)
            .WithOne(f => f.Reaction)
            .HasForeignKey<FirstOrderLossParameters>(f => f.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Photolysis parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.Photolysis)
            .WithOne(p => p.Reaction)
            .HasForeignKey<PhotolysisParameters>(p => p.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        // User Defined parameters share the reaction primary key (one-to-one).
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.UserDefined)
            .WithOne(u => u.Reaction)
            .HasForeignKey<UserDefinedParameters>(u => u.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Reactant>()
            .HasOne(r => r.Species)
            .WithMany(s => s.AsReactant)
            .HasForeignKey(r => r.SpeciesId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Reactant>()
            .HasOne(r => r.Reaction)
            .WithMany(r => r.Reactants)
            .HasForeignKey(r => r.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Product>()
            .HasOne(p => p.Species)
            .WithMany(s => s.AsProduct)
            .HasForeignKey(p => p.SpeciesId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Product>()
            .HasOne(p => p.Reaction)
            .WithMany(r => r.Products)
            .HasForeignKey(p => p.ReactionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.GasPhase)
            .WithMany(p => p.AsGasPhase)
            .HasForeignKey(r => r.GasPhaseId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.GasPhaseSpecies)
            .WithMany(p => p.AsGasPhaseSpecies)
            .HasForeignKey(r => r.GasPhaseSpeciesId)
            .OnDelete(DeleteBehavior.SetNull);

        // Configure Mechanism relationships
        modelBuilder.Entity<Mechanism>()
            .Property(s => s.OtherProperties)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(v, (JsonSerializerOptions?)null) ?? new Dictionary<string, JsonElement>(),
                OtherPropertiesComparer);
        
        modelBuilder.Entity<Mechanism>()
            .HasOne(m => m.Family)
            .WithMany(f => f.Mechanisms)
            .HasForeignKey(m => m.FamilyId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Mechanism>()
            .HasOne(m => m.FamilyVersion)
            .WithMany()
            .HasForeignKey(m => m.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Mechanism>()
            .HasMany(m => m.Species)
            .WithMany(r => r.Mechanisms)
            .UsingEntity<MechanismSpecies>();

        modelBuilder.Entity<Mechanism>()
            .HasMany(m => m.Reactions)
            .WithMany(r => r.Mechanisms)
            .UsingEntity<MechanismReaction>();

        modelBuilder.Entity<Mechanism>()
            .HasMany(m => m.Phases)
            .WithMany(p => p.Mechanisms)
            .UsingEntity<MechanismPhase>();

        // Configure Phase relationships
        modelBuilder.Entity<Phase>()
            .Property(s => s.OtherProperties)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(v, (JsonSerializerOptions?)null) ?? new Dictionary<string, JsonElement>(),
                OtherPropertiesComparer);
        
        modelBuilder.Entity<Phase>()
            .HasMany(p => p.Species)
            .WithMany(s => s.Phases)
            .UsingEntity<PhaseSpecies>(
                right => right.HasOne(ps => ps.Species).WithMany(s => s.PhaseSpecies).HasForeignKey(ps => ps.SpeciesId),
                left => left.HasOne(ps => ps.Phase).WithMany(p => p.PhaseSpecies).HasForeignKey(ps => ps.PhasesId),
                join => join.HasKey(ps => new { ps.PhasesId, ps.SpeciesId }));

        modelBuilder.Entity<Phase>()
            .HasOne(p => p.FamilyVersion)
            .WithMany(fv => fv.Phases)
            .HasForeignKey(p => p.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        // Configure group relationships
        modelBuilder.Entity<SpeciesGroup>()
            .Property(g => g.OtherProperties)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(v, (JsonSerializerOptions?)null) ?? new Dictionary<string, JsonElement>(),
                OtherPropertiesComparer);

        modelBuilder.Entity<SpeciesGroup>()
            .HasOne(g => g.FamilyVersion)
            .WithMany(fv => fv.SpeciesGroups)
            .HasForeignKey(g => g.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<SpeciesGroupMember>()
            .HasKey(m => new { m.SpeciesGroupId, m.SpeciesId });

        // A deleted group or a deleted species removes the membership rows.
        modelBuilder.Entity<SpeciesGroupMember>()
            .HasOne(m => m.SpeciesGroup)
            .WithMany(g => g.Members)
            .HasForeignKey(m => m.SpeciesGroupId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<SpeciesGroupMember>()
            .HasOne(m => m.Species)
            .WithMany(s => s.GroupMemberships)
            .HasForeignKey(m => m.SpeciesId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ReactionGroup>()
            .Property(g => g.OtherProperties)
            .HasConversion(
                v => JsonSerializer.Serialize(v, (JsonSerializerOptions?)null),
                v => JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(v, (JsonSerializerOptions?)null) ?? new Dictionary<string, JsonElement>(),
                OtherPropertiesComparer);

        modelBuilder.Entity<ReactionGroup>()
            .HasOne(g => g.FamilyVersion)
            .WithMany(fv => fv.ReactionGroups)
            .HasForeignKey(g => g.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        // A deleted group leaves its reactions with no group.
        modelBuilder.Entity<Reaction>()
            .HasOne(r => r.ReactionGroup)
            .WithMany(g => g.Reactions)
            .HasForeignKey(r => r.ReactionGroupId)
            .OnDelete(DeleteBehavior.SetNull);

        // Configure composite keys
        modelBuilder.Entity<Reactant>()
            .HasKey(r => new { r.ReactionId, r.SpeciesId });

        modelBuilder.Entity<Product>()
            .HasKey(r => new { r.ReactionId, r.SpeciesId });

        // Configure VerifiedMechanismVersion relationships
        modelBuilder.Entity<VerifiedMechanismVersion>()
            .HasOne(v => v.Family)
            .WithMany(f => f.VerifiedVersions)
            .HasForeignKey(v => v.FamilyId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<VerifiedMechanismVersion>()
            .HasOne(v => v.FamilyVersion)
            .WithMany()
            .HasForeignKey(v => v.FamilyVersionId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<VerifiedMechanismVersion>()
            .HasOne(v => v.Mechanism)
            .WithMany(m => m.VerifiedVersions)
            .HasForeignKey(v => v.MechanismId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<VerifiedMechanismVersion>()
            .HasOne(v => v.Verifier)
            .WithMany()
            .HasForeignKey(v => v.VerifierId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<VerifiedMechanismVersion>()
            .HasOne(v => v.DeprecatedBy)
            .WithMany()
            .HasForeignKey(v => v.DeprecatedById)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<VerifiedMechanismVersion>()
            .HasOne(v => v.ArchivedBy)
            .WithMany()
            .HasForeignKey(v => v.ArchivedById)
            .OnDelete(DeleteBehavior.SetNull);

        // Configure ChangeSet
        modelBuilder.Entity<ChangeSet>()
            .HasOne(cs => cs.Family)
            .WithMany()
            .HasForeignKey(cs => cs.FamilyId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ChangeSet>()
            .HasOne(cs => cs.User)
            .WithMany()
            .HasForeignKey(cs => cs.UserId)
            .OnDelete(DeleteBehavior.SetNull);

        modelBuilder.Entity<ChangeSet>()
            .HasIndex(cs => new { cs.FamilyId, cs.Timestamp });

        // Configure ChangeEntry
        modelBuilder.Entity<ChangeEntry>()
            .HasOne(ce => ce.ChangeSet)
            .WithMany(cs => cs.Entries)
            .HasForeignKey(ce => ce.ChangeSetId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<ChangeEntry>()
            .Property(ce => ce.TargetType)
            .HasConversion<string>();

        modelBuilder.Entity<ChangeEntry>()
            .Property(ce => ce.Action)
            .HasConversion<string>();

        modelBuilder.Entity<ChangeEntry>()
            .HasIndex(ce => new { ce.TargetType, ce.TargetId });
    }

    /// <summary>
    /// Executes a bulk delete on relational databases, or falls back to removing tracked entities
    /// and saving changes when using the EF Core in-memory database provider.
    /// </summary>
    public async Task<int> ExecuteDeleteAsync<TEntity>(
        IQueryable<TEntity> query,
        CancellationToken cancellationToken = default)
        where TEntity : class
    {
        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.InMemory")
        {
            var entities = await query.ToListAsync(cancellationToken);
            RemoveRange(entities);
            return await SaveChangesAsync(cancellationToken);
        }

        return await query.ExecuteDeleteAsync(cancellationToken);
    }

    /// <summary>
    /// Executes a bulk delete for entities matching the predicate on relational databases,
    /// or falls back to removing tracked entities and saving changes for the in-memory provider.
    /// </summary>
    public Task<int> ExecuteDeleteAsync<TEntity>(
        System.Linq.Expressions.Expression<Func<TEntity, bool>> predicate,
        CancellationToken cancellationToken = default)
        where TEntity : class
    {
        return ExecuteDeleteAsync(Set<TEntity>().Where(predicate), cancellationToken);
    }
}
