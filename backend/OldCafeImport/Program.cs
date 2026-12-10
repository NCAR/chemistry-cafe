using System.Data.Common;
using System.Diagnostics;
using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.SeedData.Legacy;
using Microsoft.EntityFrameworkCore;
using Npgsql;

// Imports the old Chemistry Cafe data (git tag v1.0.0) into the current MySQL
// schema as one family, or exports the snapshot that the seed uses. See
// README.md for the rules and the use.

var clock = Stopwatch.StartNew();
void Log(string message) => Console.WriteLine($"[{clock.Elapsed:mm\\:ss}] {message}");

string? exportPath = ArgValue("--export-snapshot");
string? snapshotPath = ArgValue("--snapshot");

OldCafeData data;
if (snapshotPath != null)
{
    Log($"Read the snapshot {snapshotPath}.");
    data = await OldCafeData.LoadAsync(await OldCafeSnapshot.ReadAsync(snapshotPath));
}
else
{
    string oldConnection = Environment.GetEnvironmentVariable("OLD_CAFE_CONNECTION")
        ?? throw new InvalidOperationException("Set OLD_CAFE_CONNECTION to the Npgsql connection string of the old database, or use --snapshot.");
    await using var postgres = new PostgresSource(oldConnection);
    Log("Read the old database.");
    if (exportPath != null)
    {
        var recorder = new OldCafeSnapshot.Recorder(postgres);
        data = await OldCafeData.LoadAsync(recorder);
        await recorder.WriteAsync(exportPath);
        Log($"Wrote the snapshot {exportPath} ({new FileInfo(exportPath).Length / 1024} KiB).");
        return;
    }
    data = await OldCafeData.LoadAsync(postgres);
}
Log($"Read {data.Molecules.Count} molecules, {data.Reactions.Count} reaction rows, {data.Branches.Count} branches, {data.Tags.Count} tags that are not buggy.");

string server = Environment.GetEnvironmentVariable("MYSQL_SERVER") ?? "127.0.0.1";
string port = Environment.GetEnvironmentVariable("MYSQL_PORT") ?? "3306";
string user = Environment.GetEnvironmentVariable("MYSQL_USER") ?? throw new InvalidOperationException("Set MYSQL_USER.");
string password = Environment.GetEnvironmentVariable("MYSQL_PASSWORD") ?? throw new InvalidOperationException("Set MYSQL_PASSWORD.");
string database = Environment.GetEnvironmentVariable("MYSQL_DATABASE") ?? throw new InvalidOperationException("Set MYSQL_DATABASE.");
string newConnection = $"Server={server};Port={port};Database={database};User={user};Password={password};AllowUserVariables=True;UseAffectedRows=False;";

var options = new DbContextOptionsBuilder<ChemistryDbContext>()
    .UseMySql(newConnection, ServerVersion.AutoDetect(newConnection), mysql => mysql.CommandTimeout(600))
    .Options;

await LegacyFamilyImporter.RunAsync(options, data, new LegacyImportOptions
{
    FamilyName = ArgValue("--family-name") ?? LegacyFamilyImporter.DefaultFamilyName,
    OwnerName = ArgValue("--owner") ?? "NCAR",
    IsPublic = args.Contains("--public"),
    SkipTags = args.Contains("--skip-tags"),
}, Log);

Log("Done.");

string? ArgValue(string name)
{
    int index = Array.IndexOf(args, name);
    return index >= 0 && index + 1 < args.Length ? args[index + 1] : null;
}

/// <summary>Reads the queries from the old PostgreSQL database.</summary>
sealed class PostgresSource(string connectionString) : IOldCafeSource, IAsyncDisposable
{
    private NpgsqlConnection? _connection;

    public async Task EachAsync(string sql, Action<DbDataReader> read)
    {
        if (_connection == null)
        {
            _connection = new NpgsqlConnection(connectionString);
            await _connection.OpenAsync();
        }
        await using var command = new NpgsqlCommand(sql, _connection);
        await using var reader = await command.ExecuteReaderAsync();
        while (await reader.ReadAsync())
        {
            read(reader);
        }
    }

    public async ValueTask DisposeAsync()
    {
        if (_connection != null)
        {
            await _connection.DisposeAsync();
        }
    }
}
