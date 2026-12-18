using Npgsql;
using ChemistryCafeAPI.Models;
using Microsoft.EntityFrameworkCore;
using System.Diagnostics.CodeAnalysis;

namespace ChemistryCafeAPI.Tests
{
    [ExcludeFromCodeCoverage]
    public class DBConnection
    {
        private static string server = Environment.GetEnvironmentVariable("POSTGRES_HOST") ?? "127.0.0.1";
        private static string user = Environment.GetEnvironmentVariable("POSTGRES_USER") ?? "chemistrycafedev";
        private static string password = Environment.GetEnvironmentVariable("POSTGRES_PASSWORD") ?? "chemistrycafe";
        private static string database = Environment.GetEnvironmentVariable("POSTGRES_DB") ?? "chemistry_db";
        private static string port = Environment.GetEnvironmentVariable("POSTGRES_PORT") ?? "5432";
        private static string connectionString = new NpgsqlConnectionStringBuilder
        {
            Host = server,
            Port = int.Parse(port),
            Database = database,
            Username = user,
            Password = password,
        }.ConnectionString;
        private static DbContextOptions<ChemistryDbContext> options = new DbContextOptionsBuilder<ChemistryDbContext>()
            .UseNpgsql(connectionString)
            .Options;
        public static ChemistryDbContext Context = NewMigratedContext();

        // The tests need the schema. The migrations make it in an empty
        // database, and they do nothing when the schema is current.
        private static ChemistryDbContext NewMigratedContext()
        {
            var context = new ChemistryDbContext(options);
            context.Database.Migrate();
            return context;
        }

        /// <summary>
        /// Builds a fresh, independent context against the same database. Use this
        /// when a test must not share change-tracking state with the static
        /// Context, so a failure or a tracker reset cannot poison other tests.
        /// </summary>
        public static ChemistryDbContext NewContext() => new ChemistryDbContext(options);
    }
}
