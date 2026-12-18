using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ChemistryCafeAPI.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Users",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Username = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    Role = table.Column<int>(type: "integer", nullable: false),
                    FirstName = table.Column<string>(type: "text", nullable: true),
                    LastName = table.Column<string>(type: "text", nullable: true),
                    Email = table.Column<string>(type: "text", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    GoogleId = table.Column<string>(type: "text", nullable: true),
                    OrcidId = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Users", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "UserPreferences",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ArrheniusRateUnits = table.Column<int>(type: "integer", nullable: false),
                    BranchedRateUnits = table.Column<int>(type: "integer", nullable: false),
                    TaylorSeriesRateUnits = table.Column<int>(type: "integer", nullable: false),
                    TernaryChemicalActivationRateUnits = table.Column<int>(type: "integer", nullable: false),
                    TernaryChemicalActivationJpl19RateUnits = table.Column<int>(type: "integer", nullable: false),
                    TroeRateUnits = table.Column<int>(type: "integer", nullable: false),
                    TunnelingRateUnits = table.Column<int>(type: "integer", nullable: false),
                    ActivationParameter = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserPreferences", x => x.UserId);
                    table.ForeignKey(
                        name: "FK_UserPreferences_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ArrheniusParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    A = table.Column<double>(type: "double precision", nullable: true),
                    B = table.Column<double>(type: "double precision", nullable: true),
                    C = table.Column<double>(type: "double precision", nullable: true),
                    Ea = table.Column<double>(type: "double precision", nullable: true),
                    D = table.Column<double>(type: "double precision", nullable: true),
                    E = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ArrheniusParameters", x => x.ReactionId);
                });

            migrationBuilder.CreateTable(
                name: "BranchedParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    X = table.Column<double>(type: "double precision", nullable: true),
                    Y = table.Column<double>(type: "double precision", nullable: true),
                    A0 = table.Column<double>(type: "double precision", nullable: true),
                    N = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BranchedParameters", x => x.ReactionId);
                });

            migrationBuilder.CreateTable(
                name: "ChangeEntries",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ChangeSetId = table.Column<Guid>(type: "uuid", nullable: false),
                    TargetType = table.Column<string>(type: "text", nullable: false),
                    TargetId = table.Column<Guid>(type: "uuid", nullable: false),
                    TargetName = table.Column<string>(type: "text", nullable: false),
                    Action = table.Column<string>(type: "text", nullable: false),
                    Before = table.Column<string>(type: "text", nullable: true),
                    After = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChangeEntries", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ChangeSets",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    FamilyId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: true),
                    Timestamp = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Note = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ChangeSets", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ChangeSets_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "EmissionParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    ScalingFactor = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EmissionParameters", x => x.ReactionId);
                });

            migrationBuilder.CreateTable(
                name: "Families",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    IsPublic = table.Column<bool>(type: "boolean", nullable: false),
                    IsArchived = table.Column<bool>(type: "boolean", nullable: false),
                    OwnerId = table.Column<Guid>(type: "uuid", nullable: false),
                    CurrentVersionId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Families", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Families_Users_OwnerId",
                        column: x => x.OwnerId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "FamilyContributors",
                columns: table => new
                {
                    FamilyId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Role = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FamilyContributors", x => new { x.FamilyId, x.UserId });
                    table.ForeignKey(
                        name: "FK_FamilyContributors_Families_FamilyId",
                        column: x => x.FamilyId,
                        principalTable: "Families",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_FamilyContributors_Users_UserId",
                        column: x => x.UserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "FamilyVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    FamilyId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FamilyVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_FamilyVersions_Families_FamilyId",
                        column: x => x.FamilyId,
                        principalTable: "Families",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Mechanisms",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceObjectId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    OtherProperties = table.Column<string>(type: "json", nullable: true),
                    FamilyId = table.Column<Guid>(type: "uuid", nullable: false),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Mechanisms", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Mechanisms_Families_FamilyId",
                        column: x => x.FamilyId,
                        principalTable: "Families",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Mechanisms_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Phases",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceObjectId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    OtherProperties = table.Column<string>(type: "json", nullable: true),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Phases", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Phases_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "ReactionGroups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceObjectId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    SortOrder = table.Column<int>(type: "integer", nullable: true),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReactionGroups", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ReactionGroups_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Species",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    AbsoluteTolerance = table.Column<double>(type: "double precision", nullable: true),
                    ConstantConcentration = table.Column<double>(type: "double precision", nullable: true),
                    ConstantMixingRatio = table.Column<double>(type: "double precision", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    SourceObjectId = table.Column<Guid>(type: "uuid", nullable: true),
                    IsThirdBody = table.Column<bool>(type: "boolean", nullable: true),
                    MolecularWeight = table.Column<double>(type: "double precision", nullable: true),
                    Name = table.Column<string>(type: "text", nullable: false),
                    OtherProperties = table.Column<string>(type: "json", nullable: true),
                    UpdatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Species", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Species_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SpeciesGroups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceObjectId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    SortOrder = table.Column<int>(type: "integer", nullable: true),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SpeciesGroups", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SpeciesGroups_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "VerifiedMechanismVersions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    FamilyId = table.Column<Guid>(type: "uuid", nullable: false),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceMechanismId = table.Column<Guid>(type: "uuid", nullable: true),
                    MechanismId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: false),
                    Notes = table.Column<string>(type: "text", nullable: true),
                    VerifiedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    VerifierId = table.Column<Guid>(type: "uuid", nullable: false),
                    IsDeprecated = table.Column<bool>(type: "boolean", nullable: false),
                    DeprecationReason = table.Column<string>(type: "text", nullable: true),
                    DeprecatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    DeprecatedById = table.Column<Guid>(type: "uuid", nullable: true),
                    BetterVersionId = table.Column<Guid>(type: "uuid", nullable: true),
                    DeprecationHistoryJson = table.Column<string>(type: "json", nullable: true),
                    IsArchived = table.Column<bool>(type: "boolean", nullable: false),
                    ArchivedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ArchivedById = table.Column<Guid>(type: "uuid", nullable: true),
                    OriginalFamilyId = table.Column<Guid>(type: "uuid", nullable: true),
                    OriginalFamilyName = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true),
                    OriginalOwnerId = table.Column<Guid>(type: "uuid", nullable: true),
                    OriginalOwnerUsername = table.Column<string>(type: "character varying(255)", maxLength: 255, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VerifiedMechanismVersions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VerifiedMechanismVersions_Families_FamilyId",
                        column: x => x.FamilyId,
                        principalTable: "Families",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_VerifiedMechanismVersions_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_VerifiedMechanismVersions_Mechanisms_MechanismId",
                        column: x => x.MechanismId,
                        principalTable: "Mechanisms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_VerifiedMechanismVersions_Users_ArchivedById",
                        column: x => x.ArchivedById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_VerifiedMechanismVersions_Users_DeprecatedById",
                        column: x => x.DeprecatedById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_VerifiedMechanismVersions_Users_VerifierId",
                        column: x => x.VerifierId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "MechanismPhase",
                columns: table => new
                {
                    MechanismId = table.Column<Guid>(type: "uuid", nullable: false),
                    PhaseId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MechanismPhase", x => new { x.MechanismId, x.PhaseId });
                    table.ForeignKey(
                        name: "FK_MechanismPhase_Mechanisms_MechanismId",
                        column: x => x.MechanismId,
                        principalTable: "Mechanisms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MechanismPhase_Phases_PhaseId",
                        column: x => x.PhaseId,
                        principalTable: "Phases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MechanismSpecies",
                columns: table => new
                {
                    MechanismId = table.Column<Guid>(type: "uuid", nullable: false),
                    SpeciesId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MechanismSpecies", x => new { x.MechanismId, x.SpeciesId });
                    table.ForeignKey(
                        name: "FK_MechanismSpecies_Mechanisms_MechanismId",
                        column: x => x.MechanismId,
                        principalTable: "Mechanisms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MechanismSpecies_Species_SpeciesId",
                        column: x => x.SpeciesId,
                        principalTable: "Species",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PhaseSpecies",
                columns: table => new
                {
                    PhasesId = table.Column<Guid>(type: "uuid", nullable: false),
                    SpeciesId = table.Column<Guid>(type: "uuid", nullable: false),
                    DiffusionCoefficient = table.Column<double>(type: "double precision", nullable: true),
                    Density = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PhaseSpecies", x => new { x.PhasesId, x.SpeciesId });
                    table.ForeignKey(
                        name: "FK_PhaseSpecies_Phases_PhasesId",
                        column: x => x.PhasesId,
                        principalTable: "Phases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_PhaseSpecies_Species_SpeciesId",
                        column: x => x.SpeciesId,
                        principalTable: "Species",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Reactions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceObjectId = table.Column<Guid>(type: "uuid", nullable: true),
                    CreatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    ReactionType = table.Column<string>(type: "text", nullable: false),
                    Description = table.Column<string>(type: "text", nullable: true),
                    OtherProperties = table.Column<string>(type: "json", nullable: true),
                    GasPhaseId = table.Column<Guid>(type: "uuid", nullable: true),
                    GasPhaseSpeciesId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReactionGroupId = table.Column<Guid>(type: "uuid", nullable: true),
                    FamilyVersionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Reactions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Reactions_FamilyVersions_FamilyVersionId",
                        column: x => x.FamilyVersionId,
                        principalTable: "FamilyVersions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Reactions_Phases_GasPhaseId",
                        column: x => x.GasPhaseId,
                        principalTable: "Phases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Reactions_ReactionGroups_ReactionGroupId",
                        column: x => x.ReactionGroupId,
                        principalTable: "ReactionGroups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_Reactions_Species_GasPhaseSpeciesId",
                        column: x => x.GasPhaseSpeciesId,
                        principalTable: "Species",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateTable(
                name: "SpeciesGroupMembers",
                columns: table => new
                {
                    SpeciesGroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    SpeciesId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SpeciesGroupMembers", x => new { x.SpeciesGroupId, x.SpeciesId });
                    table.ForeignKey(
                        name: "FK_SpeciesGroupMembers_SpeciesGroups_SpeciesGroupId",
                        column: x => x.SpeciesGroupId,
                        principalTable: "SpeciesGroups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_SpeciesGroupMembers_Species_SpeciesId",
                        column: x => x.SpeciesId,
                        principalTable: "Species",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "FirstOrderLossParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    ScalingFactor = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_FirstOrderLossParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_FirstOrderLossParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "MechanismReaction",
                columns: table => new
                {
                    MechanismId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_MechanismReaction", x => new { x.MechanismId, x.ReactionId });
                    table.ForeignKey(
                        name: "FK_MechanismReaction_Mechanisms_MechanismId",
                        column: x => x.MechanismId,
                        principalTable: "Mechanisms",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_MechanismReaction_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "PhotolysisParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    ScalingFactor = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PhotolysisParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_PhotolysisParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Products",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    SpeciesId = table.Column<Guid>(type: "uuid", nullable: false),
                    Coefficient = table.Column<double>(type: "double precision", nullable: false),
                    Branch = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Products", x => new { x.ReactionId, x.SpeciesId });
                    table.ForeignKey(
                        name: "FK_Products_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Products_Species_SpeciesId",
                        column: x => x.SpeciesId,
                        principalTable: "Species",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Reactants",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    SpeciesId = table.Column<Guid>(type: "uuid", nullable: false),
                    Coefficient = table.Column<double>(type: "double precision", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Reactants", x => new { x.ReactionId, x.SpeciesId });
                    table.ForeignKey(
                        name: "FK_Reactants_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_Reactants_Species_SpeciesId",
                        column: x => x.SpeciesId,
                        principalTable: "Species",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "SurfaceParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    ReactionProbability = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SurfaceParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_SurfaceParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TaylorSeriesParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    A = table.Column<double>(type: "double precision", nullable: true),
                    B = table.Column<double>(type: "double precision", nullable: true),
                    C = table.Column<double>(type: "double precision", nullable: true),
                    Ea = table.Column<double>(type: "double precision", nullable: true),
                    D = table.Column<double>(type: "double precision", nullable: true),
                    E = table.Column<double>(type: "double precision", nullable: true),
                    TaylorCoefficients = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaylorSeriesParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_TaylorSeriesParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TernaryChemicalActivationJpl19Parameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    K0A = table.Column<double>(type: "double precision", nullable: true),
                    K0B = table.Column<double>(type: "double precision", nullable: true),
                    K0C = table.Column<double>(type: "double precision", nullable: true),
                    K0D = table.Column<double>(type: "double precision", nullable: true),
                    KinfA = table.Column<double>(type: "double precision", nullable: true),
                    KinfB = table.Column<double>(type: "double precision", nullable: true),
                    KinfC = table.Column<double>(type: "double precision", nullable: true),
                    KinfD = table.Column<double>(type: "double precision", nullable: true),
                    KintA = table.Column<double>(type: "double precision", nullable: true),
                    KintB = table.Column<double>(type: "double precision", nullable: true),
                    KintC = table.Column<double>(type: "double precision", nullable: true),
                    KintD = table.Column<double>(type: "double precision", nullable: true),
                    Fc = table.Column<double>(type: "double precision", nullable: true),
                    N = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TernaryChemicalActivationJpl19Parameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_TernaryChemicalActivationJpl19Parameters_Reactions_Reaction~",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TernaryChemicalActivationParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    K0A = table.Column<double>(type: "double precision", nullable: true),
                    K0B = table.Column<double>(type: "double precision", nullable: true),
                    K0C = table.Column<double>(type: "double precision", nullable: true),
                    KinfA = table.Column<double>(type: "double precision", nullable: true),
                    KinfB = table.Column<double>(type: "double precision", nullable: true),
                    KinfC = table.Column<double>(type: "double precision", nullable: true),
                    Fc = table.Column<double>(type: "double precision", nullable: true),
                    N = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TernaryChemicalActivationParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_TernaryChemicalActivationParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TroeParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    K0A = table.Column<double>(type: "double precision", nullable: true),
                    K0B = table.Column<double>(type: "double precision", nullable: true),
                    K0C = table.Column<double>(type: "double precision", nullable: true),
                    KinfA = table.Column<double>(type: "double precision", nullable: true),
                    KinfB = table.Column<double>(type: "double precision", nullable: true),
                    KinfC = table.Column<double>(type: "double precision", nullable: true),
                    Fc = table.Column<double>(type: "double precision", nullable: true),
                    N = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TroeParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_TroeParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "TunnelingParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    A = table.Column<double>(type: "double precision", nullable: true),
                    B = table.Column<double>(type: "double precision", nullable: true),
                    C = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TunnelingParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_TunnelingParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "UserDefinedParameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "uuid", nullable: false),
                    ScalingFactor = table.Column<double>(type: "double precision", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_UserDefinedParameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_UserDefinedParameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ChangeEntries_ChangeSetId",
                table: "ChangeEntries",
                column: "ChangeSetId");

            migrationBuilder.CreateIndex(
                name: "IX_ChangeEntries_TargetType_TargetId",
                table: "ChangeEntries",
                columns: new[] { "TargetType", "TargetId" });

            migrationBuilder.CreateIndex(
                name: "IX_ChangeSets_FamilyId_Timestamp",
                table: "ChangeSets",
                columns: new[] { "FamilyId", "Timestamp" });

            migrationBuilder.CreateIndex(
                name: "IX_ChangeSets_UserId",
                table: "ChangeSets",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Families_CurrentVersionId",
                table: "Families",
                column: "CurrentVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_Families_OwnerId",
                table: "Families",
                column: "OwnerId");

            migrationBuilder.CreateIndex(
                name: "IX_FamilyContributors_UserId",
                table: "FamilyContributors",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_FamilyVersions_FamilyId",
                table: "FamilyVersions",
                column: "FamilyId");

            migrationBuilder.CreateIndex(
                name: "IX_MechanismPhase_PhaseId",
                table: "MechanismPhase",
                column: "PhaseId");

            migrationBuilder.CreateIndex(
                name: "IX_MechanismReaction_ReactionId",
                table: "MechanismReaction",
                column: "ReactionId");

            migrationBuilder.CreateIndex(
                name: "IX_Mechanisms_FamilyId",
                table: "Mechanisms",
                column: "FamilyId");

            migrationBuilder.CreateIndex(
                name: "IX_Mechanisms_FamilyVersionId",
                table: "Mechanisms",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_MechanismSpecies_SpeciesId",
                table: "MechanismSpecies",
                column: "SpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_Phases_FamilyVersionId",
                table: "Phases",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_PhaseSpecies_SpeciesId",
                table: "PhaseSpecies",
                column: "SpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_Products_SpeciesId",
                table: "Products",
                column: "SpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_Reactants_SpeciesId",
                table: "Reactants",
                column: "SpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_ReactionGroups_FamilyVersionId",
                table: "ReactionGroups",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_Reactions_FamilyVersionId",
                table: "Reactions",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_Reactions_GasPhaseId",
                table: "Reactions",
                column: "GasPhaseId");

            migrationBuilder.CreateIndex(
                name: "IX_Reactions_GasPhaseSpeciesId",
                table: "Reactions",
                column: "GasPhaseSpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_Reactions_ReactionGroupId",
                table: "Reactions",
                column: "ReactionGroupId");

            migrationBuilder.CreateIndex(
                name: "IX_Species_FamilyVersionId",
                table: "Species",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_SpeciesGroupMembers_SpeciesId",
                table: "SpeciesGroupMembers",
                column: "SpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_SpeciesGroups_FamilyVersionId",
                table: "SpeciesGroups",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "idx_users_username",
                table: "Users",
                column: "Username",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_VerifiedMechanismVersions_ArchivedById",
                table: "VerifiedMechanismVersions",
                column: "ArchivedById");

            migrationBuilder.CreateIndex(
                name: "IX_VerifiedMechanismVersions_DeprecatedById",
                table: "VerifiedMechanismVersions",
                column: "DeprecatedById");

            migrationBuilder.CreateIndex(
                name: "IX_VerifiedMechanismVersions_FamilyId",
                table: "VerifiedMechanismVersions",
                column: "FamilyId");

            migrationBuilder.CreateIndex(
                name: "IX_VerifiedMechanismVersions_FamilyVersionId",
                table: "VerifiedMechanismVersions",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_VerifiedMechanismVersions_MechanismId",
                table: "VerifiedMechanismVersions",
                column: "MechanismId");

            migrationBuilder.CreateIndex(
                name: "IX_VerifiedMechanismVersions_VerifierId",
                table: "VerifiedMechanismVersions",
                column: "VerifierId");

            migrationBuilder.AddForeignKey(
                name: "FK_ArrheniusParameters_Reactions_ReactionId",
                table: "ArrheniusParameters",
                column: "ReactionId",
                principalTable: "Reactions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_BranchedParameters_Reactions_ReactionId",
                table: "BranchedParameters",
                column: "ReactionId",
                principalTable: "Reactions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ChangeEntries_ChangeSets_ChangeSetId",
                table: "ChangeEntries",
                column: "ChangeSetId",
                principalTable: "ChangeSets",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ChangeSets_Families_FamilyId",
                table: "ChangeSets",
                column: "FamilyId",
                principalTable: "Families",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_EmissionParameters_Reactions_ReactionId",
                table: "EmissionParameters",
                column: "ReactionId",
                principalTable: "Reactions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_Families_FamilyVersions_CurrentVersionId",
                table: "Families",
                column: "CurrentVersionId",
                principalTable: "FamilyVersions",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_FamilyVersions_Families_FamilyId",
                table: "FamilyVersions");

            migrationBuilder.DropTable(
                name: "ArrheniusParameters");

            migrationBuilder.DropTable(
                name: "BranchedParameters");

            migrationBuilder.DropTable(
                name: "ChangeEntries");

            migrationBuilder.DropTable(
                name: "EmissionParameters");

            migrationBuilder.DropTable(
                name: "FamilyContributors");

            migrationBuilder.DropTable(
                name: "FirstOrderLossParameters");

            migrationBuilder.DropTable(
                name: "MechanismPhase");

            migrationBuilder.DropTable(
                name: "MechanismReaction");

            migrationBuilder.DropTable(
                name: "MechanismSpecies");

            migrationBuilder.DropTable(
                name: "PhaseSpecies");

            migrationBuilder.DropTable(
                name: "PhotolysisParameters");

            migrationBuilder.DropTable(
                name: "Products");

            migrationBuilder.DropTable(
                name: "Reactants");

            migrationBuilder.DropTable(
                name: "SpeciesGroupMembers");

            migrationBuilder.DropTable(
                name: "SurfaceParameters");

            migrationBuilder.DropTable(
                name: "TaylorSeriesParameters");

            migrationBuilder.DropTable(
                name: "TernaryChemicalActivationJpl19Parameters");

            migrationBuilder.DropTable(
                name: "TernaryChemicalActivationParameters");

            migrationBuilder.DropTable(
                name: "TroeParameters");

            migrationBuilder.DropTable(
                name: "TunnelingParameters");

            migrationBuilder.DropTable(
                name: "UserDefinedParameters");

            migrationBuilder.DropTable(
                name: "UserPreferences");

            migrationBuilder.DropTable(
                name: "VerifiedMechanismVersions");

            migrationBuilder.DropTable(
                name: "ChangeSets");

            migrationBuilder.DropTable(
                name: "SpeciesGroups");

            migrationBuilder.DropTable(
                name: "Reactions");

            migrationBuilder.DropTable(
                name: "Mechanisms");

            migrationBuilder.DropTable(
                name: "Phases");

            migrationBuilder.DropTable(
                name: "ReactionGroups");

            migrationBuilder.DropTable(
                name: "Species");

            migrationBuilder.DropTable(
                name: "Families");

            migrationBuilder.DropTable(
                name: "FamilyVersions");

            migrationBuilder.DropTable(
                name: "Users");
        }
    }
}
