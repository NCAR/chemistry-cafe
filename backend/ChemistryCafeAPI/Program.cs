using ChemistryCafeAPI.Services;
using Npgsql;
using Microsoft.AspNetCore.HttpOverrides;
using ChemistryCafeAPI.Controllers;
using System.Diagnostics.CodeAnalysis;
using ChemistryCafeAPI.Models;
using ChemistryCafeAPI.SeedData;
using ChemistryCafeAPI.SeedData.Jpl;
using ChemistryCafeAPI.SeedData.Legacy;
using dotenv.net;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.AspNetCore.Http;
using NuGet.Protocol;
using ChemistryCafeAPI.Options;

[ExcludeFromCodeCoverage]
public class Program {
    public static void Main(string[] args) {
        var builder = WebApplication.CreateBuilder(args);

        if (!builder.Environment.IsDevelopment())
        {
            builder.WebHost.UseUrls("http://0.0.0.0:5000");
        }

        // Configure Environment
        DotEnv.Load();

        // Configure Options
        var googleOptions = new GoogleAuthOptions
        {
            // Trim the OAuth credentials. A value pasted into a secret store can end
            // with a newline, and the OAuth provider then rejects the client ID.
            ClientId = Environment.GetEnvironmentVariable("GOOGLE_CLIENT_ID")?.Trim(),
            ClientSecret = Environment.GetEnvironmentVariable("GOOGLE_CLIENT_SECRET")?.Trim()
        };
        builder.Services.Configure<GoogleAuthOptions>(options =>
        {
            options.ClientId = googleOptions.ClientId;
            options.ClientSecret = googleOptions.ClientSecret;
        });

        var orcidOptions = new OrcidAuthOptions
        {
            // Trim the OAuth credentials. A value pasted into a secret store can end
            // with a newline, and the OAuth provider then rejects the client ID.
            ClientId = Environment.GetEnvironmentVariable("ORCID_CLIENT_ID")?.Trim(),
            ClientSecret = Environment.GetEnvironmentVariable("ORCID_CLIENT_SECRET")?.Trim()
        };
        builder.Services.Configure<OrcidAuthOptions>(options =>
        {
            options.ClientId = orcidOptions.ClientId;
            options.ClientSecret = orcidOptions.ClientSecret;
        });

        var urlOptions = new UrlOptions
        {
            FrontendHost = Environment.GetEnvironmentVariable("FRONTEND_HOST") ?? "http://localhost:5173",
            BackendBaseUrl = Environment.GetEnvironmentVariable("BACKEND_BASE_URL") ?? "/"
        };
        builder.Services.Configure<UrlOptions>(options =>
        {
            options.FrontendHost = urlOptions.FrontendHost;
            options.BackendBaseUrl = urlOptions.BackendBaseUrl;
        });

        var dbOptions = new DatabaseOptions
        {
            Server = Environment.GetEnvironmentVariable("POSTGRES_HOST") ?? "localhost",
            Port = Environment.GetEnvironmentVariable("POSTGRES_PORT") ?? "5432",
            User = Environment.GetEnvironmentVariable("POSTGRES_USER") ?? throw new InvalidOperationException("POSTGRES_USER environment variable is missing."),
            Password = Environment.GetEnvironmentVariable("POSTGRES_PASSWORD") ?? throw new InvalidOperationException("POSTGRES_PASSWORD environment variable is missing."),
            Database = Environment.GetEnvironmentVariable("POSTGRES_DB") ?? throw new InvalidOperationException("POSTGRES_DB environment variable is missing.")
        };
        builder.Services.Configure<DatabaseOptions>(options =>
        {
            options.Server = dbOptions.Server;
            options.Port = dbOptions.Port;
            options.User = dbOptions.User;
            options.Password = dbOptions.Password;
            options.Database = dbOptions.Database;
        });

        // Add services to the container.
        builder.Services.AddHttpContextAccessor();
        builder.Services.AddDataProtection();
        builder.Services.AddControllers().AddJsonOptions(options =>
            options.JsonSerializerOptions.Converters.Add(new UtcDateTimeJsonConverter()));
        builder.Services.AddAuthorization();
        builder.Services.AddScoped<UserService>();
        builder.Services.AddScoped<GoogleOAuthService>();
        builder.Services.AddScoped<OrcidOAuthService>();
        builder.Services.AddScoped<OAuthRegistrationService>();
        builder.Services.AddScoped<FamilyService>();

        var authenticationBuilder = builder.Services.AddAuthentication((options) =>
            {
                options.DefaultScheme = "Application";
                options.DefaultSignInScheme = "External";
            })
            .AddCookie("Application")
            .AddCookie("External");

        // Google sign-in is optional. When the client credentials are absent the
        // app still starts, so it can be used as a guest with read-only access.
        if (googleOptions.IsConfigured)
        {
            authenticationBuilder.AddGoogle((options) =>
            {
                options.ClientId = googleOptions.ClientId!;
                options.ClientSecret = googleOptions.ClientSecret!;
                options.AccessDeniedPath = "/auth/google/login";
            });
        }
        else
        {
            Console.WriteLine(
                "WARNING: GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET are not set. Google sign-in is disabled; the app runs in guest (read-only) mode.");
        }
        
        // Orcid sign-in is optional. When the client credentials are absent the
        // app still starts, so it can be used as a guest with read-only access.
        if (orcidOptions.IsConfigured)
        {
            authenticationBuilder.AddOAuth("Orcid", (options) =>
            {
                // Use "https://orcid.org" if testing in sandbox
                options.AuthorizationEndpoint = "https://orcid.org/oauth/authorize"; 
                options.TokenEndpoint = "https://orcid.org/oauth/token";
                
                options.ClientId = orcidOptions.ClientId!;
                options.ClientSecret = orcidOptions.ClientSecret!;
                options.AccessDeniedPath = "/auth/orcid/login";
        
                // This is the relative callback URL. You must register the absolute version 
                // (e.g., https://yourdomain.com) in your ORCID developer portal.
                options.CallbackPath = "/signin-orcid"; 

                // Required scope to get the user's authenticated ORCID iD
                options.Scope.Add("/authenticate");
                options.SaveTokens = true;
                
                options.Events = new Microsoft.AspNetCore.Authentication.OAuth.OAuthEvents
                {
                    OnCreatingTicket = async context =>
                    {
                        // ORCID includes the user identity data directly in the token response payload
                        if (context.TokenResponse.Response != null)
                        {
                            using var jsonDoc = System.Text.Json.JsonDocument.Parse(context.TokenResponse.Response.RootElement.GetRawText());
                            var root = jsonDoc.RootElement;
                            
                            if (root.TryGetProperty("orcid", out var orcidProperty))
                            {
                                context.Identity?.AddClaim(new System.Security.Claims.Claim(
                                    System.Security.Claims.ClaimTypes.NameIdentifier, 
                                    orcidProperty.GetString() ?? ""
                                ));
                            }

                            if (root.TryGetProperty("name", out var nameProperty))
                            {
                                context.Identity?.AddClaim(new System.Security.Claims.Claim(
                                    System.Security.Claims.ClaimTypes.Name, 
                                    nameProperty.GetString() ?? ""
                                ));
                            }
                        }
                
                        await Task.CompletedTask;
                    }
                };
            });
        }
        else
        {
            Console.WriteLine(
                "WARNING: ORCID_CLIENT_ID/ORCID_CLIENT_SECRET are not set. ORCID sign-in is disabled; the app runs in guest (read-only) mode.");
        }

        //builder.Services.AddScoped<TimeService>();
        // Learn more about configuring Swagger/OpenAPI at https://aka.ms/aspnetcore/swashbuckle
        builder.Services.AddEndpointsApiExplorer();
        builder.Services.AddSwaggerGen();

        // Adds SQL data source
        var connectionString = dbOptions.ConnectionString;
        builder.Services.AddDbContext<ChemistryDbContext>(options =>
        {
            options.UseNpgsql(connectionString);
        });

        builder.Services.AddCors(options =>
        {
            options.AddPolicy("DevelopmentCorsPolicy", policy =>
            {
                policy.WithOrigins("http://localhost:5173")
                       .AllowAnyMethod()
                       .AllowAnyHeader()
                       .AllowCredentials();
            });

            options.AddPolicy("ProductionCorsPolicy", policy =>
            {
                policy.WithOrigins(urlOptions.FrontendHost)
                       .AllowAnyMethod()
                       .AllowAnyHeader()
                       .AllowCredentials();
            });
        });

        var app = builder.Build();

        // SEED_DATABASE turns seeding on or off. When it is unset, seeding
        // follows the environment: on in Development, off everywhere else.
        bool seedDatabase = app.Environment.IsDevelopment();
        string? seedDatabaseSetting = Environment.GetEnvironmentVariable("SEED_DATABASE");
        if (!string.IsNullOrWhiteSpace(seedDatabaseSetting))
        {
            if (bool.TryParse(seedDatabaseSetting, out bool parsedSeedDatabase))
            {
                seedDatabase = parsedSeedDatabase;
            }
            else
            {
                Console.WriteLine(
                    $"WARNING: SEED_DATABASE='{seedDatabaseSetting}' is not 'true' or 'false'. Seeding {(seedDatabase ? "is on" : "is off")} for this environment.");
            }
        }

        // docker compose `depends_on` waits only for the PostgreSQL container
        // to start, not to accept connections. So the app waits for the
        // database before it applies the migrations.
        using (var scope = app.Services.CreateScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            if (context.Database.IsRelational())
            {
                for (int attempt = 1; attempt <= 15; attempt++)
                {
                    try
                    {
                        using var connection = new NpgsqlConnection(connectionString);
                        connection.Open();
                        break;
                    }
                    catch (NpgsqlException) when (attempt < 15)
                    {
                        Thread.Sleep(TimeSpan.FromSeconds(2));
                    }
                }

                // The migrations make the schema of an empty database, and
                // they update the schema of an older database.
                context.Database.Migrate();
            }
        }

        if (seedDatabase)
        {
            using (var scope = app.Services.CreateScope())
            {
                var context = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
                DbInitializer.Seed(context);
            }

            // SEED_JPL_FAMILY (default true) adds the family of the JPL
            // chemical kinetics evaluations from SeedData/Jpl/jpl-seed.json.gz.
            // SEED_LEGACY_FAMILY (default true) adds the family of the old
            // Chemistry Cafe from SeedData/Legacy/oldcafe-snapshot.json.gz,
            // with a verified version for each of the 313 old tags.
            bool seedJpl = EnvironmentFlag("SEED_JPL_FAMILY", true);
            bool seedLegacy = EnvironmentFlag("SEED_LEGACY_FAMILY", true);
            if (seedJpl || seedLegacy)
            {
                var loggers = app.Services.GetRequiredService<ILoggerFactory>();
                // The imports take longer than the health checks wait, so they
                // run after the app starts. They run one after the other, so
                // that they do not both make the owner of the families.
                app.Lifetime.ApplicationStarted.Register(() => _ = Task.Run(async () =>
                {
                    // The DbContext options belong to a scope. Each context
                    // that a seed makes uses the services of that scope, so
                    // the scope must stay open until the seeds end.
                    await using var scope = app.Services.CreateAsyncScope();
                    var seedOptions = scope.ServiceProvider.GetRequiredService<DbContextOptions<ChemistryDbContext>>();
                    if (seedJpl)
                    {
                        var jplLogger = loggers.CreateLogger("JplFamilySeeder");
                        try
                        {
                            await JplFamilySeeder.SeedAsync(seedOptions,
                                message => jplLogger.LogInformation("{Message}", message));
                        }
                        catch (Exception ex)
                        {
                            jplLogger.LogError(ex, "The JPL family seed failed.");
                        }
                    }
                    if (seedLegacy)
                    {
                        var seedLogger = loggers.CreateLogger("LegacyFamilySeeder");
                        try
                        {
                            await LegacyFamilySeeder.SeedAsync(seedOptions, withTags: true,
                                message => seedLogger.LogInformation("{Message}", message));
                        }
                        catch (Exception ex)
                        {
                            seedLogger.LogError(ex, "The legacy family seed failed.");
                        }
                    }
                }));
            }
        }

        if (app.Environment.IsDevelopment())
        {
            app.UseSwagger();
            app.UseSwaggerUI();
            app.UseCors("DevelopmentCorsPolicy");
        }
        else
        {
            app.UseCors("ProductionCorsPolicy");
            var forwardedHeadersOptions = new ForwardedHeadersOptions
            {
                ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto
            };
            // By default the backend accepts forwarded headers only from a
            // loopback proxy. In Kubernetes the proxy (Traefik) is another pod,
            // so without this the OAuth redirect URI uses http instead of https.
            // The backend Service is ClusterIP, so only in-cluster clients reach it.
            forwardedHeadersOptions.KnownNetworks.Clear();
            forwardedHeadersOptions.KnownProxies.Clear();
            app.UseForwardedHeaders(forwardedHeadersOptions);
        }
        
        
        app.UseAuthentication();
        app.UseAuthorization();
        app.MapControllers();
        app.Run();

        static bool EnvironmentFlag(string name, bool defaultValue)
        {
            string? value = Environment.GetEnvironmentVariable(name);
            if (string.IsNullOrWhiteSpace(value))
            {
                return defaultValue;
            }
            if (bool.TryParse(value, out bool parsed))
            {
                return parsed;
            }
            Console.WriteLine($"WARNING: {name}='{value}' is not 'true' or 'false'. It is {defaultValue}.");
            return defaultValue;
        }
    }
}
