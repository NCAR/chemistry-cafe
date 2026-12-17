using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ChemistryCafeAPI.Migrations
{
    /// <inheritdoc />
    public partial class AddTernaryChemicalActivationJpl19 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "TernaryChemicalActivationJpl19RateUnits",
                table: "UserPreferences",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateTable(
                name: "TernaryChemicalActivationJpl19Parameters",
                columns: table => new
                {
                    ReactionId = table.Column<Guid>(type: "char(36)", nullable: false, collation: "ascii_general_ci"),
                    K0A = table.Column<double>(type: "double", nullable: true),
                    K0B = table.Column<double>(type: "double", nullable: true),
                    K0C = table.Column<double>(type: "double", nullable: true),
                    K0D = table.Column<double>(type: "double", nullable: true),
                    KinfA = table.Column<double>(type: "double", nullable: true),
                    KinfB = table.Column<double>(type: "double", nullable: true),
                    KinfC = table.Column<double>(type: "double", nullable: true),
                    KinfD = table.Column<double>(type: "double", nullable: true),
                    KintA = table.Column<double>(type: "double", nullable: true),
                    KintB = table.Column<double>(type: "double", nullable: true),
                    KintC = table.Column<double>(type: "double", nullable: true),
                    KintD = table.Column<double>(type: "double", nullable: true),
                    Fc = table.Column<double>(type: "double", nullable: true),
                    N = table.Column<double>(type: "double", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TernaryChemicalActivationJpl19Parameters", x => x.ReactionId);
                    table.ForeignKey(
                        name: "FK_TernaryChemicalActivationJpl19Parameters_Reactions_ReactionId",
                        column: x => x.ReactionId,
                        principalTable: "Reactions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                })
                .Annotation("MySql:CharSet", "utf8mb4");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "TernaryChemicalActivationJpl19Parameters");

            migrationBuilder.DropColumn(
                name: "TernaryChemicalActivationJpl19RateUnits",
                table: "UserPreferences");
        }
    }
}
