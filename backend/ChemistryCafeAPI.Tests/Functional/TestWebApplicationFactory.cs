using System.Security.Claims;
using System.Text.Encodings.Web;
using ChemistryCafeAPI.Models;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace ChemistryCafeAPI.Tests.Functional
{
    public class TestAuthHandler : AuthenticationHandler<AuthenticationSchemeOptions>
    {
        public const string SchemeName = "TestScheme";
        public const string AuthHeader = "X-Test-Authorized";
        public const string UserIdHeader = "X-Test-UserId";
        public const string RoleHeader = "X-Test-Role";

        public TestAuthHandler(
            IOptionsMonitor<AuthenticationSchemeOptions> options,
            ILoggerFactory logger,
            UrlEncoder encoder)
            : base(options, logger, encoder)
        {
        }

        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            if (Request.Headers.TryGetValue(AuthHeader, out var isAuth) && isAuth == "true")
            {
                var userId = Request.Headers.TryGetValue(UserIdHeader, out var uid)
                    ? uid.ToString()
                    : TestWebApplicationFactory.TestUserId.ToString();

                var role = Request.Headers.TryGetValue(RoleHeader, out var r)
                    ? r.ToString()
                    : Role.Admin.ToString();

                var claims = new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, userId),
                    new Claim(ClaimTypes.Name, "Test User"),
                    new Claim(ClaimTypes.Email, "testuser@example.com"),
                    new Claim(ClaimTypes.Role, role)
                };
                var identity = new ClaimsIdentity(claims, SchemeName);
                var principal = new ClaimsPrincipal(identity);
                var ticket = new AuthenticationTicket(principal, SchemeName);

                return Task.FromResult(AuthenticateResult.Success(ticket));
            }

            return Task.FromResult(AuthenticateResult.NoResult());
        }
    }

    public class TestWebApplicationFactory : WebApplicationFactory<Program>
    {
        public static readonly Guid TestUserId = Guid.Parse("11111111-1111-1111-1111-111111111111");
        public static readonly Guid TestFamilyId = Guid.Parse("22222222-2222-2222-2222-222222222222");

        static TestWebApplicationFactory()
        {
            Environment.SetEnvironmentVariable("POSTGRES_USER", Environment.GetEnvironmentVariable("POSTGRES_USER") ?? "chemistrycafedev");
            Environment.SetEnvironmentVariable("POSTGRES_PASSWORD", Environment.GetEnvironmentVariable("POSTGRES_PASSWORD") ?? "chemistrycafe");
            Environment.SetEnvironmentVariable("POSTGRES_DB", Environment.GetEnvironmentVariable("POSTGRES_DB") ?? "chemistry_db");
            Environment.SetEnvironmentVariable("SEED_DATABASE", "false");
            Environment.SetEnvironmentVariable("GOOGLE_CLIENT_ID", Environment.GetEnvironmentVariable("GOOGLE_CLIENT_ID") ?? "test-google-id");
            Environment.SetEnvironmentVariable("GOOGLE_CLIENT_SECRET", Environment.GetEnvironmentVariable("GOOGLE_CLIENT_SECRET") ?? "test-google-secret");
            Environment.SetEnvironmentVariable("ORCID_CLIENT_ID", Environment.GetEnvironmentVariable("ORCID_CLIENT_ID") ?? "test-orcid-id");
            Environment.SetEnvironmentVariable("ORCID_CLIENT_SECRET", Environment.GetEnvironmentVariable("ORCID_CLIENT_SECRET") ?? "test-orcid-secret");
        }

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            var currentDir = new DirectoryInfo(AppContext.BaseDirectory);
            builder.UseContentRoot(currentDir.FullName);

            builder.UseEnvironment("Testing");

            builder.ConfigureServices(services =>
            {
                // Remove existing ChemistryDbContext registration
                var descriptors = services.Where(d =>
                    d.ServiceType == typeof(DbContextOptions<ChemistryDbContext>) ||
                    d.ServiceType == typeof(DbContextOptions) ||
                    d.ServiceType == typeof(ChemistryDbContext)).ToList();

                foreach (var descriptor in descriptors)
                {
                    services.Remove(descriptor);
                }

                // Add in-memory DbContext
                services.AddDbContext<ChemistryDbContext>(options =>
                {
                    options.UseInMemoryDatabase("FunctionalTestDb");
                });

                // Configure test authentication
                services.PostConfigure<AuthenticationOptions>(options =>
                {
                    options.DefaultAuthenticateScheme = TestAuthHandler.SchemeName;
                    options.DefaultChallengeScheme = TestAuthHandler.SchemeName;
                    options.DefaultScheme = TestAuthHandler.SchemeName;
                });

                services.AddAuthentication()
                    .AddScheme<AuthenticationSchemeOptions, TestAuthHandler>(
                        TestAuthHandler.SchemeName, _ => { });
            });
        }

        protected override IHost CreateHost(IHostBuilder builder)
        {
            var host = base.CreateHost(builder);

            using var scope = host.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            db.Database.EnsureCreated();

            if (!db.Users.Any(u => u.Id == TestUserId))
            {
                var testUser = new User
                {
                    Id = TestUserId,
                    Username = "testuser",
                    Email = "testuser@example.com",
                    Role = Role.Admin,
                    CreatedDate = DateTime.UtcNow
                };
                db.Users.Add(testUser);

                var testVersion = new FamilyVersion
                {
                    Id = Guid.NewGuid(),
                    FamilyId = TestFamilyId
                };
                var testFamily = new Family
                {
                    Id = TestFamilyId,
                    Name = "Test Family",
                    Description = "Test Family Description",
                    Owner = testUser,
                    CreatedDate = DateTime.UtcNow,
                    CurrentVersion = testVersion,
                };
                testVersion.Family = testFamily;
                testFamily.Versions.Add(testVersion);
                db.Families.Add(testFamily);
                db.SaveChanges();
                testFamily.CurrentVersionId = testVersion.Id;
                db.SaveChanges();
            }

            return host;
        }

        public HttpClient CreateMockClient(bool isAuthorized, Guid? userId = null, Role role = Role.Admin)
        {
            var client = CreateClient();
            if (isAuthorized)
            {
                client.DefaultRequestHeaders.Add(TestAuthHandler.AuthHeader, "true");
                client.DefaultRequestHeaders.Add(TestAuthHandler.UserIdHeader, (userId ?? TestUserId).ToString());
                client.DefaultRequestHeaders.Add(TestAuthHandler.RoleHeader, role.ToString());
            }
            return client;
        }

        public async Task<User> CreateUserAsync(Role role = Role.None, string? username = null, string? email = null, Guid? id = null)
        {
            using var scope = Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            var userId = id ?? Guid.NewGuid();
            var user = new User
            {
                Id = userId,
                Username = username ?? $"user_{userId:N}",
                Email = email ?? $"user_{userId:N}@example.com",
                Role = role,
                CreatedDate = DateTime.UtcNow
            };
            db.Users.Add(user);
            await db.SaveChangesAsync();
            return user;
        }

        public User CreateUser(Role role = Role.None, string? username = null, string? email = null, Guid? id = null)
        {
            using var scope = Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            var userId = id ?? Guid.NewGuid();
            var user = new User
            {
                Id = userId,
                Username = username ?? $"user_{userId:N}",
                Email = email ?? $"user_{userId:N}@example.com",
                Role = role,
                CreatedDate = DateTime.UtcNow
            };
            db.Users.Add(user);
            db.SaveChanges();
            return user;
        }

        public async Task<Family> CreateFamilyAsync(User owner, string? name = null, string? description = null, Guid? id = null, bool isPublic = false)
        {
            using var scope = Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            var trackedOwner = await db.Users.FindAsync(owner.Id);
            var familyId = id ?? Guid.NewGuid();
            var version = new FamilyVersion
            {
                Id = Guid.NewGuid(),
                FamilyId = familyId
            };
            var family = new Family
            {
                Id = familyId,
                Name = name ?? $"family_{familyId:N}",
                Description = description ?? "Test Family Description",
                Owner = trackedOwner ?? owner,
                CreatedDate = DateTime.UtcNow,
                CurrentVersion = version,
                IsPublic = isPublic
            };
            version.Family = family;
            family.CurrentVersion = version;
            family.Versions.Add(version);
            db.Families.Add(family);
            await db.SaveChangesAsync();
            family.CurrentVersionId = version.Id;
            await db.SaveChangesAsync();
            return family;
        }

        public Family CreateFamily(User owner, string? name = null, string? description = null, Guid? id = null, bool isPublic = false)
        {
            using var scope = Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            var trackedOwner = db.Users.Find(owner.Id);
            var familyId = id ?? Guid.NewGuid();
            var version = new FamilyVersion
            {
                Id = Guid.NewGuid(),
                FamilyId = familyId
            };
            var family = new Family
            {
                Id = familyId,
                Name = name ?? $"family_{familyId:N}",
                Description = description ?? "Test Family Description",
                Owner = trackedOwner ?? owner,
                CreatedDate = DateTime.UtcNow,
                CurrentVersion = version,
                IsPublic = isPublic
            };
            version.Family = family;
            family.Versions.Add(version);
            db.Families.Add(family);
            db.SaveChanges();
            family.CurrentVersionId = version.Id;
            db.SaveChanges();
            return family;
        }

        public async Task<FamilyContributor> AddContributorAsync(Guid familyId, User user, ContributorRole role)
        {
            using var scope = Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ChemistryDbContext>();
            var contributor = new FamilyContributor
            {
                FamilyId = familyId,
                UserId = user.Id,
                Role = role
            };
            db.FamilyContributors.Add(contributor);
            await db.SaveChangesAsync();
            return contributor;
        }
    }
}
