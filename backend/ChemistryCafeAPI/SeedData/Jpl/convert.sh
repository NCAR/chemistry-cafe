#!/usr/bin/env bash
# Makes jpl-seed.json.gz from the JPL chemical kinetics evaluations.
#
# Usage: ./convert.sh [work_dir]
#
# The script needs curl, pdftotext (poppler), python3 and node. It downloads
# the PDF files of the evaluations into work_dir (default: a new temporary
# folder), makes text files with "pdftotext -layout", converts the text with
# jpl_parse.py, and writes the seed with generate-jpl-seed.mjs. The PDF files
# are about 90 MB, so they are not in the repository.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
work="${1:-$(mktemp -d)}"
mkdir -p "$work/pdf" "$work/text" "$work/out"

base="https://science.jpl.nasa.gov/media/documents"
files=(
  Atmos97_Anotated
  JPL_00-03
  JPL_02-25_rev02
  JPL_15_AllInOne
  JPL09_16Nov09_Sander
  JPL_10-6_Final_15June2011_20110620
  JPL_Publication_15-10
  NASA-JPL_Evaluation_19-5
  NASA_Data_Evaluation_20
)

for name in "${files[@]}"; do
  if [ ! -s "$work/pdf/$name.pdf" ]; then
    echo "Download $name.pdf"
    curl -fsSL -o "$work/pdf/$name.pdf" "$base/$name.pdf"
  fi
  pdftotext -layout "$work/pdf/$name.pdf" "$work/text/$name.txt"
done

python3 -I "$here/jpl_parse.py" "$work/text" "$work/out" > "$work/out/stdout.txt"
node "$here/generate-jpl-seed.mjs" "$work/out/family.json"
echo "The parser output is in $work/out. Look at rows/*.json for the rows that it did not convert."
