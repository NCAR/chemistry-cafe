using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ChemistryCafeAPI.Migrations
{
    /// <inheritdoc />
    public partial class AddSpeciesAndReactionGroups : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ReactionGroupId",
                table: "Reactions",
                type: "char(36)",
                nullable: true,
                collation: "ascii_general_ci");

            migrationBuilder.CreateTable(
                name: "ReactionGroups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci"),
                    SourceObjectId = table.Column<Guid>(type: "char(36)", nullable: true, collation: "ascii_general_ci"),
                    CreatedDate = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    Name = table.Column<string>(type: "longtext", nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    Description = table.Column<string>(type: "longtext", nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    SortOrder = table.Column<int>(type: "int", nullable: true),
                    OtherProperties = table.Column<string>(type: "json", nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    FamilyVersionId = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci")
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
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "SpeciesGroups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci"),
                    SourceObjectId = table.Column<Guid>(type: "char(36)", nullable: true, collation: "ascii_general_ci"),
                    CreatedDate = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    UpdatedDate = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    Name = table.Column<string>(type: "longtext", nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    Description = table.Column<string>(type: "longtext", nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    SortOrder = table.Column<int>(type: "int", nullable: true),
                    OtherProperties = table.Column<string>(type: "json", nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    FamilyVersionId = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci")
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
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "SpeciesGroupMembers",
                columns: table => new
                {
                    SpeciesGroupId = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci"),
                    SpeciesId = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci")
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
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateIndex(
                name: "IX_Reactions_ReactionGroupId",
                table: "Reactions",
                column: "ReactionGroupId");

            migrationBuilder.CreateIndex(
                name: "IX_ReactionGroups_FamilyVersionId",
                table: "ReactionGroups",
                column: "FamilyVersionId");

            migrationBuilder.CreateIndex(
                name: "IX_SpeciesGroupMembers_SpeciesId",
                table: "SpeciesGroupMembers",
                column: "SpeciesId");

            migrationBuilder.CreateIndex(
                name: "IX_SpeciesGroups_FamilyVersionId",
                table: "SpeciesGroups",
                column: "FamilyVersionId");

            migrationBuilder.AddForeignKey(
                name: "FK_Reactions_ReactionGroups_ReactionGroupId",
                table: "Reactions",
                column: "ReactionGroupId",
                principalTable: "ReactionGroups",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Reactions_ReactionGroups_ReactionGroupId",
                table: "Reactions");

            migrationBuilder.DropTable(
                name: "ReactionGroups");

            migrationBuilder.DropTable(
                name: "SpeciesGroupMembers");

            migrationBuilder.DropTable(
                name: "SpeciesGroups");

            migrationBuilder.DropIndex(
                name: "IX_Reactions_ReactionGroupId",
                table: "Reactions");

            migrationBuilder.DropColumn(
                name: "ReactionGroupId",
                table: "Reactions");
        }
    }
}
