# JPL chemical kinetics evaluations

The backend seeds the family "JPL Chemical Kinetics Evaluations" from
`jpl-seed.json.gz`. The seed runs after the app starts. It adds the family
only when the family is not in the database. `SEED_JPL_FAMILY=false` stops it.

## The family

- The family has one mechanism for each full evaluation: 12, 14, 15, 17, 18,
  19 and 20. The supplements 13 and 16 are not mechanisms.
- A reaction with the same parameters in more than one evaluation is one
  reaction in the family. The mechanisms share it.
- When the parameters of a reaction changed, the family has one reaction for
  each parameter set. The name then ends with the first evaluation of the set,
  for example `2 HO2 -> H2O2 + O2 [JPL17]`.
- The Other Properties of a reaction keep the printed JPL values, the note
  label, and the list of evaluations (`jpl evaluations`).
- The Other Properties of a mechanism keep the publication, the year and the
  URL of the PDF file.
- Each reaction is in one reaction group. The groups are the subsections of
  the JPL tables: Ox, O(1D), Singlet O2, HOx, NOx, Organic, FOx, ClOx, BrOx,
  IOx, SOx and Metal. When a reaction is in more than one evaluation, the
  newest evaluation gives the group.

## How the converter finds the group

1. A bimolecular row uses the first letter of its note label (B is HOx, C is
   NOx, and so on). The letter A holds Ox, O(1D) and Singlet O2. The
   reactants then select one of the three.
2. A termolecular row uses the last subsection heading above it in the table.
3. The other rows (photolysis, chemical activation, rows without a note) use
   the reactants. JPL puts a reaction in the last subsection of the elements
   of its reactants. This rule gives the JPL group for 3,863 of the 3,866 rows
   that have a note letter or a heading.

## How the converter maps the rates

`F` is the Avogadro constant times 1e-6. The converter multiplies a rate
constant of order `n` by `F^(n-1)` to change cm3 molecule-1 to m3 mol-1.

| JPL table | Reaction type |
|---|---|
| Bimolecular | `ARRHENIUS` with `C = -E/R`. An [M] term adds `M` as a reactant. |
| Termolecular | `TROE` with `Fc = 0.6`. A row with only k0 or only kinf is `ARRHENIUS`. |
| Chemical activation, evaluations 15 to 18 | `TERNARY_CHEMICAL_ACTIVATION` |
| Chemical activation, evaluations 19 and 20 | `TERNARY_CHEMICAL_ACTIVATION_JPL19` |
| Equilibrium constants | A reverse `TROE` reaction, only when the evaluation gives the forward rate |
| Photolysis | `PHOTOLYSIS`. The cross sections stay in TUV-x. |

- `TERNARY_CHEMICAL_ACTIVATION_JPL19` gives the total rate of the two
  channels. The reaction has the products of the chemical activation channel.
  The Other Property `jpl association products` keeps the products of the
  association channel.
- JPL gives no product names for some rows. These reactions have the species
  `products` as their product, and the flag `unknown_products`.
- A row that gives only k(298) has `A = k(298)` and `C = 0`, with the flag
  `k298_only_assumed_T_independent`.

## Rows that the family does not have

- Rows that give only an upper or a lower limit.
- Rows that give the value only in a note ("See Note").
- Rows that the parser cannot read, for example a formula that pdftotext
  split from its subscripts. The parser lists them in `rows/<eval>.json`.

## Make the seed file again

JPL publishes the evaluations only as PDF files. The PDF files are about
90 MB, so they are not in the repository.

1. Make sure that `curl`, `pdftotext` (poppler), `python3` and `node` are
   on the computer.
2. Run `./convert.sh <work_dir>` in this folder.
3. Look at the counts that the script writes, and at `<work_dir>/out/rows/`.
4. Commit the new `jpl-seed.json.gz`.

The seed adds the family only when it is missing. To get a new seed file into
a database that has the family, delete the family first.

- `jpl_parse.py` reads the text of the PDF files and writes MUSICA v1
  mechanisms and `family.json`.
- `generate-jpl-seed.mjs` changes `family.json` to the seed form.
- `JplFamilySeeder.cs` adds the family to the database.
