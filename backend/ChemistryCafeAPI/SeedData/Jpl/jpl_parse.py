#!/usr/bin/env python3
"""Converts the JPL chemical kinetics evaluations to MUSICA v1 reactions.

JPL publishes the evaluations only as PDF files. convert.sh downloads them
and makes text files with "pdftotext -layout". This script reads the text.

Run with:  python3 -I jpl_parse.py <text_dir> <out_dir>

The input text is untrusted data. This script only reads it with regular
expressions. It writes:
  <out_dir>/rows/<eval>.json        all parsed rows plus failures (raw records)
  <out_dir>/mechanisms/<eval>.json  one MUSICA v1 mechanism per evaluation
  <out_dir>/family.json             one family for all full evaluations. The
                                    mechanisms share the reactions with the
                                    same parameters. generate-jpl-seed.mjs
                                    makes the backend seed from this file.
  <out_dir>/summary.json            counts
"""
import json
import os
import re
import sys
from collections import OrderedDict, defaultdict

NA_CM = 6.02214076e23 * 1e-6  # cm3 molecule-1  ->  m3 mol-1

# ---------------------------------------------------------------------------
# Evaluation configuration
# ---------------------------------------------------------------------------
FAMILY_NAME = "JPL Chemical Kinetics Evaluations"
JPL_DOCS = "https://science.jpl.nasa.gov/media/documents/"
EVALS = [
    # id, file, publication, year, termolecular reference T, CA form, kind
    dict(id="JPL12", file="Atmos97_Anotated", url=JPL_DOCS + "Atmos97_Anotated.pdf", pub="97-4", year=1997, tref=300, ca="old", kind="full"),
    dict(id="JPL13", file="JPL_00-03", url=JPL_DOCS + "JPL_00-03.pdf", pub="00-3", year=2000, tref=300, ca="old", kind="supplement"),
    dict(id="JPL14", file="JPL_02-25_rev02", url=JPL_DOCS + "JPL_02-25_rev02.pdf", pub="02-25", year=2003, tref=300, ca="old", kind="full"),
    dict(id="JPL15", file="JPL_15_AllInOne", url=JPL_DOCS + "JPL_15_AllInOne.pdf", pub="06-2", year=2006, tref=300, ca="old", kind="full"),
    dict(id="JPL16", file="JPL09_16Nov09_Sander", url=JPL_DOCS + "JPL09_16Nov09_Sander.pdf", pub="09-31", year=2009, tref=300, ca="old", kind="supplement"),
    dict(id="JPL17", file="JPL_10-6_Final_15June2011_20110620", url=JPL_DOCS + "JPL_10-6_Final_15June2011_20110620.pdf", pub="10-6", year=2011, tref=300, ca="old", kind="full"),
    dict(id="JPL18", file="JPL_Publication_15-10", url=JPL_DOCS + "JPL_Publication_15-10.pdf", pub="15-10", year=2015, tref=300, ca="old", kind="full"),
    dict(id="JPL19", file="NASA-JPL_Evaluation_19-5", url=JPL_DOCS + "NASA-JPL_Evaluation_19-5.pdf", pub="19-5", year=2019, tref=298, ca="new", kind="full"),
    dict(id="JPL20", file="NASA_Data_Evaluation_20", url=JPL_DOCS + "NASA_Data_Evaluation_20.pdf", pub="25-1", year=2025, tref=298, ca="new", kind="full"),
]

# ---------------------------------------------------------------------------
# Text normalization
# ---------------------------------------------------------------------------
ARROWS = ["→", "", "®", "↔", ""]


def norm_line(line):
    s = line.rstrip("\n")
    s = s.replace("–", "-").replace("−", "-").replace("‐", "-")
    s = s.replace(" ", " ")
    s = s.replace("", "ν").replace("", "Σ").replace("", "Δ").replace("∆", "Δ").replace("", "")
    for a in ARROWS:
        s = s.replace(a, " -> ")
    # Eval 20 termolecular / equilibrium tables: "!" and " D " are arrows
    return s


NUM_SCI = r"\d+(?:\.\d+)?\s*[x×]\s*10\s*-?\s*\d+"
NUM_PAREN = r"\(\d+(?:\.\d+)?(?:\s*±\s*\d+(?:\.\d+)?)?\)\s*\(\s*-?\d+\s*\)"


def parse_num(tok):
    """Parse '8.0x10-12', '8.0×10-12', '(6.0) (-34)', '(6.0±0.5) (-34)', '2.1' ."""
    if tok is None:
        return None
    t = tok.strip()
    m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*[x×]\s*10\s*(-?)\s*(\d+)", t)
    if m:
        return float(m.group(1)) * 10 ** (int(m.group(3)) * (-1 if m.group(2) else 1))
    m = re.fullmatch(r"\((\d+(?:\.\d+)?)(?:\s*±\s*[\d.]+)?\)\s*\(\s*(-?\d+)\s*\)", t)
    if m:
        return float(m.group(1)) * 10 ** int(m.group(2))
    m = re.fullmatch(r"[-+]?\d*\.?\d+", t)
    if m:
        return float(t)
    return None


def parse_er(tok):
    """E/R like '2060', '-55', '2060±250', '-(70±100)', '0±100'."""
    t = tok.strip()
    m = re.fullmatch(r"(-?)\((\d+)\s*±\s*\d+\)", t)
    if m:
        return -float(m.group(2)) if m.group(1) else float(m.group(2))
    m = re.fullmatch(r"([-+]?\d+(?:\.\d+)?)(?:\s*±\s*\d+)?", t)
    if m:
        return float(m.group(1))
    return None


# ---------------------------------------------------------------------------
# Species and reaction text
# ---------------------------------------------------------------------------
ANNOT = re.compile(r"\((?:See|see)[^)]*\)|\[(?:See|see)[^\]]*\]|\(Criegee intermediate\)|See Note|\((?:CFC|HFC|HCFC|Halon|HFO|HFE|HCFO|PFC|FC|HG)[- ][^)]*\)?|\(\d\)\s*$|H-abstraction\s+rxns\.?")
ADDUCT = re.compile(r"[•·∙]|(?<=[A-Za-z0-9)])\.(?=[A-Z])")
UNKNOWN_PRODUCTS = {"products", "product", "Products", "Product", "Nonradicalproducts", "QuenchingandReaction",
                    "Quenchingand", "OtherProducts", "otherproducts", "Otherproducts", "--"}
# Some PDF fonts give Greek capitals that look like Latin letters (ΗΟΙ for HOI).
GREEK_LOOKALIKES = str.maketrans("ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ", "ABEZHIKMNOPTYX")


def fix_species(s):
    s = s.strip().strip(",;")
    s = s.replace("O( D)", "O(1D)").replace("O( P)", "O(3P)").replace("O(1 D)", "O(1D)")
    s = ADDUCT.sub("·", s)
    s = re.sub(r"\s+", "", s)
    s = s.translate(GREEK_LOOKALIKES)
    s = s.replace("\u2211", "\u03a3").replace("\uf020", "")  # n-ary sum for Sigma; a private-use space
    s = re.sub(r"^(products)(--|\(P=1atm\))$", r"\1", s)  # a note after "products"
    if s != "--":
        s = re.sub(r"-+$", "", s)  # "H--": a dash after a formula
    s = re.sub(r"^([EZ])-", r"(\1)-", s)  # older evaluations write E-CHF=CHCF3 for (E)-CHF=CHCF3
    s = s.replace("O(3P)", "O")  # JPL writes O(3P) and O for the same species
    if s == "HO":
        s = "OH"
    s = s.replace("O2(1D)", "O2(1\u0394)").replace("O2(1S)", "O2(1\u03a3)")  # Eval 20 font: D=Delta, S=Sigma
    s = s.replace("\u00ba", "\u2261")  # Eval 20 font: triple bond
    return s


def split_side(side):
    """Return list of (species, coefficient) for one side of a reaction."""
    side = ANNOT.sub(" ", side)
    side = side.replace("hv", "hν").replace("hn", "hν") if False else side
    # split on ' + ' or '+' with spaces; avoid splitting ion charges (rare)
    parts = re.split(r"\s*\+\s*(?=\S)", side.strip())
    out = []
    for p in parts:
        p = p.strip()
        if not p:
            continue
        m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*([A-Z(\[].*)", p)
        coef = 1.0
        if m and not re.match(r"\d+-", p):
            coef = float(m.group(1))
            p = m.group(2)
        sp = fix_species(p)
        if not sp:
            continue
        out.append((sp, coef))
    merged = OrderedDict()
    for sp, c in out:
        merged[sp] = merged.get(sp, 0.0) + c
    return list(merged.items())


def parse_reaction(text):
    """Split 'A + B -> C + D' into components. Return (reactants, products, flags)."""
    t = ANNOT.sub(" ", text)
    t = t.replace("[M]", " ")
    if "->" not in t:
        return None
    lhs, rhs = t.split("->", 1)
    rhs = rhs.replace("->", " ")
    reac = split_side(lhs)
    prod = split_side(rhs)
    flags = []
    reac = [(s, c) for s, c in reac if s != "M"]
    prod_clean = []
    for s, c in prod:
        if s == "M":
            continue
        if s in UNKNOWN_PRODUCTS or s.lower() in ("products", "product"):
            flags.append("unknown_products")
            continue
        prod_clean.append((s, c))
    if not reac:
        flags.append("no_reactants")
    return reac, prod_clean, flags


def rxn_key(reac, prod):
    r = " + ".join(f"{'' if c == 1 else ('%g ' % c)}{s}" for s, c in sorted(reac))
    p = " + ".join(f"{'' if c == 1 else ('%g ' % c)}{s}" for s, c in sorted(prod)) or "products"
    return f"{r} -> {p}"


# ---------------------------------------------------------------------------
# Section location
# ---------------------------------------------------------------------------
def find_sections(lines):
    """Find line indexes of tables. Returns dict of (start, end)."""
    def first(pattern, start=0, flags=0):
        rx = re.compile(pattern, flags)
        for i in range(start, len(lines)):
            if rx.search(lines[i]) and "....." not in lines[i]:
                return i
        return None

    sec = {}
    t1 = first(r"Table 1\.\s+Rate Constants for Second Order|Table 1A: Ox Reactions|Rate Constants for Bimolecular Reactions|^\s*Table 1-1\.|Table 1\.\s+Rate Constants for Bimolecular")
    if t1 is None:
        t1 = first(r"Rate Constants for Second Order Reactions|RATE CONSTANT DATA|^\s+Ox Reactions\s*$")
    t2 = first(r"Table 2[-–]?1?\.?\s+Rate Constants for (Termolecular|Association)|Table 2\.\s+Rate Constants for Association", (t1 or 0) + 1)
    t22 = first(r"Table 2-2 Rate Constants for Chemical Activation Reactions\s*$", (t2 or 0) + 1)
    t3 = first(r"Table 3[-:]?1?\.?\s*:?\s*Equilibrium Constants\s*$|Table 3\.\s+Equilibrium Constants", (t2 or 0) + 1)
    t4 = first(r"Table 4-1\.\s+Photochemical (Reactions|Processes)", (t3 or t2 or 0) + 1)
    if t4 is None:
        t4 = first(r"PHOTOCHEMICAL DATA\s*$", (t3 or t2 or 0) + 1)
    sec["bimolecular"] = (t1, t2 or t3 or t4)
    sec["termolecular"] = (t2, t22 if t22 else t3)
    sec["chemact"] = (t22, t3) if t22 else (None, None)
    sec["equilibrium"] = (t3, t4)
    sec["photolysis"] = (t4, t4 + 200 if t4 is not None else None)
    return sec


# ---------------------------------------------------------------------------
# Bimolecular (Table 1)
# ---------------------------------------------------------------------------
NUMTOK = rf"(?:{NUM_SCI})"
NOTE = r"[A-Z]\d+[a-z]?(?:\s*,\s*[A-Z]?\d+[a-z]?)*"
ER = r"(?:-?\(\d+\s*±\s*\d+\)|[-+]?\d+(?:\.\d+)?(?:\s*±\s*\d+)?)"
TR = r"(?:(?P<trange>\d{2,4}(?:\s*-\s*\d{2,4})?)\s+)?"
TAIL_FULL = re.compile(
    rf"(?:^|\s{{2,}}|^\s*){TR}(?P<A>{NUMTOK})(?P<AM>\s*\[M\])?\s+(?P<ER>{ER})\s+"
    rf"(?P<k>{NUMTOK})(?P<kM>\s*\[M\])?\s+(?P<f>\d+(?:\.\d+)?)(?:\s+(?P<g>\d+))?(?:\s+(?P<note>{NOTE}))?\s*$")
TAIL_K = re.compile(
    rf"(?:\s{{2,}}){TR}(?P<k>{NUMTOK})\s+(?P<f>\d+(?:\.\d+)?)(?:\s+(?P<g>\d+))?(?:\s+(?P<note>{NOTE}))?\s*$")
SEE_TABLE = re.compile(r"\(?See (Table|Note)|See Table 2", re.I)
UPPER_LIMIT = re.compile(r"[<>]\s*\d")
REFLIKE = re.compile(r"\d{4}[,;]|doi|J\. ?Phys|Chem\.|et al|Phys\. Chem|Int\. J")
JUNK = re.compile(r"^[\s!M]*$")
RATIO = re.compile(r"^(?P<lt><)?\s*(?P<v>\d*\.?\d+)(?:\s*(?:±\s*[\d.]+|\([\d.\- ]+\)|[-+]\s*\d*\.?\d+))?\s*(?:[A-Z]\d+)?\s*$")


def has_num(s):
    return re.search(NUMTOK, s) is not None


def clean_pre(p):
    p = re.sub(r"^[\s!]+", " ", p)
    return p.strip()


def is_text_line(s):
    return s.strip() != "" and not has_num(s) and not REFLIKE.search(s) and not JUNK.match(s)


def comps_text(reac):
    return " + ".join(f"{'' if c == 1 else ('%g ' % c)}{sp}" for sp, c in reac)


def parse_branch_block(lines, i0, end):
    """O(1D)-style branch block after a total-loss row. Returns (branches, next_index, problems)."""
    branches = []
    floats = []
    problems = []
    j = i0
    blank = 0
    while j < end:
        s = norm_line(lines[j]).replace("O( D)", "O(1D)")
        st = s.strip()
        if not st:
            blank += 1
            if blank >= 2:
                break
            j += 1
            continue
        blank = 0
        if TAIL_FULL.search(s) and not st.startswith("->"):
            break
        if st.startswith("->"):
            body = st[2:].strip()
            parts = re.split(r"\s{2,}", body, maxsplit=1)
            prod = parts[0]
            rest = parts[1].strip() if len(parts) > 1 else ""
            rest = re.sub(r"\s+[A-Z]\d+\s*$", "", rest).strip()
            branches.append(dict(prod=prod, ratio=rest or None, line=j + 1, raw=st))
        elif re.match(r"^\s*\d*\.?\d+\s*(±\s*[\d.]+|\([\d.\- ]+\))?\s*([A-Z]\d+)?\s*$", s):
            floats.append((j, re.sub(r"\s+[A-Z]\d+\s*$", "", st)))
        elif re.match(r"^\s*[A-Z]\d+\s*$", s) or re.match(r"^[\s\d.()$#&'*+\-]*$", s):
            pass
        else:
            break
        j += 1
    for line_idx, val in floats:
        cands = [b for b in branches if b["ratio"] is None]
        if not cands:
            continue
        best = min(cands, key=lambda b: abs(b["line"] - 1 - line_idx))
        best["ratio"] = val
    return branches, j, problems


def m_term_text_is_broken(pre, text):
    """True when the text of a row with an [M] term names no real reaction."""
    if text is None:
        # "M" alone, or "M H O +O" where pdftotext split the subscripts of
        # "M + HO2 + HO2" from the letters.
        return pre.strip() in ("", "M") or re.match(r"^M\s", pre.strip()) is not None
    pr = parse_reaction(text)
    if pr is None or not pr[0]:
        return True
    names = [sp for sp, _ in pr[0] + pr[1]]
    return any(not re.search(r"[A-Za-z]", sp) for sp in names)


def bimolecular(lines, start, end, ev):
    rows, fails = [], []
    last = None  # (reac, prod)
    i = start
    while i < end:
        raw = lines[i]
        s = norm_line(raw).replace("O( D)", "O(1D)")
        if REFLIKE.search(s):
            i += 1
            continue
        m = TAIL_FULL.search(s)
        k_only = None
        if not m:
            mk = TAIL_K.search(s)
            if mk and not UPPER_LIMIT.search(s) and not SEE_TABLE.search(s):
                pre_k = s[: mk.start()]
                if "->" in pre_k and len(re.findall(NUMTOK, s)) == 1:
                    k_only = mk
        if not m and not k_only:
            if "->" in s and SEE_TABLE.search(s) and "Table" not in s:
                fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="value_only_in_note"))
            elif "->" in s and UPPER_LIMIT.search(s):
                fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="upper_or_lower_limit_only"))
            elif "->" in s and has_num(s) and not SEE_TABLE.search(s):
                fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="row_pattern_not_matched"))
            i += 1
            continue
        mm = m or k_only
        pre = clean_pre(s[: mm.start()])
        nxt = norm_line(lines[i + 1]) if i + 1 < end else ""
        prv = norm_line(lines[i - 1]) if i > start else ""
        text = None
        total_row = False
        if re.fullmatch(r"[13]", pre) and is_text_line(prv) and ("( D)" in prv or "( P)" in prv):
            pre = prv.strip().replace("O( D)", "O(1D)").replace("O( P)", "O(3P)")
        if "->" in pre and not pre.endswith("->") and not pre.startswith("->"):
            text = pre
        elif pre.startswith("->") and pre != "->":
            if last is None:
                fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="branch_without_parent"))
                i += 1
                continue
            text = comps_text(last[0]) + " " + pre
        elif pre.endswith("->") and is_text_line(nxt):
            text = pre + " " + nxt.strip()
        elif pre == "" or pre == "->":
            if is_text_line(prv) and "->" in prv and not prv.strip().startswith("->"):
                text = clean_pre(prv)
                if text.endswith("->") and is_text_line(nxt):
                    text += " " + nxt.strip()
            elif is_text_line(prv) and prv.strip().startswith("->") and last is not None:
                text = comps_text(last[0]) + " " + prv.strip()
            elif is_text_line(nxt) and "->" in nxt:
                text = clean_pre(nxt)
            elif m and m.group("AM") and last is not None:
                text = comps_text(last[0]) + " -> " + comps_text(last[1])
            else:
                fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="reaction_text_not_found"))
                i += 1
                continue
        else:
            if is_text_line(prv) and prv.strip().endswith("->"):
                text = clean_pre(prv) + " " + pre
            elif "+" in pre or re.match(r"^\S+$", pre):
                total_row = True
            else:
                fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="reaction_text_not_found"))
                i += 1
                continue
        if m and m.group("AM") and last is not None and m_term_text_is_broken(pre, text):
            # The [M] term of a rate is on the line after the reaction, for
            # example 2 HO2 -> H2O2 + O2. The text left of the numbers is then
            # only "M" or broken, so the row belongs to the reaction before.
            text = comps_text(last[0]) + " -> " + comps_text(last[1])
            total_row = False
        A = parse_num(m.group("A")) if m else parse_num(k_only.group("k"))
        ERv = parse_er(m.group("ER")) if m else 0.0
        k298 = parse_num(mm.group("k"))
        base = dict(section="bimolecular", line=i + 1, raw=raw.strip(), A=A, ER=ERv,
                    third_body=bool(m and m.group("AM")), k298=k298, f=float(mm.group("f")),
                    g=float(mm.group("g")) if mm.group("g") else None, note=mm.group("note"))
        extra_flags = ["k298_only_assumed_T_independent"] if k_only else []
        if total_row:
            reac = split_side(pre)
            branches, j, _ = parse_branch_block(lines, i + 1, end)
            made = 0
            for b in branches:
                rt = (b["ratio"] or "").strip()
                rm = RATIO.match(rt) if rt else None
                if not rt:
                    fails.append(dict(section="bimolecular", line=b["line"], raw=b["raw"], reason="branch_ratio_missing"))
                    continue
                if rm is None:
                    fails.append(dict(section="bimolecular", line=b["line"], raw=b["raw"], reason="branch_ratio_not_a_number"))
                    continue
                ratio = float(rm.group("v"))
                if rm.group("lt") or ratio == 0:
                    continue
                pr = parse_reaction(comps_text(reac) + " -> " + b["prod"])
                if pr is None:
                    continue
                row = dict(base, reac=reac, prod=pr[1], flags=pr[2] + extra_flags + ["from_total_with_branching_ratio"],
                           A=A * ratio, k298=k298 * ratio, branching=ratio, line=b["line"])
                rows.append(row)
                made += 1
            if made == 0:
                rows.append(dict(base, reac=reac, prod=[], flags=["unknown_products", "total_loss_only"] + extra_flags))
            last = (reac, [])
            i = max(j, i + 1)
            continue
        if text.rstrip().endswith("+") and is_text_line(nxt):
            text = text.rstrip() + " " + nxt.strip()
        pr = parse_reaction(text)
        if pr is None or not pr[0] or any(not sp for sp, _ in pr[0]):
            fails.append(dict(section="bimolecular", line=i + 1, raw=raw.strip(), reason="reaction_text_unparsed", text=text))
            i += 1
            continue
        reac, prod, flags = pr
        last = (reac, prod)
        rows.append(dict(base, reac=reac, prod=prod, flags=flags + extra_flags))
        i += 1
    return rows, fails



# ---------------------------------------------------------------------------
# Termolecular (Table 2-1) and old chemical activation rows
# ---------------------------------------------------------------------------
K = rf"(?:{NUM_SCI}|{NUM_PAREN}|-)"
NUMF = r"(?:[-+]?\d*\.?\d+(?:\s*±\s*[\d.]+)?|-)"
TERM_DATA = re.compile(
    rf"(?P<k0>{K})\s+(?P<n>{NUMF})?\s+(?P<kinf>{K})\s+(?P<m>{NUMF})"
    rf"(?:\s+(?P<k298>{NUM_SCI}))?(?:\s+(?P<f>\d*\.?\d+)(?:\s+(?P<g>-?\d+))?)?(?:\s+(?P<note>{NOTE}))?\s*$"
)


def term_arrow(s):
    s = re.sub(r"\s{3,}[A-Z]\d+[a-z]?\s*$", "", s)
    # Eval 20 uses "!" for the arrow in Table 2-1
    s2 = re.sub(r"(?<=\S) ! (?=\S)", " -> ", s)
    s2 = re.sub(r"^\s*!\s*$", "", s2)
    s2 = re.sub(r"^(\s*)!\s+(?=[A-Za-z(])", r"\1-> ", s2)
    s2 = re.sub(r"(?<=\S) !(?=\s{2,}|\s*$)", " ->", s2)
    return s2


def termolecular(lines, start, end, ev):
    rows, fails = [], []
    used_rxn = set()
    last_reac = None
    data_idx = []
    for i in range(start, end):
        s = term_arrow(norm_line(lines[i]))
        m = TERM_DATA.search(s)
        if m and (parse_num(m.group("k0")) is not None or parse_num(m.group("kinf")) is not None):
            if re.search(r"et al|doi|\d{4},", s):
                continue
            data_idx.append((i, m, s))
    for i, m, s in data_idx:
        pre = s[: m.start()].strip()
        text = None
        cand = []
        if "->" in pre:
            text = pre
        else:
            # look at neighbor lines for the reaction text
            for j in (i - 1, i + 1, i - 2, i + 2):
                if start <= j < end and j not in used_rxn:
                    t = term_arrow(norm_line(lines[j]))
                    if "->" in t and not TERM_DATA.search(t):
                        cand.append((j, t))
                        break
            if cand:
                j, t = cand[0]
                used_rxn.add(j)
                if t.strip().startswith("->") and j - 1 >= start:
                    up = term_arrow(norm_line(lines[j - 1])).strip()
                    up = re.sub(r"\s+M$", "", up)
                    if up and "->" not in up and not TERM_DATA.search(up) and re.search(r"[A-Za-z]", up) and not re.search(r"Reactions$", up):
                        t = up + " " + t.strip()
                text = (pre + " " + t.strip()).strip() if pre and not pre.startswith("(") else t.strip()
                # wrapped product on the next line (e.g. "CH3CH2C(O)O2 + NO2 ->\nCH3CH2C(O)O2NO2")
                if text.endswith("->") and j + 1 < end:
                    text += " " + norm_line(lines[j + 1]).strip()
        if text is None:
            fails.append(dict(section="termolecular", line=i + 1, raw=lines[i].strip(), reason="no_reaction_text_found"))
            continue
        text = re.sub(r"\s+M\s+", " ", " " + text + " ").strip()
        if text.startswith("->"):
            if last_reac is None:
                fails.append(dict(section="termolecular", line=i + 1, raw=lines[i].strip(), reason="branch_without_parent"))
                continue
            text = " + ".join(sp for sp, c in last_reac) + " " + text
        pr = parse_reaction(text)
        if pr is None or not pr[0]:
            fails.append(dict(section="termolecular", line=i + 1, raw=lines[i].strip(), reason="reaction_text_unparsed", text=text))
            continue
        reac, prod, flags = pr
        last_reac = reac
        k0 = parse_num(m.group("k0")) if m.group("k0") != "-" else None
        kinf = parse_num(m.group("kinf")) if m.group("kinf") != "-" else None
        n = parse_num(re.sub(r"±.*", "", m.group("n"))) if m.group("n") and m.group("n") != "-" else 0.0
        mm = parse_num(re.sub(r"±.*", "", m.group("m"))) if m.group("m") and m.group("m") != "-" else 0.0
        if n is None:
            n = 0.0
        if mm is None:
            mm = 0.0
        row = dict(section="termolecular", line=i + 1, raw=lines[i].strip(), text=text, reac=reac, prod=prod, flags=flags,
                   k0=k0, n=n, kinf=kinf, m=mm, k298=parse_num(m.group("k298")) if m.group("k298") else None,
                   f=float(m.group("f")) if m.group("f") else None, g=float(m.group("g")) if m.group("g") else None,
                   note=m.group("note"))
        # old-style chemical activation: kinf in s-1 (exponent > 0)
        if kinf is not None and kinf > 1.0:
            row["section"] = "chemact_old"
        rows.append(row)
    return rows, fails


# ---------------------------------------------------------------------------
# New-style chemical activation (Table 2-2, JPL19/JPL20)
# ---------------------------------------------------------------------------
CA_DATA = re.compile(
    rf"^(?P<reac>\S.*?)\s{{2,}}(?P<k0>{NUM_SCI})\s+(?P<n>[-+]?\d*\.?\d+)\s+(?P<kinf>{NUM_SCI})\s+(?P<m>[-+]?\d*\.?\d+)\s+"
    rf"(?P<A>{NUM_SCI})\s+(?P<B>[-+]?\d+)\s+(?P<k298>{NUM_SCI})\s+(?P<f>\d*\.?\d+)\s+(?P<g>\d+)\s+(?P<note>[A-Z]\d+)\s*$"
)


def chemact_new(lines, start, end, ev):
    rows, fails = [], []
    i = start
    while i < end:
        s = norm_line(lines[i])
        m = CA_DATA.match(s)
        if m:
            reac = split_side(m.group("reac"))
            prods = []
            j = i + 1
            while j < end and len(prods) < 2:
                t = term_arrow(norm_line(lines[j])).strip()
                t = re.sub(r"^[!\s]*->\s*|^!+\s*", "", t) if ("->" in t or t.startswith("!")) else t
                if t and t not in ("M",) and not re.match(r"^[!M\s]*$", t) and not CA_DATA.match(norm_line(lines[j])):
                    prods.append(t)
                j += 1
            if len(prods) < 2:
                fails.append(dict(section="chemact_new", line=i + 1, raw=lines[i].strip(), reason="products_not_found"))
            else:
                assoc = split_side(prods[0])
                ca = split_side(prods[1])
                rows.append(dict(section="chemact_new", line=i + 1, raw=lines[i].strip(), reac=reac, prod_assoc=assoc,
                                 prod_ca=ca, k0=parse_num(m.group("k0")), n=float(m.group("n")),
                                 kinf=parse_num(m.group("kinf")), m=float(m.group("m")), A=parse_num(m.group("A")),
                                 B=float(m.group("B")), k298=parse_num(m.group("k298")), f=float(m.group("f")),
                                 g=float(m.group("g")), note=m.group("note"), flags=[]))
            i = j
            continue
        i += 1
    return rows, fails


# ---------------------------------------------------------------------------
# Equilibrium constants (Table 3-1)
# ---------------------------------------------------------------------------
EQ_DATA = re.compile(
    rf"(?P<A>{NUM_SCI}|{NUM_PAREN})\s+(?P<B><?\d+(?:\s*±\s*\d+)?)\s+(?P<K><?{NUM_SCI}|<?{NUM_PAREN})"
)


def equilibrium(lines, start, end, ev):
    rows, fails = [], []
    for i in range(start, end):
        s = norm_line(lines[i])
        s = re.sub(r"(?<=\S) D (?=\S)", " -> ", s)
        m = EQ_DATA.search(s)
        if not m or re.search(r"et al|doi|\d{4},", s):
            continue
        pre = s[: m.start()].strip()
        text = pre
        if "->" not in pre or pre.endswith("->"):
            prv = re.sub(r"(?<=\S) D\s*$", " ->", norm_line(lines[i - 1]).rstrip())
            nxt = norm_line(lines[i + 1]).strip() if i + 1 < end else ""
            if "->" not in pre and prv.strip().endswith("->"):
                text = prv.strip() + " " + (pre or nxt)
            elif pre.endswith("->"):
                text = pre + " " + nxt
        if "<" in m.group("B") or "<" in m.group("K"):
            fails.append(dict(section="equilibrium", line=i + 1, raw=lines[i].strip(), reason="limit_only"))
            continue
        pr = parse_reaction(text)
        if pr is None or not pr[0]:
            fails.append(dict(section="equilibrium", line=i + 1, raw=lines[i].strip(), reason="reaction_text_unparsed", text=text))
            continue
        reac, prod, flags = pr
        rows.append(dict(section="equilibrium", line=i + 1, raw=lines[i].strip(), reac=reac, prod=prod, flags=flags,
                         A=parse_num(m.group("A")), B=float(re.sub(r"±.*", "", m.group("B"))),
                         K298=parse_num(m.group("K"))))
    return rows, fails


# ---------------------------------------------------------------------------
# Photolysis list (Table 4-1)
# ---------------------------------------------------------------------------
PHOTO = re.compile(r"(?:(?P<id>[A-Z]\d+)\.?\s+)?(?P<reac>[A-Za-z0-9(][^\s]*(?:\s\([^)]*\))?)\s*(?:\+?\s*h[νnv]?\s*)?->\s*(?P<prod>.+?)(?=\s{3,}|$)")


def photolysis(lines, start, end, ev):
    rows, fails = [], []
    seen = set()
    for i in range(start, min(end, len(lines))):
        s = norm_line(lines[i])
        if re.search(r"SECTION 4|^\s*4\.\d|Table 4-2|Table 4-1\. Combined", s) and i > start + 5:
            break
        for m in PHOTO.finditer(s):
            reac = fix_species(re.sub(r"\(.*?\)$", "", m.group("reac")) if "(HFC" in m.group("reac") or "(HCFC" in m.group("reac") or "(CFC" in m.group("reac") or "(Halon" in m.group("reac") else m.group("reac"))
            prod_txt = re.sub(r"\s+(R,N|R|N|\(\d\))\s*$", "", m.group("prod").strip())
            prods = split_side(prod_txt)
            unknown = any(p.lower() in ("products", "product") for p, _ in prods)
            prods = [(p, c) for p, c in prods if p.lower() not in ("products", "product")]
            key = (reac, tuple(prods))
            if key in seen:
                continue
            seen.add(key)
            rows.append(dict(section="photolysis", line=i + 1, raw=m.group(0).strip(), reac=[(reac, 1.0)], prod=prods,
                             flags=["unknown_products"] if unknown else [], jpl_id=m.group("id")))
    return rows, fails


# ---------------------------------------------------------------------------
# Conversion to MUSICA v1
# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# Reaction groups: the subsections of the JPL tables
# ---------------------------------------------------------------------------
GROUPS = ["Ox", "O(1D)", "Singlet O2", "HOx", "NOx", "Organic", "FOx", "ClOx", "BrOx", "IOx", "SOx", "Metal"]
# The termolecular table has a heading for each subsection.
HEADING = re.compile(r"^\s*(O\s*x|O\s*\(\s*1\s*D\s*\)|Singlet O2|H\s*O\s*x|N\s*O\s*x|Organic|Hydrocarbon|F\s*O\s*x"
                     r"|Cl\s*O\s*x|Br\s*O\s*x|I\s*O\s*x|S\s*O\s*x|Metal|Sodium)\s+[Rr]eactions\b")
HEADING_GROUP = {"Hydrocarbon": "Organic", "Sodium": "Metal"}
# The note label of a bimolecular row starts with the letter of its
# subsection. A holds Ox, O(1D) and Singlet O2.
NOTE_GROUP = dict(B="HOx", C="NOx", D="Organic", E="FOx", F="ClOx", G="BrOx", H="IOx", I="SOx", J="Metal")
METALS = {"Na", "K", "Mg", "Fe", "Ca", "Hg"}


def species_group(names):
    """Give the JPL subsection of a reaction from its reactants.

    JPL puts a reaction in the last subsection of the elements of its
    reactants. This rule gives the same subsection as the note letter for
    3,384 of the 3,387 labeled bimolecular rows of the full evaluations.
    """
    names = [n for n in names if n != "M"]
    if any(n.startswith("O(1D)") for n in names):
        return "O(1D)"
    if any(n.startswith("O2(1") for n in names):
        return "Singlet O2"
    # Criegee intermediates (CH2OO, syn-CH3CHOO) and compounds with a word
    # name (Furan, iso-Butene) are in Organic.
    if any(re.search(r"C.*HOO$|CH2OO", n) or re.search(r"[a-z]{3,}", re.sub(r"^(iso|cis|trans|anti|syn|cyclo)-", "", n))
           for n in names):
        return "Organic"
    elements = set()
    for n in names:
        elements |= set(re.findall(r"[A-Z][a-z]?", re.sub(r"\((?:1D|3P|1\u0394|1\u03a3)\)", "", n)))
    if elements & METALS:
        return "Metal"
    for group, element in (("SOx", "S"), ("IOx", "I"), ("BrOx", "Br"), ("ClOx", "Cl"), ("FOx", "F"),
                           ("Organic", "C"), ("NOx", "N"), ("HOx", "H")):
        if element in elements:
            return group
    return "Ox"


def assign_groups(rows, lines, sections):
    """Set row["group"] from the JPL headings or note letters, else from the reactants."""
    headings = []
    t0, t1 = sections["termolecular"]
    if t0 is not None:
        for i in range(t0, min(t1 or len(lines), len(lines))):
            mh = HEADING.match(lines[i])
            if mh:
                name = re.sub(r"\s+", "", mh.group(1))
                name = {"SingletO2": "Singlet O2"}.get(name, name)
                headings.append((i + 1, HEADING_GROUP.get(name, name)))
    for row in rows:
        group = None
        names = [sp for sp, _ in row["reac"]]
        if row["section"] in ("termolecular", "chemact_old"):
            before = [g for line, g in headings if line < row["line"]]
            group = before[-1] if before else None
        elif row["section"] == "bimolecular" and row.get("note"):
            letter = row["note"][:1]
            if letter == "A":
                group = species_group(names) if species_group(names) in ("O(1D)", "Singlet O2") else "Ox"
            else:
                group = NOTE_GROUP.get(letter)
        row["group"] = group if group in GROUPS else species_group(names)


def comp(lst):
    out = []
    for s, c in lst:
        d = {"species name": s}
        d["coefficient"] = c
        out.append(d)
    return out


# JPL gives no product names for some rows. These reactions use one
# placeholder species with this name as the product.
UNKNOWN_PRODUCT_SPECIES = "products"


def products_of(prod, flags):
    """Give the product list, with the placeholder species when JPL names no products."""
    prod = list(prod)
    if "unknown_products" in (flags or []) or not prod:
        prod.append((UNKNOWN_PRODUCT_SPECIES, 1.0))
    return prod


def r6(x):
    return float("%.6g" % x)


def to_musica(row, ev):
    """Return a list of (key, musica_reaction_dict) for one parsed row."""
    tref = ev["tref"]
    out = []
    sec = row["section"]
    jpl = {"__jpl section": sec, "__jpl line": row["line"]}
    flags = row.get("flags") or []
    if sec in ("bimolecular", "termolecular", "chemact_old", "photolysis"):
        row = dict(row, prod=products_of(row["prod"], flags))
    if row.get("note"):
        jpl["__jpl note"] = row["note"]
    if row.get("flags"):
        jpl["__jpl flags"] = row["flags"]
    if row.get("group"):
        jpl["__jpl group"] = row["group"]
    if sec == "bimolecular":
        reac = list(row["reac"])
        order = sum(c for _, c in reac) + (1 if row["third_body"] else 0)
        if row["third_body"]:
            reac = reac + [("M", 1.0)]
        r = {"type": "ARRHENIUS", "A": r6(row["A"] * NA_CM ** (order - 1)), "B": 0.0, "C": -row["ER"], "D": 300.0,
             "E": 0.0, "gas phase": "gas", "reactants": comp(reac), "products": comp(row["prod"])}
        if order != 2 and not row["third_body"]:
            jpl["__jpl flags"] = jpl.get("__jpl flags", []) + [f"reaction_order_{order:g}"]
        jpl["__jpl k298 [cm3 molecule-1 s-1]"] = row["k298"]
        jpl["__jpl A [cm3 molecule-1 s-1]"] = row["A"]
        jpl["__jpl E/R [K]"] = row["ER"]
        r.update(jpl)
        out.append((rxn_key(reac, row["prod"]), r))
    elif sec == "termolecular":
        k0, kinf, n, m = row["k0"], row["kinf"], row["n"], row["m"]
        jpl.update({"__jpl k0": k0, "__jpl n": n, "__jpl kinf": kinf, "__jpl m": m, "__jpl reference T [K]": tref})
        if row.get("k298") is not None:
            jpl["__jpl k(298 K, 1 atm) [cm3 molecule-1 s-1]"] = row["k298"]
        if k0 is not None and kinf is not None:
            r = {"type": "TROE", "k0_A": r6(k0 * (tref / 300.0) ** n * NA_CM ** 2), "k0_B": -n, "k0_C": 0.0,
                 "kinf_A": r6(kinf * (tref / 300.0) ** m * NA_CM), "kinf_B": -m, "kinf_C": 0.0, "Fc": 0.6, "N": 1.0,
                 "gas phase": "gas", "reactants": comp(row["reac"]), "products": comp(row["prod"])}
            r.update(jpl)
            out.append((rxn_key(row["reac"], row["prod"]), r))
        elif k0 is not None:
            reac = list(row["reac"]) + [("M", 1.0)]
            r = {"type": "ARRHENIUS", "A": r6(k0 * NA_CM ** 2), "B": -n, "C": 0.0, "D": float(tref), "E": 0.0,
                 "gas phase": "gas", "reactants": comp(reac), "products": comp(row["prod"])}
            r.update(jpl)
            out.append((rxn_key(row["reac"], row["prod"]) + " (low-pressure limit)", r))
        elif kinf is not None:
            r = {"type": "ARRHENIUS", "A": r6(kinf * NA_CM), "B": -m, "C": 0.0, "D": float(tref), "E": 0.0,
                 "gas phase": "gas", "reactants": comp(row["reac"]), "products": comp(row["prod"])}
            r.update(jpl)
            out.append((rxn_key(row["reac"], row["prod"]) + " (high-pressure limit)", r))
    elif sec == "chemact_old":
        k0, kinf, n, m = row["k0"], row["kinf"], row["n"], row["m"]
        jpl.update({"__jpl k0ca": k0, "__jpl n": n, "__jpl kinfca [s-1]": kinf, "__jpl m": m, "__jpl reference T [K]": tref})
        r = {"type": "TERNARY_CHEMICAL_ACTIVATION", "k0_A": r6(k0 * (tref / 300.0) ** n * NA_CM), "k0_B": -n, "k0_C": 0.0,
             "kinf_A": r6(kinf * (tref / 300.0) ** m), "kinf_B": -m, "kinf_C": 0.0, "Fc": 0.6, "N": 1.0,
             "gas phase": "gas", "reactants": comp(row["reac"]), "products": comp(row["prod"])}
        r.update(jpl)
        out.append((rxn_key(row["reac"], row["prod"]), r))
    elif sec == "chemact_new":
        k0, kinf, n, m = row["k0"], row["kinf"], row["n"], row["m"]
        jpl.update({"__jpl k0": k0, "__jpl n": n, "__jpl kinf": kinf, "__jpl m": m, "__jpl kint A": row["A"],
                    "__jpl kint B [K]": row["B"], "__jpl ktotal(298 K, 1 atm)": row["k298"], "__jpl reference T [K]": tref})
        # TERNARY_CHEMICAL_ACTIVATION_JPL19 gives the total rate k_f + k_ca of
        # the two channels. MUSICA has no type for one channel, so the family
        # has one reaction with the chemical activation products. The products
        # of the association channel stay as an other property.
        jpl["__jpl association products"] = " + ".join(
            f"{'' if c == 1 else ('%g ' % c)}{sp}" for sp, c in row["prod_assoc"])
        rc = {"type": "TERNARY_CHEMICAL_ACTIVATION_JPL19",
              "k0_A": r6(k0 * NA_CM ** 2), "k0_B": -n, "k0_C": 0.0, "k0_D": float(tref),
              "kinf_A": r6(kinf * NA_CM), "kinf_B": -m, "kinf_C": 0.0, "kinf_D": float(tref),
              "kint_A": r6(row["A"] * NA_CM), "kint_B": 0.0, "kint_C": -row["B"], "kint_D": float(tref),
              "Fc": 0.6, "N": 1.0, "gas phase": "gas", "reactants": comp(row["reac"]),
              "products": comp(products_of(row["prod_ca"], []))}
        rc.update(jpl)
        out.append((rxn_key(row["reac"], row["prod_ca"]) + " (total)", rc))
    elif sec == "photolysis":
        r = {"type": "PHOTOLYSIS", "name": "jpl_" + (row.get("jpl_id") or "") + "_" + re.sub(r"[^A-Za-z0-9]+", "_", row["reac"][0][0]),
             "scaling factor": 1.0, "gas phase": "gas", "reactants": comp(row["reac"]), "products": comp(row["prod"])}
        r.update(jpl)
        out.append((rxn_key(row["reac"], row["prod"]) + " (hv)", r))
    return out


def reverse_from_equilibrium(eq_rows, term_rows, ev):
    """For each equilibrium A + B <-> AB with a TROE forward rate, build the reverse TROE: k_rev = k_f / K."""
    out = []
    tref = ev["tref"]
    fwd = {}
    for t in term_rows:
        if t["section"] == "termolecular" and t["k0"] is not None and t["kinf"] is not None:
            fwd[rxn_key(t["reac"], t["prod"])] = t
    used = set()
    unmatched = []
    for e in eq_rows:
        key = rxn_key(e["reac"], e["prod"])
        t = fwd.get(key)
        if t is None:
            unmatched.append(e)
            continue
        KA = e["A"] * NA_CM  # cm3 molecule-1 -> m3 mol-1
        r = {"type": "TROE",
             "k0_A": r6(t["k0"] * (tref / 300.0) ** t["n"] * NA_CM ** 2 / KA), "k0_B": -t["n"], "k0_C": -e["B"],
             "kinf_A": r6(t["kinf"] * (tref / 300.0) ** t["m"] * NA_CM / KA), "kinf_B": -t["m"], "kinf_C": -e["B"],
             "Fc": 0.6, "N": 1.0, "gas phase": "gas", "reactants": comp(e["prod"]), "products": comp(e["reac"]),
             "__jpl section": "equilibrium_reverse", "__jpl line": e["line"], "__jpl K A [cm3 molecule-1]": e["A"],
             "__jpl K B [K]": e["B"], "__jpl K(298 K)": e["K298"], "__jpl group": t.get("group")}
        out.append((rxn_key(e["prod"], e["reac"]) + " (thermal decomposition)", r))
    return out, unmatched


def build_mechanism(ev, entries):
    species = OrderedDict()
    reactions = []
    for key, r in entries:
        for c in r.get("reactants", []) + r.get("products", []):
            species[c["species name"]] = True
        reactions.append(r)
    species.setdefault("M", True)
    sp = []
    for s in species:
        d = {"name": s}
        if s == "M":
            d["is third body"] = True
        sp.append(d)
    needs_14 = any(r["type"] == "TERNARY_CHEMICAL_ACTIVATION_JPL19" for r in reactions)
    return {"version": "1.4.0" if needs_14 else "1.0.0", "name": f"JPL Evaluation {ev['id'][3:]} (JPL Publication {ev['pub']})",
            "species": sp, "phases": [{"name": "gas", "species": [{"name": s["name"]} for s in sp]}],
            "reactions": reactions}


PARAM_KEYS = ["type", "A", "B", "C", "D", "E", "k0_A", "k0_B", "k0_C", "k0_D", "kinf_A", "kinf_B", "kinf_C", "kinf_D",
              "kint_A", "kint_B", "kint_C", "kint_D", "Fc", "N"]


def param_sig(r):
    return tuple((k, r.get(k)) for k in PARAM_KEYS if k in r)


def main():
    text_dir, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(os.path.join(out_dir, "rows"), exist_ok=True)
    os.makedirs(os.path.join(out_dir, "mechanisms"), exist_ok=True)
    summary = OrderedDict()
    per_eval_entries = OrderedDict()
    for ev in EVALS:
        path = os.path.join(text_dir, ev["file"] + ".txt")
        with open(path, encoding="utf-8", errors="replace") as fh:
            lines = fh.readlines()
        sec = find_sections(lines)
        allrows, allfails = [], []
        b0, b1 = sec["bimolecular"]
        if b0 is not None:
            r, f = bimolecular(lines, b0, b1 or len(lines), ev)
            allrows += r
            allfails += f
        t0, t1 = sec["termolecular"]
        term_rows = []
        if t0 is not None:
            r, f = termolecular(lines, t0, t1 or (t0 + 1500), ev)
            term_rows = r
            allrows += r
            allfails += f
        c0, c1 = sec["chemact"]
        if c0 is not None:
            r, f = chemact_new(lines, c0, min(c1 or c0 + 200, c0 + 200), ev)
            allrows += r
            allfails += f
        e0, e1 = sec["equilibrium"]
        eq_rows = []
        if e0 is not None:
            r, f = equilibrium(lines, e0, min(e1 or e0 + 400, e0 + 400), ev)
            eq_rows = r
            allfails += f
        p0, p1 = sec["photolysis"]
        photo_rows = []
        if p0 is not None:
            photo_rows, f = photolysis(lines, p0, p1, ev)
            allfails += f
        assign_groups(allrows + photo_rows, lines, sec)
        entries = []
        conv_fail = []
        for row in allrows + photo_rows:
            try:
                entries += to_musica(row, ev)
            except Exception as exc:  # keep going, report
                conv_fail.append(dict(line=row.get("line"), raw=row.get("raw"), reason=f"convert_error: {exc}"))
        rev, unmatched = reverse_from_equilibrium(eq_rows, term_rows, ev)
        entries += rev
        # A reaction needs at least one reactant. A row that the parser read
        # without reactants is a layout error, so it is left out.
        # A species name without a letter ("2" for O2) comes from a
        # subscript that pdftotext split from its formula. These rows are
        # also left out.
        def problem(r):
            if not r.get("reactants"):
                return "no_reactants"
            names = [c["species name"] for c in r["reactants"] + r["products"]]
            if any(not re.search(r"[A-Za-z]", n) for n in names) or "Reaction" in names:
                return "broken_species_name"
            # Numbers or notes that the parser read as a species name.
            if any(re.search("[\u00b1\u00d7\u03bb]", n) or n == "h\u03bd"
                   or (n.startswith(UNKNOWN_PRODUCT_SPECIES) and n != UNKNOWN_PRODUCT_SPECIES) for n in names):
                return "broken_species_name"
            return None
        conv_fail += [dict(line=r.get("__jpl line"), raw=k, reason=problem(r)) for k, r in entries if problem(r)]
        entries = [(k, r) for k, r in entries if not problem(r)]
        # duplicates inside one evaluation (same reaction key twice): keep both, mark
        seen = defaultdict(int)
        for k, r in entries:
            seen[k] += 1
        per_eval_entries[ev["id"]] = entries
        mech = build_mechanism(ev, entries)
        with open(os.path.join(out_dir, "mechanisms", ev["id"] + ".json"), "w") as fh:
            json.dump(mech, fh, indent=1, ensure_ascii=False)
        with open(os.path.join(out_dir, "rows", ev["id"] + ".json"), "w") as fh:
            json.dump(dict(sections={k: v for k, v in sec.items()}, rows=allrows, equilibrium=eq_rows,
                           photolysis=photo_rows, failures=allfails + conv_fail,
                           equilibrium_without_forward_rate=[rxn_key(e["reac"], e["prod"]) for e in unmatched]),
                      fh, indent=1, ensure_ascii=False)
        cnt = defaultdict(int)
        for row in allrows:
            cnt[row["section"]] += 1
        fcnt = defaultdict(int)
        for f in allfails + conv_fail:
            fcnt[f["reason"]] += 1
        summary[ev["id"]] = OrderedDict(
            kind=ev["kind"], sections={k: [None if v is None else v + 1 for v in vals] for k, vals in sec.items()},
            parsed=dict(cnt), equilibrium_rows=len(eq_rows), equilibrium_reverse_reactions=len(rev),
            equilibrium_without_forward_rate=len(unmatched), photolysis_reactions=len(photo_rows),
            photolysis_unknown_products=sum(1 for p in photo_rows if p["flags"]),
            musica_reactions=len(mech["reactions"]), species=len(mech["species"]),
            duplicate_keys_in_eval=sum(1 for k, v in seen.items() if v > 1),
            unknown_product_reactions=sum(1 for k, r in entries if "unknown_products" in r.get("__jpl flags", [])),
            failures=dict(fcnt))
    # ---- cross-evaluation comparison and combined family --------------------
    full = [e["id"] for e in EVALS if e["kind"] == "full"]

    def printed_sig(r):
        keys = [k for k in r if k.startswith("__jpl") and k not in ("__jpl line", "__jpl note", "__jpl flags",
                "__jpl section", "__jpl channel", "__jpl reference T [K]", "__jpl group") and "k298" not in k and "298 K" not in k
                and "ktotal" not in k and "K(298" not in k]
        return (r["type"],) + tuple((k, r[k]) for k in sorted(keys))

    def compare(evals, flt, sigf):
        by_key = defaultdict(dict)
        for eid in evals:
            for k, r in per_eval_entries[eid]:
                if flt(r):
                    by_key[k].setdefault(eid, r)
        variants = {}
        for k, d in by_key.items():
            sigs = OrderedDict()
            for eid in evals:
                if eid in d:
                    sigs.setdefault(sigf(d[eid]), []).append(eid)
            variants[k] = sigs
        in_all = [k for k, d in by_key.items() if len(d) == len(evals)]
        consec = OrderedDict()
        for a, b in zip(evals, evals[1:]):
            ka = {k: sigf(r) for k, r in per_eval_entries[a] if flt(r)}
            kb = {k: sigf(r) for k, r in per_eval_entries[b] if flt(r)}
            common = set(ka) & set(kb)
            consec[f"{a}->{b}"] = dict(common=len(common), unchanged=sum(1 for k in common if ka[k] == kb[k]),
                                       changed=sum(1 for k in common if ka[k] != kb[k]),
                                       added=len(set(kb) - set(ka)), removed=len(set(ka) - set(kb)))
        hist = defaultdict(int)
        for k, sg in variants.items():
            hist[len(sg)] += 1
        stats = OrderedDict(
            evaluations=evals, distinct_reaction_keys=len(by_key), keys_in_all=len(in_all),
            keys_in_all_same_parameters=sum(1 for k in in_all if len(variants[k]) == 1),
            parameter_sets_per_key_histogram=dict(sorted(hist.items())),
            distinct_parameter_sets=sum(len(sg) for sg in variants.values()),
            reaction_rows_summed_over_evaluations=sum(len(d) for d in by_key.values()),
            consecutive=consec)
        return stats, by_key, variants

    kin = lambda r: r["type"] != "PHOTOLYSIS"
    pho = lambda r: r["type"] == "PHOTOLYSIS"
    main6 = ["JPL14", "JPL15", "JPL17", "JPL18", "JPL19", "JPL20"]
    summary["_comparison_kinetics_SI_parameters"] = compare(full, kin, param_sig)[0]
    summary["_comparison_kinetics_printed_parameters"] = compare(full, kin, printed_sig)[0]
    summary["_comparison_kinetics_printed_parameters_JPL14_to_JPL20"] = compare(main6, kin, printed_sig)[0]
    summary["_comparison_photolysis_channels"] = compare(full, pho, param_sig)[0]
    _, by_key, variants = compare(full, lambda r: True, param_sig)
    # combined family in a simple JSON shape (close to APIFamily)
    fam_species = OrderedDict()
    fam_reactions = []
    groups = {}
    mechs = OrderedDict((eid, []) for eid in full)
    for k, sigs in variants.items():
        for sig, eids in sigs.items():
            base = by_key[k][eids[0]]
            rid = f"r{len(fam_reactions) + 1}"
            rr = dict(base)
            for kk in list(rr):
                if kk in ("__jpl line", "__jpl group"):
                    rr.pop(kk)
            # The newest evaluation of the parameter set gives the subsection.
            group = by_key[k][eids[-1]].get("__jpl group")
            if group:
                groups.setdefault(group, []).append(rid)
            # The text gives at most 3 or 4 digits. Rounding removes the
            # binary noise of the float conversion (2.2999999999999998e-11).
            for kk, vv in rr.items():
                if kk.startswith("__jpl") and isinstance(vv, float):
                    rr[kk] = r6(vv)
            rr["__jpl evaluations"] = eids
            rr["name"] = k + ("" if len(sigs) == 1 else f" [{eids[0]}]")
            fam_reactions.append(dict(id=rid, key=k, reaction=rr))
            for eid in eids:
                mechs[eid].append(rid)
            for c in base.get("reactants", []) + base.get("products", []):
                fam_species[c["species name"]] = True
    species = [dict(name=n, **({"is third body": True} if n == "M" else {})) for n in fam_species]
    if not any(sp["name"] == "M" for sp in species):
        species.append({"name": "M", "is third body": True})
    by_id = {e["id"]: e for e in EVALS}
    family = dict(
        name=FAMILY_NAME, species=species, phases=["gas"], reactions=fam_reactions,
        reactionGroups=[dict(name=g, description=f"The {g} reactions of the JPL evaluations.", reactionIds=groups[g])
                        for g in GROUPS if g in groups],
        mechanisms=[dict(name=f"JPL Evaluation {e[3:]}", reactionIds=ids, **{
            "__jpl publication": f"JPL Publication {by_id[e]['pub']}",
            "__jpl year": by_id[e]["year"],
            "__jpl source": by_id[e]["url"],
        }) for e, ids in mechs.items()])
    with open(os.path.join(out_dir, "family.json"), "w") as fh:
        json.dump(family, fh, indent=1, ensure_ascii=False)
    with open(os.path.join(out_dir, "summary.json"), "w") as fh:
        json.dump(summary, fh, indent=1, ensure_ascii=False)
    print(json.dumps(summary, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
