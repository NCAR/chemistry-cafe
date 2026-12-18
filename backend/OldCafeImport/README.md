# Old Chemistry Cafe import

This console program imports the old Chemistry Cafe database into the current schema (#221).
The old database is PostgreSQL, from the app at git tag `v1.0.0`.
The program writes one family to the PostgreSQL database of the current app.

The import code is in the API project, in `ChemistryCafeAPI/SeedData/Legacy/`, because the seed uses it too.
This program only reads the old database and runs that code.

## The seed

The backend seed adds the legacy family from a snapshot of the old database:
`ChemistryCafeAPI/SeedData/Legacy/oldcafe-snapshot.json.gz`.

- **The snapshot.** It holds the result of each query of the import, and nothing more.
  So it has no passwords and no initials.
  The old users keep their usernames and names.
- **When it runs.** The seed runs when `SEED_DATABASE` is on and the "Legacy Chemistry Cafe" family is not in the database.
  It also runs again when an earlier seed did not finish.
  A family with fewer verified versions than tags is not finished, so the seed imports it again.
  It runs in the background after the app starts, because it takes longer than the health checks wait.
- **The settings.**

  | Variable | Default | Meaning |
  |---|---|---|
  | `SEED_LEGACY_FAMILY` | `true` | Add the legacy family. An empty value also means `true`. |

- **The comments.** The comments on a reaction go into its Other Properties as `comments`.
  Each comment has the username, the date and the note.
- **The log.** Each row of the old `log` table becomes a change set in the History tab, with the user and the date.
  The note has the text of the change and the comment of the user.
  The change set has no entries, because the old text has no state before and after the change.
- **The tags.** The seed adds a verified version for each of the 313 old tags.
  This makes about 650 MB of tables.
- **The owner.** The `NCAR` user owns the family. The normal seed makes this user.
- **Accounts.** An old user has no sign-in account.
  To give a person their old user, set `OrcidId` or `GoogleId` on that user row before the person signs in for the first time.

## Export the snapshot

Export the snapshot again after a change to a query of the import.
The `LegacyFamilySeederTests` fail when the import asks for a query that the snapshot does not have.

1. Do steps 1 and 2 of [Run the import](#run-the-import). The values of the current database are not necessary.
2. Run the program with `--export-snapshot`:

   ```sh
   cd backend/OldCafeImport
   dotnet run -- --export-snapshot ../ChemistryCafeAPI/SeedData/Legacy/oldcafe-snapshot.json.gz
   ```

## Run the import

1. Restore the old dump into a PostgreSQL 10 container with a local port:

   ```sh
   docker run -d --name oldcafe-pg -p 127.0.0.1:5433:5432 \
     -e POSTGRES_PASSWORD=oldcafe -e POSTGRES_DB=chem3 \
     -v /path/to/cafe.data.backup:/dump/cafe.data.backup:ro postgres:10
   docker exec oldcafe-pg pg_restore -U postgres -d chem3 --no-owner --no-privileges /dump/cafe.data.backup
   ```

2. Set the connection values. The `POSTGRES_*` values are the same as the backend values in `.env`.
   From the host, `POSTGRES_HOST` must be `127.0.0.1`, not `postgres`.

   ```sh
   set -a && source .env && set +a
   export POSTGRES_HOST=127.0.0.1
   export OLD_CAFE_CONNECTION="Host=127.0.0.1;Port=5433;Username=postgres;Password=oldcafe;Database=chem3"
   ```

3. Run the program:

   ```sh
   cd backend/OldCafeImport
   dotnet run -- --public
   ```

The options are:

| Option | Meaning |
|---|---|
| `--family-name <name>` | The name of the new family. The default is "Legacy Chemistry Cafe". |
| `--owner <username>` | The owner of the family. The user must exist. The default is `NCAR`. |
| `--public` | Make the family public. Without this option, the family is private. |
| `--skip-tags` | Import only the current version. This run takes about 10 seconds. |
| `--snapshot <path>` | Read the old data from a snapshot file, not from PostgreSQL. `OLD_CAFE_CONNECTION` is then not necessary. |
| `--export-snapshot <path>` | Write the snapshot file and stop. The program does not write to the current database. |

A full run takes about 3 minutes.
The family name sets the family id.
So a second run with the same name deletes the first import and then imports again.

## What the import does

The old app does not change a reaction row. An edit makes a new row, and a tag points to the rows of that time.

- **Current version.** The current version holds each reaction row that a branch uses.
  It also holds each row that no branch and no tag uses. These rows get `obsolete: true`.
- **Branches.** Each branch becomes a mechanism.
  The 2 deprecated branches and their tags are not imported.
- **Tags.** Each tag that is not buggy becomes a verified mechanism version.
  Each verified version has its own frozen family version with only the species and reactions of the tag.
  The tag user is the verifier. The tag comments become the notes.
- **Species.** Each molecule becomes a species.
  The formula goes into `formula`, and the CAM-chem columns go into `cam_chem`.
  The Henry's law columns go into `henrys_law` (`type`, `kh_298`, `dh_r`, `k1_298`, `dh1_r`, `k2_298`, `dh2_r`, `sources`).
  The old export used them only for the KPP `.hnr` file of WRF and BOXMOX, so they are not under `cam_chem`.
  The molecular weight changes from g mol-1 to kg mol-1.
  A name that a reaction uses but the molecules table does not have becomes a species with `not_in_molecules: true`.
- **Phase.** Each version has one phase, "gas", with all of its species.
- **Other properties.** The keys are stored without the `__` prefix. The editor and the export add it.
- **Groups.** Each old family becomes a species group.
  The reaction groups and the photolysis groups become reaction groups. Two groups with the same name become one group.
- **Users.** The program matches each old user by username.
  An old user with no match gets a placeholder user with the same username. The placeholder has no sign-in account.
  Each old user with `edit = 1` becomes an editor of the family.
- **WRF custom rates.** A reaction with a WRF custom rate has `wrf_chem.custom_rate` with the call, and `wrf_chem.custom_rate_code` with the Fortran function.
  The KPP `.def` file needs the function. Reactions that share a function each have a copy.
- **Mechanism lists.** Each mechanism has the CESM lists in `cam_chem`: `fixed`, `not_transported`, `externals`, `external_forcing`, `rdiags`, and `species_diagnostics`.
  The WRF species diagnostics go into `wrf_chem.species_diagnostics`.
  Each species diagnostic is `{name, first, second}`, and each side is `{species: name}` or `{group: name}`.
- **References.** The program writes the old references into `references` on each reaction.
  The Other Properties modal has no tab for them. They show only in the Key/Value and Edit JSON tabs.
- **Traceability.** Each species, reaction, and mechanism has `oldcafe_id` with the old row id.
  Each verified version has `oldcafe_tag_id` and `oldcafe_tag_file` with the old tag.

### Reaction types

The program changes the rate constants from (cm3 molecule-1)^(order-1) s-1 to SI units.

| Old columns | New type | Parameters |
|---|---|---|
| All of `r1` to `r5` | Troe | `k0A = r1`, `k0B = -r2`, `kinfA = r3`, `kinfB = -r4`, `Fc = r5`, `N = 1` |
| `r1`, and maybe `r2` | Arrhenius | `A = r1`, `C = r2` |
| Photolysis row | Photolysis | `scalingFactor = tuv_coeff`. The CAM label goes into `cam_chem.rate`. |
| No rate columns | User defined | The CAM user rate (`usr_*`) is the reaction name. |

The new Troe type includes `[M]`. So the program removes `M` from the reactants and the products of each Troe reaction.
In the other reaction types, `M` stays a reactant.

## Not imported yet

- The comments and the log. They can become change sets.
- The deprecated branches and their tags.

## Points to review

- The removal of `M` from the Troe reactions.
- 149 reaction labels have more than one row in the branches. The family has a reaction for each row, so some names occur more than one time.
- The placeholder users.
