using System.Data.Common;

namespace ChemistryCafeAPI.SeedData.Legacy;

// The rows of the old PostgreSQL database (git tag v1.0.0) that the import
// uses. The reader loads all of them into memory, because the old database is
// small.

public record OldMolecule(
    int Id, string Name, string? Formula, string? Description,
    Dictionary<string, object> CamChem, Dictionary<string, object> HenrysLaw, string? MolecularWeight);

public record OldProduct(string Name, double Coefficient);

/// <summary>
/// A row of the reactions table or of the photolysis table. The old app does
/// not change a row. An edit makes a new row, so each row is one version of a
/// reaction.
/// </summary>
public record OldReaction(
    string Key, bool IsPhotolysis, string Label, bool Obsolete, string? GroupKey,
    double?[] Rates, string? Cph, string? WrfCustomRate, string? WrfCustomRateCode,
    string? PhotolysisRate, string? TuvLabel, double? TuvCoefficient,
    string? WrfPhotoRate, double? WrfPhotoCoefficient,
    List<string> Reactants, List<OldProduct> Products);

public record OldBranch(int Id, string Name, bool Deprecated);

public record OldTag(int Id, string Name, int? UserId, int BranchId, DateTime Date, string? FileName);

public record OldUser(int Id, string Username, string? FirstName, string? LastName, bool CanEdit);

/// <summary>A row of the log table: the text of one change and the comment of the user.</summary>
public record OldLogEntry(int? UserId, DateTime Date, string Change, string? Comment);

public record OldGroup(string Key, string Name, string? Description, int? Ordering);

public class OldCafeData
{
    public List<OldMolecule> Molecules { get; } = new();
    public Dictionary<string, OldReaction> Reactions { get; } = new();
    public List<OldBranch> Branches { get; } = new();
    public Dictionary<int, HashSet<string>> BranchReactions { get; } = new();
    public List<OldTag> Tags { get; } = new();
    public Dictionary<int, HashSet<string>> TagReactions { get; } = new();
    public Dictionary<int, List<string>> TagComments { get; } = new();
    public List<OldUser> Users { get; } = new();
    public List<OldGroup> SpeciesGroups { get; } = new();
    public Dictionary<string, List<int>> SpeciesGroupMembers { get; } = new();
    public List<OldGroup> ReactionGroups { get; } = new();
    public Dictionary<int, Dictionary<string, object>> MechanismCamChem { get; } = new();
    public Dictionary<int, Dictionary<string, object>> MechanismWrfChem { get; } = new();
    public Dictionary<int, HashSet<int>> MechanismListSpecies { get; } = new();
    public Dictionary<string, List<string>> ReactionReferences { get; } = new();
    public Dictionary<string, List<Dictionary<string, object>>> ReactionRdiags { get; } = new();
    /// <summary>The comments of each reaction row: the username, the date and the note.</summary>
    public Dictionary<string, List<Dictionary<string, object>>> ReactionComments { get; } = new();
    public List<OldLogEntry> Log { get; } = new();

    /// <summary>
    /// Reads the rows from a source: the old PostgreSQL database, or a
    /// snapshot of the rows that the import uses.
    /// </summary>
    public static async Task<OldCafeData> LoadAsync(IOldCafeSource source)
    {
        var data = new OldCafeData();

        Task Each(string sql, Action<DbDataReader> read) => source.EachAsync(sql, read);

        static string? Text(DbDataReader r, int i) => r.IsDBNull(i) ? null : r.GetString(i);
        static int? Int(DbDataReader r, int i) => r.IsDBNull(i) ? null : r.GetInt32(i);
        // Real columns are read as text, so a float4 value such as 2.08e-11
        // does not get extra digits.
        static double? Number(DbDataReader r, int i) =>
            r.IsDBNull(i) ? null : double.Parse(r.GetString(i), System.Globalization.CultureInfo.InvariantCulture);

        // Species externals go into the CAM-chem properties of each species.
        var speciesExternals = new Dictionary<int, List<string>>();
        await Each(
            "SELECT se.species_id, e.name FROM species_externals se JOIN externals e ON e.id = se.external_id ORDER BY e.ordering, e.name",
            r => Add(speciesExternals, r.GetInt32(0), r.GetString(1)));

        await Each(
            @"SELECT id, name, formula, description, transport::text, source::text, aerosol, solve::text,
                     wet_dep, dry_dep, henrys_law_type, molecular_weight, kh_298, dh_r, k1_298, dh1_r,
                     k2_298, dh2_r, henrys_sources
              FROM molecules ORDER BY id",
            r =>
            {
                var cam = new Dictionary<string, object>();
                string[] names = { "transport", "source", "aerosol", "solve", "wet_dep", "dry_dep" };
                for (int i = 0; i < names.Length; i++)
                {
                    if (!r.IsDBNull(4 + i))
                    {
                        cam[names[i]] = r.GetValue(4 + i);
                    }
                }
                // The old export used the Henry's law values only for the KPP
                // .hnr file of WRF and BOXMOX, so they are not CAM-chem values.
                var henry = new Dictionary<string, object>();
                if (!r.IsDBNull(10))
                {
                    henry["type"] = r.GetValue(10);
                }
                string[] textNames = { "kh_298", "dh_r", "k1_298", "dh1_r", "k2_298", "dh2_r", "sources" };
                for (int i = 0; i < textNames.Length; i++)
                {
                    string? value = Text(r, 12 + i);
                    if (!string.IsNullOrWhiteSpace(value))
                    {
                        henry[textNames[i]] = value.Trim();
                    }
                }
                int id = r.GetInt32(0);
                if (speciesExternals.TryGetValue(id, out var externals))
                {
                    cam["externals"] = externals;
                }
                data.Molecules.Add(new OldMolecule(
                    id, r.GetString(1).Trim(), Text(r, 2), Text(r, 3), cam, henry, Text(r, 11)));
            });

        // Reactants and products of the thermal reactions.
        var reactants = new Dictionary<string, List<string>>();
        await Each("SELECT reaction_id, moleculename FROM reactionreactants",
            r => Add(reactants, "R" + r.GetInt32(0), r.GetString(1).Trim()));
        var products = new Dictionary<string, List<OldProduct>>();
        await Each("SELECT reaction_id, moleculename, coefficient::text FROM reactionproducts",
            r => Add(products, "R" + r.GetInt32(0), new OldProduct(r.GetString(1).Trim(), Number(r, 2) ?? 1)));
        await Each("SELECT photolysisid, moleculename, coefficient::text FROM photolysisproducts",
            r => Add(products, "P" + r.GetInt32(0), new OldProduct(r.GetString(1).Trim(), Number(r, 2) ?? 1)));

        await Each(
            @"SELECT r.id, r.label, r.obsolete, r.group_id, r.r1::text, r.r2::text, r.r3::text, r.r4::text,
                     r.r5::text, r.cph::text, w.name, w.code
              FROM reactions r LEFT JOIN wrf_custom_rates w ON w.id = r.wrf_custom_rate_id",
            r =>
            {
                string key = "R" + r.GetInt32(0);
                data.Reactions[key] = new OldReaction(
                    key, false, (Text(r, 1) ?? "").Trim(), !r.IsDBNull(2) && r.GetBoolean(2),
                    r.IsDBNull(3) ? null : "R" + r.GetInt32(3),
                    new[] { Number(r, 4), Number(r, 5), Number(r, 6), Number(r, 7), Number(r, 8) },
                    Text(r, 9), Text(r, 10), Text(r, 11), null, null, null, null, null,
                    reactants.GetValueOrDefault(key) ?? new(), products.GetValueOrDefault(key) ?? new());
            });

        await Each(
            @"SELECT p.id, p.rate, p.moleculename, p.obsolete, p.group_id, t.label, p.tuv_coeff::text,
                     w.name, p.wrf_photo_rates_coeff::text
              FROM photolysis p
              LEFT JOIN tuv t ON t.id = p.tuv_id
              LEFT JOIN wrf_photo_rates w ON w.id = p.wrf_photo_rates_id",
            r =>
            {
                string key = "P" + r.GetInt32(0);
                string rate = (Text(r, 1) ?? "").Trim();
                data.Reactions[key] = new OldReaction(
                    key, true, rate, !r.IsDBNull(3) && r.GetBoolean(3),
                    r.IsDBNull(4) ? null : "P" + r.GetInt32(4),
                    new double?[5], null, null, null, rate, Text(r, 5), Number(r, 6), Text(r, 7), Number(r, 8),
                    new List<string> { r.GetString(2).Trim() }, products.GetValueOrDefault(key) ?? new());
            });

        await Each("SELECT id, name, deprecated FROM branches ORDER BY id",
            r => data.Branches.Add(new OldBranch(r.GetInt32(0), r.GetString(1).Trim(), !r.IsDBNull(2) && r.GetBoolean(2))));
        await Each(
            // Some link rows have a null id. The import skips them.
            "SELECT branch_id, 'R' || reaction_id FROM branchreactions WHERE branch_id IS NOT NULL AND reaction_id IS NOT NULL " +
            "UNION SELECT branch_id, 'P' || photolysis_id FROM branchphotolysis WHERE branch_id IS NOT NULL AND photolysis_id IS NOT NULL",
            r => AddToSet(data.BranchReactions, r.GetInt32(0), r.GetString(1)));

        await Each("SELECT id, given_name, user_id, branch_id, date, filename FROM tags WHERE NOT coalesce(buggy, false) ORDER BY date, id",
            r => data.Tags.Add(new OldTag(r.GetInt32(0), r.GetString(1).Trim(), Int(r, 2), r.GetInt32(3),
                r.GetDateTime(4).ToUniversalTime(), Text(r, 5))));
        await Each("SELECT tag_id, 'R' || reaction_id FROM tag_reactions WHERE tag_id IS NOT NULL AND reaction_id IS NOT NULL " +
            "UNION SELECT tag_id, 'P' || photolysis_id FROM tag_photolysis WHERE tag_id IS NOT NULL AND photolysis_id IS NOT NULL",
            r => AddToSet(data.TagReactions, r.GetInt32(0), r.GetString(1)));
        await Each("SELECT tc.tag_id, c.note FROM tag_comments tc JOIN comments c ON c.id = tc.comment_id WHERE coalesce(c.note, '') <> '' ORDER BY c.date",
            r => Add(data.TagComments, r.GetInt32(0), r.GetString(1).Trim()));

        await Each("SELECT id, username, firstname, lastname, coalesce(edit, 0) FROM users ORDER BY id",
            r => data.Users.Add(new OldUser(r.GetInt32(0), r.GetString(1).Trim(), Text(r, 2), Text(r, 3), r.GetInt32(4) == 1)));

        await Each("SELECT id, name, description, ordering FROM families ORDER BY ordering, id",
            r => data.SpeciesGroups.Add(new OldGroup("F" + r.GetInt32(0), r.GetString(1).Trim(), Text(r, 2), Int(r, 3))));
        await Each("SELECT families_id, species_id FROM species_families",
            r => Add(data.SpeciesGroupMembers, "F" + r.GetInt32(0), r.GetInt32(1)));

        // The reaction groups and the photolysis groups have only a
        // description. It becomes the group name.
        await Each("SELECT id, description, ordering FROM reaction_groups ORDER BY ordering, id",
            r => data.ReactionGroups.Add(new OldGroup("R" + r.GetInt32(0), (Text(r, 1) ?? "").Trim(), null, Int(r, 2))));
        await Each("SELECT id, description, ordering FROM photolysis_groups ORDER BY ordering, id",
            r => data.ReactionGroups.Add(new OldGroup("P" + r.GetInt32(0), (Text(r, 1) ?? "").Trim(), null, Int(r, 2))));

        // The CAM-chem lists of each mechanism (branch).
        Dictionary<string, object> Cam(int branchId)
        {
            if (!data.MechanismCamChem.TryGetValue(branchId, out var cam))
            {
                cam = new Dictionary<string, object>();
                data.MechanismCamChem[branchId] = cam;
            }
            return cam;
        }
        void AddName(int branchId, string list, string name)
        {
            var cam = Cam(branchId);
            if (!cam.TryGetValue(list, out var value))
            {
                value = new List<string>();
                cam[list] = value;
            }
            ((List<string>)value).Add(name);
        }

        await Each("SELECT me.mechanism_id, e.name FROM mechanism_externals me JOIN externals e ON e.id = me.external_id ORDER BY e.ordering, e.name",
            r => AddName(r.GetInt32(0), "externals", r.GetString(1).Trim()));
        foreach (var (table, list) in new[] { ("mechanism_fixed", "fixed"), ("mechanism_nottransported", "not_transported") })
        {
            await Each($"SELECT t.mechanism_id, m.id, m.name FROM {table} t JOIN molecules m ON m.id = t.species_id ORDER BY m.name",
                r =>
                {
                    AddName(r.GetInt32(0), list, r.GetString(2).Trim());
                    AddToSet(data.MechanismListSpecies, r.GetInt32(0), r.GetInt32(1));
                });
        }
        await Each("SELECT f.mechanism_id, m.id, m.name, f.forcing FROM mechanism_extforcing f JOIN molecules m ON m.id = f.species_id ORDER BY m.name",
            r =>
            {
                var cam = Cam(r.GetInt32(0));
                if (!cam.TryGetValue("external_forcing", out var value))
                {
                    value = new List<Dictionary<string, object>>();
                    cam["external_forcing"] = value;
                }
                var entry = new Dictionary<string, object> { ["species"] = r.GetString(2).Trim() };
                if (!r.IsDBNull(3))
                {
                    entry["forcing"] = r.GetString(3);
                }
                ((List<Dictionary<string, object>>)value).Add(entry);
                AddToSet(data.MechanismListSpecies, r.GetInt32(0), r.GetInt32(1));
            });
        await Each("SELECT md.mechanism_id, d.name, d.cesm_namelist, d.formula FROM mechanism_rdiags md JOIN rdiags d ON d.id = md.rdiag_id ORDER BY d.name",
            r =>
            {
                var cam = Cam(r.GetInt32(0));
                if (!cam.TryGetValue("rdiags", out var value))
                {
                    value = new List<Dictionary<string, object>>();
                    cam["rdiags"] = value;
                }
                var entry = new Dictionary<string, object> { ["name"] = r.GetString(1).Trim() };
                if (!r.IsDBNull(2)) entry["cesm_namelist"] = r.GetString(2);
                if (!r.IsDBNull(3)) entry["formula"] = r.GetString(3);
                ((List<Dictionary<string, object>>)value).Add(entry);
            });

        // The species-level diagnostics of each mechanism, for CESM and for
        // WRF. Each side of a diagnostic is a species or a family (a species
        // group).
        var speciesDiagnostics = new Dictionary<int, Dictionary<string, object>>();
        await Each(
            @"SELECT d.id, d.name, m1.name, f1.name, m2.name, f2.name
              FROM sdiags d
              LEFT JOIN molecules m1 ON m1.id = d.species_id LEFT JOIN families f1 ON f1.id = d.family_id
              LEFT JOIN molecules m2 ON m2.id = d.species_id2 LEFT JOIN families f2 ON f2.id = d.family_id2",
            r =>
            {
                static Dictionary<string, object> Side(string? species, string? group) =>
                    species != null
                        ? new Dictionary<string, object> { ["species"] = species.Trim() }
                        : new Dictionary<string, object> { ["group"] = (group ?? "").Trim() };
                speciesDiagnostics[r.GetInt32(0)] = new Dictionary<string, object>
                {
                    ["name"] = r.GetString(1).Trim(),
                    ["first"] = Side(Text(r, 2), Text(r, 3)),
                    ["second"] = Side(Text(r, 4), Text(r, 5)),
                };
            });
        foreach (var (table, target) in new[] { ("mechanism_sdiags", data.MechanismCamChem), ("mechanism_wrf_sdiags", data.MechanismWrfChem) })
        {
            await Each($"SELECT mechanism_id, sdiag_id FROM {table} WHERE mechanism_id IS NOT NULL AND sdiag_id IS NOT NULL ORDER BY sdiag_id",
                r =>
                {
                    if (!speciesDiagnostics.TryGetValue(r.GetInt32(1), out var diagnostic)) return;
                    if (!target.TryGetValue(r.GetInt32(0), out var properties))
                    {
                        properties = new Dictionary<string, object>();
                        target[r.GetInt32(0)] = properties;
                    }
                    if (!properties.TryGetValue("species_diagnostics", out var list))
                    {
                        list = new List<Dictionary<string, object>>();
                        properties["species_diagnostics"] = list;
                    }
                    ((List<Dictionary<string, object>>)list).Add(diagnostic);
                });
        }

        await Each(
            @"SELECT 'R' || rr.reaction_id, coalesce(nullif(f.label, ''), f.original_name), f.citation, f.doi
              FROM reactions_references rr JOIN ref_files f ON f.id = rr.reference_id",
            r =>
            {
                string label = Text(r, 1) ?? "";
                string citation = Text(r, 2) ?? "";
                string? doi = Text(r, 3);
                string text = string.IsNullOrWhiteSpace(doi) ? $"{label}: {citation}" : $"{label}: {citation} doi:{doi}";
                Add(data.ReactionReferences, r.GetString(0), text.Trim());
            });

        await Each(
            @"SELECT 'R' || rd.reaction_id, d.name, rd.coefficient::text, d.formula
              FROM reaction_rdiags rd JOIN rdiags d ON d.id = rd.rdiags_id",
            r =>
            {
                var entry = new Dictionary<string, object> { ["name"] = r.GetString(1).Trim() };
                if (!r.IsDBNull(2)) entry["coefficient"] = Number(r, 2)!;
                // The CESM export lists the diagnostic with its formula.
                if (!r.IsDBNull(3)) entry["formula"] = r.GetString(3);
                Add(data.ReactionRdiags, r.GetString(0), entry);
            });

        // The comments that the old users wrote on a reaction or a photolysis
        // row. The tag comments are read above.
        await Each(
            @"SELECT 'R' || rc.reaction_id, u.username, c.date, c.note
              FROM reactioncomments rc JOIN comments c ON c.id = rc.comment_id LEFT JOIN users u ON u.id = c.user_id
              WHERE coalesce(c.note, '') <> ''
              UNION ALL
              SELECT 'P' || pc.photolysis_id, u.username, c.date, c.note
              FROM photolysiscomments pc JOIN comments c ON c.id = pc.comment_id LEFT JOIN users u ON u.id = c.user_id
              WHERE coalesce(c.note, '') <> ''
              ORDER BY 3, 1",
            r =>
            {
                var entry = new Dictionary<string, object>();
                if (!r.IsDBNull(1)) entry["user"] = r.GetString(1).Trim();
                if (!r.IsDBNull(2))
                {
                    entry["date"] = r.GetDateTime(2).ToUniversalTime()
                        .ToString("yyyy-MM-ddTHH:mm:ssZ", System.Globalization.CultureInfo.InvariantCulture);
                }
                entry["note"] = r.GetString(3).Replace("\r\n", "\n").Trim();
                Add(data.ReactionComments, r.GetString(0), entry);
            });

        await Each("SELECT user_id, date, change, comment FROM log WHERE coalesce(change, '') <> '' ORDER BY date, id",
            r => data.Log.Add(new OldLogEntry(Int(r, 0), r.GetDateTime(1).ToUniversalTime(),
                r.GetString(2).Replace("\r\n", "\n").Trim(), Text(r, 3)?.Replace("\r\n", "\n").Trim())));

        return data;
    }

    private static void Add<TKey, TValue>(Dictionary<TKey, List<TValue>> map, TKey key, TValue value) where TKey : notnull
    {
        if (!map.TryGetValue(key, out var list))
        {
            list = new List<TValue>();
            map[key] = list;
        }
        list.Add(value);
    }

    private static void AddToSet<TKey, TValue>(Dictionary<TKey, HashSet<TValue>> map, TKey key, TValue value) where TKey : notnull
    {
        if (!map.TryGetValue(key, out var set))
        {
            set = new HashSet<TValue>();
            map[key] = set;
        }
        set.Add(value);
    }
}
