using System.Data;
using System.Data.Common;
using System.Globalization;
using System.IO.Compression;
using System.Text.Json;

namespace ChemistryCafeAPI.SeedData.Legacy;

/// <summary>
/// Gives the rows of one query of the old Chemistry Cafe database.
/// </summary>
public interface IOldCafeSource
{
    /// <summary>Calls <paramref name="read"/> once for each row of the query.</summary>
    Task EachAsync(string sql, Action<DbDataReader> read);
}

/// <summary>
/// A snapshot of the old database: the result of each query that
/// <see cref="OldCafeData.LoadAsync"/> runs, and nothing more. It has only the
/// columns that the import reads, so it has no passwords and no comments
/// other than the tag notes. The file is gzip-compressed JSON.
/// </summary>
public sealed class OldCafeSnapshot : IOldCafeSource
{
    private const int FormatVersion = 1;

    private sealed record Column(string Name, string Type);

    private sealed record Result(List<Column> Columns, List<List<JsonElement>> Rows);

    private sealed record FileContent(int Version, Dictionary<string, Result> Queries);

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private readonly Dictionary<string, Result> _queries;

    private OldCafeSnapshot(Dictionary<string, Result> queries)
    {
        _queries = queries;
    }

    /// <summary>The path of the snapshot in the build output of the API.</summary>
    public static string DefaultPath => Path.Combine(AppContext.BaseDirectory, "SeedData", "Legacy", "oldcafe-snapshot.json.gz");

    public static async Task<OldCafeSnapshot> ReadAsync(string path)
    {
        await using var file = File.OpenRead(path);
        await using var gzip = new GZipStream(file, CompressionMode.Decompress);
        var content = await JsonSerializer.DeserializeAsync<FileContent>(gzip, JsonOptions)
            ?? throw new InvalidDataException($"{path} is empty.");
        if (content.Version != FormatVersion)
        {
            throw new InvalidDataException($"{path} has format version {content.Version}, not {FormatVersion}.");
        }
        return new OldCafeSnapshot(content.Queries);
    }

    public Task EachAsync(string sql, Action<DbDataReader> read)
    {
        if (!_queries.TryGetValue(sql, out var result))
        {
            throw new InvalidDataException(
                "The old Chemistry Cafe snapshot has no result for a query of the import. " +
                "The import changed after the snapshot was made. Export the snapshot again " +
                "(see backend/OldCafeImport/README.md). The query: " + sql);
        }

        using var table = new DataTable();
        // A query can have two columns with the same name, which a DataTable
        // does not allow. The import reads the columns by position, so each
        // column gets the name of its position.
        for (int i = 0; i < result.Columns.Count; i++)
        {
            var column = table.Columns.Add($"c{i}", Type.GetType(result.Columns[i].Type, throwOnError: true)!);
            if (column.DataType == typeof(DateTime))
            {
                // The old dates are UTC. The default mode would change them to
                // the local time.
                column.DateTimeMode = DataSetDateTime.Utc;
            }
        }
        foreach (var row in result.Rows)
        {
            var values = new object[row.Count];
            for (int i = 0; i < row.Count; i++)
            {
                values[i] = FromJson(row[i], table.Columns[i].DataType);
            }
            table.Rows.Add(values);
        }

        using var reader = table.CreateDataReader();
        while (reader.Read())
        {
            read(reader);
        }
        return Task.CompletedTask;
    }

    private static object FromJson(JsonElement value, Type type)
    {
        if (value.ValueKind == JsonValueKind.Null)
        {
            return DBNull.Value;
        }
        if (type == typeof(string)) return value.GetString()!;
        if (type == typeof(int)) return value.GetInt32();
        if (type == typeof(long)) return value.GetInt64();
        if (type == typeof(bool)) return value.GetBoolean();
        if (type == typeof(double)) return value.GetDouble();
        if (type == typeof(decimal)) return value.GetDecimal();
        if (type == typeof(DateTime))
        {
            return DateTime.Parse(value.GetString()!, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind);
        }
        throw new InvalidDataException($"The snapshot has a value of the type {type}, which the reader does not know.");
    }

    /// <summary>
    /// A source that passes the rows of another source through, and keeps a
    /// copy of each result so that <see cref="WriteAsync"/> can save them as a
    /// snapshot.
    /// </summary>
    public sealed class Recorder(IOldCafeSource inner) : IOldCafeSource
    {
        private readonly Dictionary<string, Result> _queries = new();

        public async Task EachAsync(string sql, Action<DbDataReader> read)
        {
            List<Column>? columns = null;
            var rows = new List<List<JsonElement>>();
            await inner.EachAsync(sql, reader =>
            {
                columns ??= Enumerable.Range(0, reader.FieldCount)
                    .Select(i => new Column(reader.GetName(i), StoredType(reader.GetFieldType(i)).FullName!))
                    .ToList();
                var row = new List<JsonElement>(reader.FieldCount);
                for (int i = 0; i < reader.FieldCount; i++)
                {
                    row.Add(ToJson(reader.IsDBNull(i) ? null : reader.GetValue(i)));
                }
                rows.Add(row);
                read(reader);
            });
            // The columns come from the first row, so a query with no rows has
            // no columns in the snapshot. The replay then calls read for no row,
            // so it does not need the columns.
            _queries[sql] = new Result(columns ?? new(), rows);
        }

        public async Task WriteAsync(string path)
        {
            await using var file = File.Create(path);
            await using var gzip = new GZipStream(file, CompressionLevel.SmallestSize);
            await JsonSerializer.SerializeAsync(gzip, new FileContent(FormatVersion, _queries), JsonOptions);
        }

        // A small integer is stored as an int, so that GetInt32 reads it in
        // the replay as it does from PostgreSQL.
        private static Type StoredType(Type type) =>
            type == typeof(short) || type == typeof(byte) ? typeof(int) : type;

        private static JsonElement ToJson(object? value) => value switch
        {
            null => JsonSerializer.SerializeToElement<object?>(null),
            short or byte => JsonSerializer.SerializeToElement(Convert.ToInt32(value)),
            DateTime date => JsonSerializer.SerializeToElement(date.ToString("O", CultureInfo.InvariantCulture)),
            _ => JsonSerializer.SerializeToElement(value, value.GetType()),
        };
    }
}
