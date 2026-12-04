#!/usr/bin/env python3
"""
Clean a raw monthly tracker export into a tidy workbook.

    python3 pipeline/clean_logfile.py raw/Logfile_Nov26.xlsx
    python3 pipeline/clean_logfile.py raw/Logfile_Nov26.xlsx -o clean/Nov26.xlsx --sheet Sheet1

This is the Excel-to-Excel step: it folds casing variants, consolidates free-text lead
sources, buckets occupations, coerces dates and numerics, and fixes known header typos.
It writes a "Cleaning Log" sheet into the output so every transformation is auditable.

It is OPTIONAL. The dashboard's own loader (public/js/core/transform.js) already canonicalises
everything it charts, so a raw export can go straight into `npm run build-data`. Use this when
you want a clean workbook for people to open in Excel, or when you need the audit trail.

The one thing worth running it for: `--check` validates Reported Month before anything else
downstream trips over it.

Requires: pandas, openpyxl  (pip install -r pipeline/requirements.txt)
"""
import argparse
import re
import warnings
import sys
from collections import defaultdict
from pathlib import Path

try:
    import pandas as pd
except ImportError:
    sys.exit("pandas is required: pip install -r pipeline/requirements.txt")

PLACEHOLDERS = {"-", "", "nan", "NaN", "na", "Na", "NA", "00:00:00", "1900-01-01 00:00:00"}

DATE_COLS = ["Reported Date", "Login Date_RH", "Login Date_Insurer", "Issued Date",
             "Risk Commencement Date", "Risk End Date", "LA DOB", "Proposer DOB", "Reported Month"]

NUM_COLS = ["Application no", "PPT", "TERM", "SUM ASSURED", "Product Weightage", "Weightage %",
            "Business Weightage%", "Nach Weightage%", "Campaign Weightage%", "Assisted/Non Assisted %",
            "Portibility %", "ST/GST%", "Modal Weightage %", "WRP", "MODAL PREMIUM", "WAPI",
            "WAPI Excld ST", "Adjusted WAPI", "WAPI excl ST in lakhs", "AWAPI In Lakhs",
            "Annual Income", "LA Age", "Proposer Age", "Refrence/New  Cases Weightage",
            "Product Source Wtg"]

HEADER_FIXES = {"Portibility cases": "Portability cases",
                "Portibility %": "Portability %",
                "Refrence/New  Cases Weightage": "Reference/New Cases Weightage"}

LEAD_RULES = [
    (r"new (to )?robinhood|new customer", "New to Robinhood Client"),
    (r"existing customer ?-? ?upsell|upsell ?-? ?existing", "Existing Customer - Upsell"),
    (r"upsell reference", "Upsell Reference"),
    (r"hot.*rechurn|rechurn|hot rechun", "Lead - Hot & Rechurn"),
    (r"^portability", "Portability"),
    (r"personal ref", "Personal Reference"),
    (r"reference ?-? ?existing customer|reference existing customer", "Reference - Existing Customer"),
    (r"client reference", "Client Reference"),
    (r"existing rh? ?rh? client|rh existing", "Existing RH Client"),
    (r"lead ?-? ?existing client|lead existing client", "Lead - Existing Client"),
    (r"lead ?-? ?rh anniversary", "Lead - RH Anniversary"),
    (r"first (policy|time).*lapsed", "First Policy from Lapsed Client"),
    (r"lost cust.*ref|lost customer ref", "Lost Customer Reference"),
    (r"oneinsure ?2\.?o?0?|oneinsure2", "OneInsure 2.0"),
    (r"oneinsure insta", "OneInsure Insta"),
    (r"^dm ?-? ?civil", "DM - Civil"),
    (r"active defen[cs]e dm.*lecture", "Active Defense DM - Lecture"),
    (r"active defen[cs]e dm.*other", "Active Defense DM - Others"),
    (r"active defen[cs]e dm", "Active Defence DM"),
    (r"retired defense dm", "Retired Defense DM"),
    (r"^dir ?ma$", "DIR MA"), (r"^ma$", "MA"), (r"^dm lead$", "DM Lead"),
    (r"dm client reference", "DM Client Reference"),
    (r"^bm reference$", "BM Reference"), (r"fpm reference", "FPM Reference"),
    (r"^be calling$", "BE Calling"),
    (r"reference from hdfc", "Reference from HDFC Customer"),
    (r"reference from not.*closed", "Reference from Not-Closed Lead"),
    (r"emp(loyee)? refer", "Employee Referral"),
    (r"repeat sale", "Repeat Sale to Existing Customer"),
    (r"iap|investment awareness", "IAP - Investment Awareness Program"),
    (r"defen[cs]e pos", "Defence POS"),
    (r"instagram paid ad|boss insta", "Instagram Paid Ad"),
    (r"^cust referral$", "Customer Referral"), (r"^reference$", "Reference"),
]

OCC_SALARIED = {"salaried", "army", "teacher", "manager", "assistant manager", "managerial",
                "management", "senior process manag", "sales", "i t", "information technolo", "doctor"}
OCC_BUSINESS = {"business", "proprietor", "owner", "self employee", "self employed"}


def norm_ws(x):
    return re.sub(r"\s+", " ", x).strip() if isinstance(x, str) else x


def collapse_case(df, col, log):
    """Fold values that differ only by case/whitespace into the most frequent spelling."""
    if col not in df.columns:
        return
    groups = defaultdict(list)
    for v in df[col].dropna().astype(str):
        groups[v.strip().lower()].append(v)
    mapping, merged = {}, 0
    for variants in groups.values():
        rep = pd.Series(variants).value_counts().index[0]
        for v in set(variants):
            if v != rep:
                mapping[v] = rep
                merged += 1
    if merged:
        df[col] = df[col].map(lambda x: mapping.get(x, x) if isinstance(x, str) else x)
        log.append((col, "case-merge", f"{merged} variant(s) folded"))


def canon_lead(x):
    if not isinstance(x, str):
        return x
    v = x.strip()
    if v.lower() in PLACEHOLDERS or v.strip(".").isdigit():
        return "Unknown"
    low = v.lower()
    for pat, rep in LEAD_RULES:
        if re.search(pat, low):
            return rep
    return v


def canon_mode(x):
    if not isinstance(x, str):
        return "Unknown"
    l = x.strip().lower()
    if l == "monthly": return "Monthly"
    if l == "quarterly": return "Quarterly"
    if l in ("half yearly", "half-yearly", "halfyearly"): return "Half Yearly"
    if l in ("annually", "annual", "yearly"): return "Annually"
    if l in ("lumpsum", "single", "one time", "onetime"): return "Lumpsum / Single"
    return "Other / Invalid"          # tenures, dates and stray numbers all land here


def canon_occ(x):
    if not isinstance(x, str):
        return "Unknown"
    l = x.strip().lower()
    if l in PLACEHOLDERS: return "Unknown"
    if l in OCC_SALARIED: return "Salaried"
    if l in OCC_BUSINESS: return "Business"
    if l == "professional": return "Professional"
    if l == "retired": return "Retired"
    if l == "housewife": return "Housewife"
    if l in ("student", "juvenile"): return "Student"
    if l == "agriculturist": return "Agriculturist"
    return "Other"


def check_reported_month(df):
    """Reported Month must carry a year. Bare month names ('February') break the dashboard."""
    if "Reported Month" not in df.columns:
        return ["Reported Month column is missing."]
    col = df["Reported Month"]
    if pd.api.types.is_datetime64_any_dtype(col):
        return []
    sample = col.dropna().astype(str).head(200)
    names = {"january","february","march","april","may","june","july",
             "august","september","october","november","december"}
    if sample.str.strip().str.lower().isin(names).mean() > 0.5:
        return ["Reported Month holds bare month names with no year (e.g. 'February'). "
                "Rebuild it from Reported Date, or the dashboard cannot place rows on a timeline. "
                "This script does that for you unless you pass --no-fix-month."]
    if pd.to_datetime(col, errors="coerce").isna().mean() > 0.5:
        return ["Reported Month could not be parsed as dates for most rows."]
    return []


def clean(df, fix_month=True):
    log = []

    for c in [c for c in df.columns if df[c].dtype == "object"]:
        df[c] = df[c].map(norm_ws)

    if "PRODUCT-TYPE" in df.columns:
        before = df["PRODUCT-TYPE"].nunique()
        pt_map = {"LIFE": "Life", "TERM": "Term", "HEALTH": "Health",
                  "MF": "MF", "MOTOR": "Motor", "OTHERS": "Others"}
        df["PRODUCT-TYPE"] = (df["PRODUCT-TYPE"].astype(str).str.strip().str.upper()
                              .map(lambda x: pt_map.get(x, x.title())))
        log.append(("PRODUCT-TYPE", "canonical", f"{before} -> {df['PRODUCT-TYPE'].nunique()}"))

    collapse_case(df, "Nature of Plan", log)
    collapse_case(df, "Vertical", log)
    if "Vertical" in df.columns:
        df["Vertical"] = df["Vertical"].replace({"Residance Branch vertical": "Residence Branch Vertical"})
        log.append(("Vertical", "typo-merge", "Residance -> Residence"))
    collapse_case(df, "Insurer Name", log)

    if "Lead Source" in df.columns:
        before = df["Lead Source"].nunique()
        df["Lead Source"] = df["Lead Source"].map(canon_lead)
        log.append(("Lead Source", "consolidate", f"{before} -> {df['Lead Source'].nunique()}"))

    if "Mode" in df.columns:
        before = df["Mode"].nunique()
        df["Mode"] = df["Mode"].map(canon_mode)
        log.append(("Mode", "canonical", f"{before} -> {df['Mode'].nunique()} (tenure/date junk -> Other/Invalid)"))

    if "Online/Offline" in df.columns:
        m = {"online": "Online", "cheque": "Cheque", "fund transfer": "Fund Transfer",
             "cash": "Cash", "dd": "DD", "credit card": "Credit Card"}
        df["Online/Offline"] = df["Online/Offline"].map(
            lambda x: m.get(x.strip().lower(), "Unknown") if isinstance(x, str) else "Unknown")
        log.append(("Online/Offline", "canonical", "00:00:00/- -> Unknown"))

    if "Nach Status" in df.columns:
        df["Nach Status"] = df["Nach Status"].map(
            lambda x: "-" if (not isinstance(x, str) or x.strip() in PLACEHOLDERS or x.strip() == "1") else x.strip())
        log.append(("Nach Status", "clean", 'spillover "1" -> -'))

    if "Occupation" in df.columns:
        df["Occupation"] = df["Occupation"].map(canon_occ)
        log.append(("Occupation", "bucket", "free-text titles -> standard buckets"))

    if "Qualification band" in df.columns:
        ok = {"qualified": "Qualified", "semi-qualified": "Semi-Qualified", "non-qualified": "Non-Qualified"}
        df["Qualification band"] = df["Qualification band"].map(
            lambda x: ok.get(x.strip().lower(), "-") if isinstance(x, str) else "-")
        log.append(("Qualification band", "clean", "occupation/date spillover -> -"))

    if "U/W Rating" in df.columns:
        df["U/W Rating"] = df["U/W Rating"].map(
            lambda x: x.strip() if (isinstance(x, str) and x.strip() in list("ABCD")) else "-")
        log.append(("U/W Rating", "clean", "00:00:00/nan -> -"))

    if "No. of monthly instal" in df.columns:
        def canon_inst(x):
            if isinstance(x, (int, float)) and not pd.isna(x):
                return str(int(x))
            if isinstance(x, str):
                l = x.strip().lower()
                if l in ("non - life", "non-life"): return "Non-Life"
                if l in ("non - monthly", "non-monthly", "non monthly"): return "Non-Monthly"
                if l in PLACEHOLDERS: return "-"
                return x.strip()
            return "-"
        df["No. of monthly instal"] = df["No. of monthly instal"].map(canon_inst)
        log.append(("No. of monthly instal", "normalize", "int/str dupes + label fixes"))

    # Reported Month is repaired BEFORE the date coercion below, not after. Left to
    # pd.to_datetime, a bare "February" parses happily into a year-1 date rather than
    # failing — so a null-check after coercion never fires and the damage goes unnoticed.
    if fix_month and {"Reported Month", "Reported Date"} <= set(df.columns):
        rm = df["Reported Month"]
        if not pd.api.types.is_datetime64_any_dtype(rm):
            names = {"january","february","march","april","may","june","july",
                     "august","september","october","november","december"}
            as_text = rm.dropna().astype(str).str.strip().str.lower()
            bare_names = as_text.isin(names).mean() if len(as_text) else 0
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", UserWarning)
                parsed = pd.to_datetime(rm, errors="coerce")
            unusable = bare_names > 0.5 or parsed.isna().mean() > 0.5
            if unusable:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore", UserWarning)
                    rd = pd.to_datetime(df["Reported Date"], errors="coerce")
                if rd.notna().mean() > 0.5:
                    df["Reported Month"] = rd.dt.to_period("M").dt.to_timestamp()
                    log.append(("Reported Month", "rebuild",
                                "derived from Reported Date — the original carried no year"))
                else:
                    log.append(("Reported Month", "UNFIXED",
                                "unusable, and Reported Date is not parseable either"))

    present_dates = [c for c in DATE_COLS if c in df.columns]
    with warnings.catch_warnings():
        # Mixed date formats are expected in a hand-maintained tracker; per-element
        # fallback parsing is exactly what we want here, so the warning is noise.
        warnings.simplefilter("ignore", UserWarning)
        for c in present_dates:
            df[c] = pd.to_datetime(df[c], errors="coerce")
    if present_dates:
        log.append(("date columns", "to datetime", ", ".join(present_dates)))

    present_nums = [c for c in NUM_COLS if c in df.columns]
    for c in present_nums:
        df[c] = pd.to_numeric(df[c], errors="coerce")
    if present_nums:
        log.append(("numeric columns", "to numeric", '"-"/blank -> NaN'))

    fixes = {k: v for k, v in HEADER_FIXES.items() if k in df.columns}
    if fixes:
        df = df.rename(columns=fixes)
        log.append(("headers", "rename typos", str(fixes)))

    log_df = pd.DataFrame(log, columns=["Column", "Action", "Detail"])
    log_df.insert(0, "#", range(1, len(log_df) + 1))
    return df, log_df


def main():
    ap = argparse.ArgumentParser(description="Clean a raw OneInsure tracker export.")
    ap.add_argument("input")
    ap.add_argument("-o", "--output", help="default: <input>_CLEANED.xlsx")
    ap.add_argument("--sheet", default=None, help="sheet to read (default: DATA, else the first)")
    ap.add_argument("--check", action="store_true", help="validate only; write nothing")
    ap.add_argument("--no-fix-month", action="store_true",
                    help="do not rebuild Reported Month from Reported Date")
    args = ap.parse_args()

    src = Path(args.input)
    if not src.exists():
        sys.exit(f"File not found: {src}")

    xl = pd.ExcelFile(src)
    sheet = args.sheet or ("DATA" if "DATA" in xl.sheet_names else xl.sheet_names[0])
    df = pd.read_excel(src, sheet_name=sheet)
    print(f"Read      {len(df):,} rows x {len(df.columns)} columns from \"{sheet}\"")

    problems = check_reported_month(df)
    if args.check:
        if problems:
            print("\nProblems found:")
            for p in problems:
                print("  !", p)
            sys.exit(1)
        print("Reported Month looks usable. No other checks run.")
        return
    for p in problems:
        print("  !", p)

    totals_before = {c: pd.to_numeric(df[c], errors="coerce").sum()
                     for c in ("WAPI", "WAPI Excld ST", "Adjusted WAPI") if c in df.columns}

    out_df, log_df = clean(df.copy(), fix_month=not args.no_fix_month)

    # Cleaning must not move money. If it did, that is a bug, not a result.
    for c, before in totals_before.items():
        after = pd.to_numeric(out_df[c], errors="coerce").sum()
        if abs(before - after) > 1:
            sys.exit(f"ABORT: {c} changed during cleaning ({before:,.2f} -> {after:,.2f}).")
    if totals_before:
        print(f"Verified  {', '.join(totals_before)} unchanged; {len(out_df):,} rows preserved")

    dest = Path(args.output) if args.output else src.with_name(src.stem + "_CLEANED.xlsx")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with pd.ExcelWriter(dest, engine="openpyxl") as w:
        out_df.to_excel(w, sheet_name="DATA", index=False)
        log_df.to_excel(w, sheet_name="Cleaning Log", index=False)

    try:
        from openpyxl import load_workbook
        from openpyxl.styles import Alignment, Font
        from openpyxl.utils import get_column_letter
        wb = load_workbook(dest)
        ws = wb["DATA"]
        for cell in ws[1]:
            cell.font = Font(name="Arial", bold=True, size=10)
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        ws.freeze_panes, ws.auto_filter.ref, ws.row_dimensions[1].height = "A2", ws.dimensions, 28
        for i in range(1, ws.max_column + 1):
            ws.column_dimensions[get_column_letter(i)].width = 16
        wl = wb["Cleaning Log"]
        for cell in wl[1]:
            cell.font = Font(name="Arial", bold=True, size=11)
        for col, width in {"A": 4, "B": 24, "C": 14, "D": 95}.items():
            wl.column_dimensions[col].width = width
        wl.freeze_panes = "A2"
        wb.save(dest)
    except Exception as e:                      # formatting is cosmetic; the data is already written
        print(f"  (skipped formatting: {e})")

    print(f"Wrote     {dest}")
    print(f"\n{log_df.to_string(index=False)}")


if __name__ == "__main__":
    main()
