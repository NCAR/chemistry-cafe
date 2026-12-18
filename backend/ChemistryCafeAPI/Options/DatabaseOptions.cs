using Npgsql;

namespace ChemistryCafeAPI.Options
{
    public class DatabaseOptions
    {
        public const string SectionName = "Database";

        public string Server { get; set; } = "localhost";
        public string Port { get; set; } = "5432";
        public string User { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public string Database { get; set; } = string.Empty;

        // The builder escapes the values, so a password can hold ";" or "=".
        public string ConnectionString => new NpgsqlConnectionStringBuilder
        {
            Host = Server,
            Port = int.Parse(Port),
            Database = Database,
            Username = User,
            Password = Password,
        }.ConnectionString;
    }
}
