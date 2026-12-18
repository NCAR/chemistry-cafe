using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ChemistryCafeAPI.Models;

/// <summary>
/// Reads and writes the dates of the API in UTC. A date that a client sends
/// must include a time zone, for example "2026-12-17T15:00:00Z" or
/// "2026-12-17T08:00:00-07:00". The converter rejects a date without a time
/// zone, because it cannot know the time zone of the client.
/// </summary>
public sealed class UtcDateTimeJsonConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        string? text = reader.GetString();
        if (!DateTime.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out DateTime value))
        {
            throw new JsonException($"The value '{text}' is not a date.");
        }
        if (value.Kind == DateTimeKind.Unspecified)
        {
            throw new JsonException(
                $"The date '{text}' has no time zone. Add 'Z' for UTC or an offset such as '+02:00'.");
        }
        return value.ToUniversalTime();
    }

    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options)
    {
        // The server keeps only UTC dates. A value without a kind, for example
        // a default DateTime in a DTO, is therefore UTC.
        writer.WriteStringValue(value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime());
    }
}
