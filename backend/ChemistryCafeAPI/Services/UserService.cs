using System.Security.Claims;
using ChemistryCafeAPI.Models;
using Microsoft.EntityFrameworkCore;

namespace ChemistryCafeAPI.Services
{

    public class UserService(ChemistryDbContext context, IHttpContextAccessor? httpContextAccessor = null)
    {
        /// <summary>
        /// Gives the role of a new user from the DEFAULT_USER_ROLE setting.
        /// The dev site sets "Admin". An empty or unknown value gives Role.None.
        /// </summary>
        public static Role NewUserRole(string? setting) =>
            Enum.TryParse(setting?.Trim(), ignoreCase: true, out Role role) && Enum.IsDefined(role)
                ? role
                : Role.None;

        private static Role NewUserRole() =>
            NewUserRole(Environment.GetEnvironmentVariable("DEFAULT_USER_ROLE"));

        /// <summary>
        /// Gives the current session's User ID (NameIdentifier claim) or null if not authenticated
        /// </summary>
        public virtual string? GetNameIdentifier()
        {
            var claimsIdentity = httpContextAccessor?.HttpContext?.User.Identity as ClaimsIdentity;
            return claimsIdentity?.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        }

        /// <summary>
        /// Retrieves the user entity corresponding to the current session or a provided identifier.
        /// </summary>
        public virtual async Task<(QueryResult Result, User? User)> GetCurrentUserAsync(string? nameIdentifier = null)
        {
            nameIdentifier ??= GetNameIdentifier();
            if (nameIdentifier == null)
            {
                return (QueryResult.NotFound, null);
            }

            if (!Guid.TryParse(nameIdentifier, out var guid))
            {
                return (QueryResult.ParseError, null);
            }

            var user = await GetUserByIdAsync(guid);
            return (QueryResult.Success, user);
        }

        public async Task<IReadOnlyList<User>> GetUsersAsync()
        {
            return await context.Users.ToListAsync();
        }

        /// <summary>
        /// Retrieves a user with their database ID
        /// </summary>
        /// <param name="id">ID of the user</param>
        /// <returns>Tracked user object if found</returns>
        public async Task<User?> GetUserByIdAsync(Guid id)
        {
            return await context.Users.SingleOrDefaultAsync(u => u.Id == id);
        }

        /// <summary>
        /// Retrieves a user with their Google NameID
        /// </summary>
        /// <param name="id">Google ID of the user</param>
        /// <returns>Tracked user object if found</returns>
        public async Task<User?> GetUserByGoogleIdAsync(string id)
        {
            return await context.Users.SingleOrDefaultAsync(u => u.GoogleId == id);
        }

        /// <summary>
        /// Retrieves a user with their ORCID iD
        /// </summary>
        /// <param name="id">ORCID ID of the user</param>
        /// <returns>Tracked user object if found</returns>
        public async Task<User?> GetUserByOrcidIdAsync(string id)
        {
            return await context.Users.SingleOrDefaultAsync(u => u.OrcidId == id);
        }

        /// <summary>
        /// Updates a user's email address
        /// </summary>
        public async Task UpdateUserEmailAsync(Guid userId, string email)
        {
            var u = await context.Users.FindAsync(userId);
            if (u != null)
            {
                u.Email = email;
                await context.SaveChangesAsync();
            }
        }

        /// <summary>
        /// Retrieves a user via their email
        /// </summary>
        /// <param name="email">Email of the user</param>
        /// <returns>Tracked user object if found</returns>
        public async Task<User?> GetUserByEmailAsync(string email)
        {
            return await context.Users.SingleOrDefaultAsync(u => u.Email == email);
        }

        /// <summary>
        /// Links and existing user to Google account
        /// </summary>
        /// <param name="dest"></param>
        /// <param name="src"></param>
        /// <returns>Tracked user object</returns>
        public async Task<User> MergeUsers(User dest, User src)
        {
            if (dest.Id == src.Id)
            {
                return dest;
            }

            // Transfer ownership of families from src to dest
            var families = await context.Families.Where(f => f.Owner.Id == src.Id).ToListAsync();
            foreach (var family in families)
            {
                family.Owner = dest;
                // If dest was a contributor to a family src owned, remove the contributor record since dest is now owner
                var existingDestContrib = await context.FamilyContributors
                    .FirstOrDefaultAsync(fc => fc.FamilyId == family.Id && fc.UserId == dest.Id);
                if (existingDestContrib != null)
                {
                    context.FamilyContributors.Remove(existingDestContrib);
                }
            }

            // Transfer contributor records where src was a contributor
            var srcContributors = await context.FamilyContributors
                .Include(fc => fc.Family)
                .Where(fc => fc.UserId == src.Id)
                .ToListAsync();

            foreach (var srcContrib in srcContributors)
            {
                srcContrib.Family?.Contributors?.Remove(srcContrib);
                context.FamilyContributors.Remove(srcContrib);

                // If dest is already the owner of this family (either previously or transferred above), do not add contributor
                var family = srcContrib.Family ?? await context.Families.FirstOrDefaultAsync(f => f.Id == srcContrib.FamilyId);
                if (family != null && family.OwnerId == dest.Id)
                {
                    continue;
                }

                // Check if dest is already a contributor on this family
                var destContrib = await context.FamilyContributors
                    .FirstOrDefaultAsync(fc => fc.FamilyId == srcContrib.FamilyId && fc.UserId == dest.Id);

                if (destContrib != null)
                {
                    // Upgrade role if src was Editor
                    if (srcContrib.Role == ContributorRole.Editor)
                    {
                        destContrib.Role = ContributorRole.Editor;
                    }
                }
                else
                {
                    var newContrib = new FamilyContributor
                    {
                        FamilyId = srcContrib.FamilyId,
                        UserId = dest.Id,
                        Role = srcContrib.Role,
                    };
                    context.FamilyContributors.Add(newContrib);
                    family?.Contributors?.Add(newContrib);
                }
            }

            dest.Email ??= src.Email;
            dest.OrcidId ??= src.OrcidId;
            dest.GoogleId ??= src.GoogleId;
            context.Users.Remove(src);
            await context.SaveChangesAsync();
            return dest;
        }
        /// <summary>
        /// Links and existing user to Google account
        /// </summary>
        /// <param name="user"></param>
        /// <param name="googleID"></param>
        /// <param name="email"></param>
        /// <param name="merge"></param>
        /// <returns>Tracked user object</returns>
        public async Task<User?> LinkGoogle(User user,string googleID, string email,bool merge = false)
        {
            var dup = await context.Users.SingleOrDefaultAsync(u => u.GoogleId == googleID);
            if (dup != null)
            {
                return merge ? await MergeUsers(user, dup) : null;
            }
            user.Email = email;
            user.GoogleId = googleID;
            await context.SaveChangesAsync();
            return user;
        }
        /// <summary>
        /// Creates a user in the database if they don't exist.
        /// Otherwise, returns the existing user.
        /// </summary>
        /// <param name="googleID"></param>
        /// <param name="email"></param>
        /// <returns>Tracked user object</returns>
        public async Task<User> SignInGoogle(string googleID, string email)
        {
            var user = await context.Users.SingleOrDefaultAsync(u => u.GoogleId == googleID);
            if (user == null)
            {
                user = new User();
                user.Id = Guid.NewGuid();
                user.Username = email;
                user.Role = NewUserRole();
                user.Email = email;
                user.CreatedDate = DateTime.UtcNow;
                user.GoogleId = googleID;
                context.Users.Add(user);
                await context.SaveChangesAsync();
            }
            else
            {
                user.Email = email;
            }
            await context.SaveChangesAsync();
            return user;
        }
        /// <summary>
        /// Links and existing user to Orcid account
        /// </summary>
        /// <param name="user"></param>
        /// <param name="orcidID"></param>
        /// <param name="name"></param>
        /// <returns>Tracked user object</returns>
        public async Task<User?> LinkOrcid(User user,string orcidID, string name,bool merge = false)
        {
            var dup = await context.Users.SingleOrDefaultAsync(u => u.OrcidId == orcidID);
            if (dup != null)
            {
                return merge ? await MergeUsers(user, dup) : null;
            }
            user.OrcidId = orcidID;
            await context.SaveChangesAsync();
            return user;
        }
        /// <summary>
        /// Creates a user in the database if they don't exist.
        /// Otherwise, returns the existing user.
        /// </summary>
        /// <param name="orcidID"></param>
        /// <param name="name"></param>
        /// <returns>Tracked user object</returns>
        public async Task<User> SignInOrcid(string orcidID, string name)
        {
            var user = await context.Users.SingleOrDefaultAsync(u => u.OrcidId == orcidID);
            if (user == null)
            {
                user = new User();
                user.Id = Guid.NewGuid();
                user.Username = name;
                user.Role = NewUserRole();
                user.CreatedDate = DateTime.UtcNow;
                user.OrcidId = orcidID;
                context.Users.Add(user);
                await context.SaveChangesAsync();
            }
            await context.SaveChangesAsync();
            return user;
        }

        /// <summary>
        /// Updates a given user's information.
        /// Only admins are allowed to update other user's information and their roles
        /// </summary>
        /// <param name="user">User information specified by principal (currently logged in) user</param>
        /// <param name="nameIdentifier">ID of the principal user</param>
        /// <returns>Result of the transaction</returns>
        public async Task<QueryResult> UpdateUserAsync(User user, string nameIdentifier)
        {
            Guid userId;
            bool validGuid = Guid.TryParse(nameIdentifier, out userId);
            if (!validGuid)
            {
                return QueryResult.ParseError;
            }

            var loggedInUser = await GetUserByIdAsync(userId);
            if (loggedInUser == null)
            {
                return QueryResult.NotFound;
            }

            var existingUser = await GetUserByIdAsync(user.Id);
            if (existingUser == null)
            {
                return QueryResult.NotFound;
            }

            if (loggedInUser.Id != user.Id && loggedInUser.Role != Role.Admin)
            {
                return QueryResult.NoAccess;
            }

            if (loggedInUser.Role == Role.Admin)
            {
                existingUser.Role = user.Role;
            }

            if (!OAuthRegistrationService.IsValidUsername(user.Username))
            {
                return QueryResult.ValidationError;
            }

            if (!string.Equals(existingUser.Username, user.Username, StringComparison.OrdinalIgnoreCase))
            {
                var duplicateUsername = await context.Users.AnyAsync(u => u.Id != user.Id && u.Username.ToLower() == user.Username.ToLower());
                if (duplicateUsername)
                {
                    return QueryResult.UsernameTaken;
                }
            }

            existingUser.Username = user.Username.Trim();
            existingUser.Email = user.Email;
            existingUser.FirstName = user.FirstName;
            existingUser.LastName = user.LastName;
            await context.SaveChangesAsync();
            return QueryResult.Success;
        }

        /// <summary>
        /// Retrieves the preferences of the principal user.
        /// </summary>
        /// <param name="nameIdentifier">ID of the principal user</param>
        /// <returns>Result of the query and the preferences, or null if the user has not saved any</returns>
        public async Task<(QueryResult Result, UserPreferences? Preferences)> GetPreferencesAsync(string nameIdentifier)
        {
            if (!Guid.TryParse(nameIdentifier, out var userId))
            {
                return (QueryResult.ParseError, null);
            }

            if (await GetUserByIdAsync(userId) == null)
            {
                return (QueryResult.NotFound, null);
            }

            var preferences = await context.UserPreferences.SingleOrDefaultAsync(p => p.UserId == userId);
            return (QueryResult.Success, preferences);
        }

        /// <summary>
        /// Creates or updates the preferences of the principal user.
        /// </summary>
        /// <param name="preferences">Preferences specified by the principal user. The user ID is ignored.</param>
        /// <param name="nameIdentifier">ID of the principal user</param>
        /// <returns>Result of the transaction and the saved preferences</returns>
        public async Task<(QueryResult Result, UserPreferences? Preferences)> SavePreferencesAsync(UserPreferences preferences, string nameIdentifier)
        {
            var (result, existing) = await GetPreferencesAsync(nameIdentifier);
            if (result != QueryResult.Success)
            {
                return (result, null);
            }

            if (existing == null)
            {
                existing = new UserPreferences { UserId = Guid.Parse(nameIdentifier) };
                context.UserPreferences.Add(existing);
            }
            existing.ArrheniusRateUnits = preferences.ArrheniusRateUnits;
            existing.BranchedRateUnits = preferences.BranchedRateUnits;
            existing.TaylorSeriesRateUnits = preferences.TaylorSeriesRateUnits;
            existing.TernaryChemicalActivationRateUnits = preferences.TernaryChemicalActivationRateUnits;
            existing.TernaryChemicalActivationJpl19RateUnits = preferences.TernaryChemicalActivationJpl19RateUnits;
            existing.TroeRateUnits = preferences.TroeRateUnits;
            existing.TunnelingRateUnits = preferences.TunnelingRateUnits;
            existing.ActivationParameter = preferences.ActivationParameter;
            await context.SaveChangesAsync();
            return (QueryResult.Success, existing);
        }

        /// <summary>
        /// Deletes a specified user.
        /// Fails when the principal user is not the specified user or am admin 
        /// </summary>
        /// <param name="id">ID of the user to delete</param>
        /// <param name="nameIdentifier">ID of the principal user</param>
        /// <returns>Result of the transaction</returns>
        public async Task<QueryResult> DeleteUserAsync(Guid id, string nameIdentifier)
        {
            Guid userId;
            bool validGuid = Guid.TryParse(nameIdentifier, out userId);
            if (!validGuid)
            {
                return QueryResult.ParseError;
            }

            var loggedInUser = await GetUserByIdAsync(userId);
            if (loggedInUser == null)
            {
                return QueryResult.NotFound;
            }

            if (loggedInUser.Id != id && loggedInUser.Role != Role.Admin)
            {
                return QueryResult.NoAccess;
            }

            bool hasPendingChanges = false;
            var verifiedByUser = await context.VerifiedMechanismVersions
                .Where(v => v.VerifierId == id)
                .ToListAsync();

            var ownedFamilies = await context.Families
                .Include(f => f.Owner)
                .Where(f => f.OwnerId == id)
                .ToListAsync();

            var ownedFamilyIds = ownedFamilies.Select(f => f.Id).ToList();
            var verifiedInOwnedFamilies = ownedFamilyIds.Count > 0
                ? await context.VerifiedMechanismVersions
                    .Include(v => v.Family)
                        .ThenInclude(f => f.Owner)
                    .Include(v => v.Mechanism)
                    .Include(v => v.FamilyVersion)
                    .Where(v => ownedFamilyIds.Contains(v.FamilyId))
                    .ToListAsync()
                : new List<VerifiedMechanismVersion>();

            if (verifiedByUser.Count > 0 || verifiedInOwnedFamilies.Count > 0)
            {
                var archiveOwner = await FamilyArchiveHelper.ResolveArchiveOwnerAsync(context, excludedUserId: id);
                if (archiveOwner == null)
                {
                    return QueryResult.NoAccess;
                }

                foreach (var ver in verifiedByUser)
                {
                    ver.VerifierId = archiveOwner.Id;
                    ver.Verifier = archiveOwner;
                    hasPendingChanges = true;
                }

                foreach (var family in ownedFamilies)
                {
                    var familyVersions = verifiedInOwnedFamilies
                        .Where(v => v.FamilyId == family.Id)
                        .ToList();
                    if (familyVersions.Count > 0)
                    {
                        FamilyArchiveHelper.ArchiveFamilyVerifiedVersions(context, family, archiveOwner, familyVersions);
                        hasPendingChanges = true;
                    }
                }
            }

            var deprecatedOrArchivedByUser = await context.VerifiedMechanismVersions
                .Where(v => v.DeprecatedById == id || v.ArchivedById == id)
                .ToListAsync();
            foreach (var ver in deprecatedOrArchivedByUser)
            {
                if (ver.DeprecatedById == id)
                {
                    ver.DeprecatedById = null;
                    ver.DeprecatedBy = null;
                }
                if (ver.ArchivedById == id)
                {
                    ver.ArchivedById = null;
                    ver.ArchivedBy = null;
                }
                hasPendingChanges = true;
            }

            if (hasPendingChanges)
            {
                await context.SaveChangesAsync();
            }

            await context.ExecuteDeleteAsync(context.Users.Where(u => u.Id == id));
            return QueryResult.Success;
        }
    }
}
