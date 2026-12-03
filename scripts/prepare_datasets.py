#!/usr/bin/env python3
"""
Deterministic preprocessing pipeline for Urban Sentinel datasets.
Converts raw NCRB CSV/TXT tables and crime news Parquet files into
validated, provenance-preserving CSVs in urban_sentinel_cleaned_data/.
"""

import argparse
import csv
import hashlib
import os
import re
from collections import Counter
from typing import Dict, List, Optional, Tuple

import pandas as pd


STATE_CODES: Dict[str, str] = {
    "andhra pradesh": "AP",
    "arunachal pradesh": "AR",
    "assam": "AS",
    "bihar": "BR",
    "chhattisgarh": "CG",
    "goa": "GA",
    "gujarat": "GJ",
    "haryana": "HR",
    "himachal pradesh": "HP",
    "jharkhand": "JH",
    "karnataka": "KA",
    "kerala": "KL",
    "madhya pradesh": "MP",
    "maharashtra": "MH",
    "manipur": "MN",
    "meghalaya": "ML",
    "mizoram": "MZ",
    "nagaland": "NL",
    "odisha": "OD",
    "punjab": "PB",
    "rajasthan": "RJ",
    "sikkim": "SK",
    "tamil nadu": "TN",
    "telangana": "TS",
    "tripura": "TR",
    "uttar pradesh": "UP",
    "uttarakhand": "UK",
    "west bengal": "WB",
    "a&n islands": "AN",
    "chandigarh": "CH",
    "d&n haveli and daman & diu": "DN",
    "delhi": "DL",
    "jammu & kashmir": "JK",
    "ladakh": "LA",
    "lakshadweep": "LD",
    "puducherry": "PY",
}

CATEGORY_MAP: Dict[str, str] = {
    "theft_burglary": "Theft",
    "robbery_dacoity": "Robbery",
    "cyber": "Cybercrime",
    "fraud_economic": "Fraud",
    "hurt_assault": "Assault",
    "road_accident": "Traffic-related Incidents",
    "property_damage": "Property Crimes",
    "sexual_offence": "Women Safety",
    "dowry": "Women Safety",
    "domestic_violence": "Women Safety",
    "murder": "Murder",
    "narcotics": "Narcotics",
    "kidnapping": "Kidnapping",
    "corruption": "Corruption",
    "trafficking": "Trafficking",
    "arms_explosives": "Arms & Explosives",
    "riot_unrest": "Public Disorder",
    "suicide": "Suicide & Abetment",
    "environment_wildlife": "Environment & Wildlife",
    "crime_against_sc_st": "SC/ST Protection",
    "child_specific_offence": "Child Protection",
    "gambling_other_sll": "Special & Local Laws",
}

# Exact district / locality -> canonical Telangana District mapping
TELANGANA_DISTRICT_ALIASES: Dict[str, str] = {
    "hyderabad": "Hyderabad",
    "hyderabad police": "Hyderabad",
    "hyderabad, police": "Hyderabad",
    "hyderabad commissioner": "Hyderabad",
    "secunderabad": "Hyderabad",
    "bolarum": "Hyderabad",
    "saidabad police": "Hyderabad",
    "saidabad": "Hyderabad",
    "tank": "Hyderabad",  # Tank Bund, Hyderabad
    "tank bund": "Hyderabad",
    "yousufguda": "Hyderabad",
    "jubilee hills": "Hyderabad",
    "banjara hills": "Hyderabad",
    "begumpet": "Hyderabad",
    "charminar": "Hyderabad",
    "mehdipatnam": "Hyderabad",
    "ranga reddy": "Rangareddy",
    "rangareddy": "Rangareddy",
    "shamshabad": "Rangareddy",
    "balapur": "Rangareddy",
    "meerpet": "Rangareddy",
    "chandanagar police": "Rangareddy",
    "chandanagar": "Rangareddy",
    "shabad": "Rangareddy",
    "chevella": "Rangareddy",
    "rajendranagar": "Rangareddy",
    "lb nagar": "Rangareddy",
    "medchal": "Medchal-Malkajgiri",
    "malkajgiri": "Medchal-Malkajgiri",
    "malkajgiri police": "Medchal-Malkajgiri",
    "medchal-malkajgiri": "Medchal-Malkajgiri",
    "uppal": "Medchal-Malkajgiri",
    "kukatpally": "Medchal-Malkajgiri",
    "miyapur": "Medchal-Malkajgiri",
    "warangal": "Warangal",
    "hanamkonda": "Hanamkonda",
    "karimnagar": "Karimnagar",
    "nizamabad": "Nizamabad",
    "bheemgal": "Nizamabad",
    "khammam": "Khammam",
    "nalgonda": "Nalgonda",
    "siddipet": "Siddipet",
    "gajwel": "Siddipet",
    "mahabubnagar": "Mahabubnagar",
    "adilabad": "Adilabad",
    "adilabad police": "Adilabad",
    "sangareddy": "Sangareddy",
    "patancheru": "Sangareddy",
    "mahabubabad": "Mahabubabad",
    "kamareddy": "Kamareddy",
    "nirmal": "Nirmal",
    "suryapet": "Suryapet",
    "kodad": "Suryapet",
    "mancherial": "Mancherial",
    "jagtial": "Jagtial",
    "mulugu": "Mulugu",
    "medak": "Medak",
    "peddapalli": "Peddapalli",
    "vikarabad": "Vikarabad",
    "bhadradri kothagudem": "Bhadradri Kothagudem",
    "bhadrachalam": "Bhadradri Kothagudem",
    "kothagudem": "Bhadradri Kothagudem",
    "rajanna sircilla": "Rajanna Sircilla",
    "sircilla": "Rajanna Sircilla",
    "yellareddypet": "Rajanna Sircilla",
    "jayashankar bhupalpally": "Jayashankar Bhupalpally",
    "jogulamba gadwal": "Jogulamba Gadwal",
    "komaram bheem asifabad": "Komaram Bheem Asifabad",
    "nagarkurnool": "Nagarkurnool",
    "narayanpet": "Narayanpet",
    "wanaparthy": "Wanaparthy",
    "yadadri bhuvanagiri": "Yadadri Bhuvanagiri",
    "jangaon": "Jangaon",
}

HYDERABAD_METRO_DISTRICTS = {"Hyderabad", "Rangareddy", "Medchal-Malkajgiri", "Sangareddy"}

FALSE_POSITIVE_TS_PLACES = {
    ("CG", "drug"),
    ("WB", "chandanagar police"),
    ("DL", "saidabad police"),
    ("RJ", "tank"),
    ("MH", "balapur"),
    ("SK", "southern"),
}

OUTSIDE_TS_INDICATORS = re.compile(
    r"\b(andhra|visakhapatnam|vijayawada|tirupati|guntur|nellore|kurnool|amaravati|kadapa|anantapur|"
    r"bengaluru|karnataka|bidar|chennai|mumbai|maharashtra|hingoli|delhi|kerala|odisha|kolkata|"
    r"gujarat|rajasthan|madhya pradesh|assam|goa|united states|u\.s\.|boston|green card)\b",
    re.I,
)

TS_URL_PATTERN = re.compile(r"(/cities/hyderabad/|/city/hyderabad/|/telangana/)", re.I)
TS_FEED_PATTERN = re.compile(r"(/hyderabad|/telangana)", re.I)


def clean_str(val) -> str:
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return ""
    return str(val).strip()


def sha256_24(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()[:24]


def parse_table_011_csv(path: str) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        next(reader)  # header
        for cols in reader:
            if not cols or not cols[0].strip().isdigit():
                continue
            state_name = cols[1].strip()
            state_code = STATE_CODES.get(state_name.lower(), "")
            y2020, y2021, y2022 = cols[2].strip(), cols[3].strip(), cols[4].strip()
            pop_lakhs, rate_2022, cs_rate_2022 = cols[5].strip(), cols[6].strip(), cols[7].strip()
            for year, count in [("2020", y2020), ("2021", y2021), ("2022", y2022)]:
                rows.append({
                    "district": state_name,
                    "category": "Violent Crimes",
                    "year": year,
                    "reported_count": count,
                    "charge_sheeted": "",
                    "conviction_rate": "",
                    "chargesheeting_rate": cs_rate_2022 if year == "2022" and cs_rate_2022 != "-" else "",
                    "crime_rate_per_lakh": rate_2022 if year == "2022" and rate_2022 != "-" else "",
                    "population_lakhs": pop_lakhs if year == "2022" and pop_lakhs != "-" else "",
                    "geography_level": "STATE",
                    "state_code": state_code,
                    "original_dataset": "table_011.csv",
                    "source_url": "",
                    "notes": "NCRB State/UT Violent Crimes (2020-2022); 2022 rate & chargesheeting rate preserved.",
                })
    return rows


def parse_table_014_csv(path: str) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    with open(path, "r", encoding="utf-8-sig") as f:
        lines = [line.strip() for line in f if line.strip()]
    for line in lines:
        if "," not in line:
            continue
        sl, rest = line.split(",", 1)
        if not sl.strip().isdigit():
            continue
        # Handle wrapped row: "D&N Haveli and 13 14 16 12.0 1.3 88.9 Daman & Diu"
        m = re.match(
            r"^(.+?)\s+(\d+)\s+(\d+)\s+(\d+)\s+([0-9.]+|-)\s+([0-9.]+|-)\s+([0-9.]+|-)(?:\s+(.*))?$",
            rest.strip(),
        )
        if not m:
            raise ValueError(f"Could not parse table_014.csv row: {line}")
        name_part, y2020, y2021, y2022, pop_lakhs, rate_2022, cs_rate_2022, trailing = m.groups()
        state_name = f"{name_part.strip()} {trailing.strip()}".strip() if trailing else name_part.strip()
        state_code = STATE_CODES.get(state_name.lower(), "")
        for year, count in [("2020", y2020), ("2021", y2021), ("2022", y2022)]:
            rows.append({
                "district": state_name,
                "category": "Murder",
                "year": year,
                "reported_count": count,
                "charge_sheeted": "",
                "conviction_rate": "",
                "chargesheeting_rate": cs_rate_2022 if year == "2022" and cs_rate_2022 != "-" else "",
                "crime_rate_per_lakh": rate_2022 if year == "2022" and rate_2022 != "-" else "",
                "population_lakhs": pop_lakhs if year == "2022" and pop_lakhs != "-" else "",
                "geography_level": "STATE",
                "state_code": state_code,
                "original_dataset": "table_014.csv",
                "source_url": "",
                "notes": "NCRB State/UT Murder Cases (2020-2022); 2022 rate & chargesheeting rate preserved.",
            })
    return rows


def parse_table_011_txt(path: str) -> List[Dict[str, str]]:
    rows: List[Dict[str, str]] = []
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.reader(f)
        next(reader)  # header
        for cols in reader:
            if not cols or not cols[0].strip().isdigit():
                continue
            city_raw = cols[1].strip()
            # e.g. "Hyderabad (Telangana)" -> city="Hyderabad", state="Telangana"
            m = re.match(r"^(.+?)\s*\(([^)]+)\)$", city_raw)
            if m:
                city_name = m.group(1).strip()
                state_name = m.group(2).strip()
                state_code = STATE_CODES.get(state_name.lower(), "")
            else:
                city_name = city_raw
                state_code = "DL" if city_raw.lower().startswith("delhi") else ""

            y2022, y2023 = cols[2].strip(), cols[3].strip()
            ipc_2024, bns_2024, total_2024 = cols[4].strip(), cols[5].strip(), cols[6].strip()
            pop_lakhs, rate_2024, cs_rate_2024 = cols[7].strip(), cols[8].strip(), cols[9].strip()

            year_entries = [
                ("2022", y2022, "NCRB Metropolitan Cities Cognizable Crimes (2022)."),
                ("2023", y2023, "NCRB Metropolitan Cities Cognizable Crimes (2023)."),
                (
                    "2024",
                    total_2024,
                    f"NCRB Metropolitan Cities Cognizable Crimes (2024): IPC={ipc_2024}, BNS={bns_2024}, Total={total_2024}.",
                ),
            ]
            for year, count, note in year_entries:
                rows.append({
                    "district": city_name,
                    "category": "Cognizable Crimes (IPC + BNS)",
                    "year": year,
                    "reported_count": count,
                    "charge_sheeted": "",
                    "conviction_rate": "",
                    "chargesheeting_rate": cs_rate_2024 if year == "2024" and cs_rate_2024 != "-" else "",
                    "crime_rate_per_lakh": rate_2024 if year == "2024" and rate_2024 != "-" else "",
                    "population_lakhs": pop_lakhs if year == "2024" and pop_lakhs != "-" else "",
                    "geography_level": "CITY",
                    "state_code": state_code,
                    "original_dataset": "table_011.txt",
                    "source_url": "",
                    "notes": note,
                })
    return rows


def resolve_ts_district(district_raw: str, place_raw: str, title: str, url: str) -> Tuple[str, str]:
    """Return (canonical_district_name, geo_scope) without guessing from ambiguous text."""
    for candidate in (district_raw, place_raw):
        key = candidate.strip().lower()
        if key in TELANGANA_DISTRICT_ALIASES:
            dist = TELANGANA_DISTRICT_ALIASES[key]
            scope = (
                "HYDERABAD_DISTRICT"
                if dist == "Hyderabad"
                else "HYDERABAD_METRO"
                if dist in HYDERABAD_METRO_DISTRICTS
                else "TELANGANA_DISTRICT"
            )
            return dist, scope
    if district_raw.strip().lower() == "cyberabad" or place_raw.strip().lower() == "cyberabad":
        return "", "HYDERABAD_METRO"
    return "", "TELANGANA_UNRESOLVED"


def classify_news_row(row: pd.Series) -> Tuple[str, str]:
    """Return (corrected_state_code, corrected_state_basis)."""
    state_code = clean_str(row.get("state_code")).upper()
    state_basis = clean_str(row.get("state_basis"))
    district = clean_str(row.get("district"))
    place = clean_str(row.get("place"))
    title = clean_str(row.get("title"))
    url = clean_str(row.get("url"))
    feed = clean_str(row.get("source_feed"))

    is_ts_channel = bool(TS_URL_PATTERN.search(url) or TS_FEED_PATTERN.search(feed))

    # Fix false-positive upstream gazetteer matches on Telangana articles
    if (state_code, place.lower()) in FALSE_POSITIVE_TS_PLACES and is_ts_channel:
        return "TS", "corrected_gazetteer_ts"

    # Reclassify missing state_code on Telangana/Hyderabad channels when not out-of-state
    if not state_code and is_ts_channel:
        if OUTSIDE_TS_INDICATORS.search(title) and not re.search(
            r"\b(telangana|hyderabad|cyberabad|secunderabad|shamshabad|tgcsb|yousufguda|begumpet|chevella)\b",
            title,
            re.I,
        ):
            return "", state_basis
        return "TS", "feed_url_ts"

    # Keep feed-only US / AP items out of Hyderabad/TS district assignment
    if state_code == "TS" and state_basis == "feed" and not district and not place:
        if re.search(r"\bfound dead at his flat in US\b|\bfound murdered in US\b", title, re.I):
            return "US", "corrected_cross_jurisdiction"
        if re.search(r"\bin Andhra school\b", title, re.I):
            return "AP", "corrected_cross_jurisdiction"

    return state_code, state_basis


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", default=r"C:\Users\Admin\Downloads")
    parser.add_argument("--out-dir", default=r"C:\Users\Admin\urban-sentinel\urban_sentinel_cleaned_data")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)

    # 1. NCRB official statistics
    ncrb_rows: List[Dict[str, str]] = []
    ncrb_rows.extend(parse_table_011_csv(os.path.join(args.raw_dir, "table_011.csv")))
    ncrb_rows.extend(parse_table_014_csv(os.path.join(args.raw_dir, "table_014.csv")))
    table_011_txt = os.path.join(args.raw_dir, "table_011.txt")
    if os.path.exists(table_011_txt):
        ncrb_rows.extend(parse_table_011_txt(table_011_txt))

    ncrb_headers = [
        "district", "category", "year", "reported_count", "charge_sheeted", "conviction_rate",
        "chargesheeting_rate", "crime_rate_per_lakh", "population_lakhs", "geography_level",
        "state_code", "original_dataset", "source_url", "notes",
    ]
    ncrb_out = os.path.join(args.out_dir, "ncrb_official_statistics.csv")
    with open(ncrb_out, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=ncrb_headers)
        writer.writeheader()
        writer.writerows(ncrb_rows)

    # 2. News records
    news_df = pd.read_parquet(os.path.join(args.raw_dir, "news.parquet"))
    events_df = pd.read_parquet(os.path.join(args.raw_dir, "news_events.parquet"))

    news_headers = [
        "id", "external_id", "title", "summary", "url", "source_name", "published_at",
        "district_id", "district_name", "locality", "category_id", "category_name",
        "relevance_score", "trust_level", "is_corroborated", "linked_incident_id",
        "content_hash", "is_demo", "data_source_type", "is_official", "incident_date",
        "publisher", "source_feed", "archive_url", "state_code", "state_basis",
        "district_source", "place", "victim_group", "cluster_id", "labeller",
        "geo_scope", "raw_category",
    ]

    cluster_states: Dict[str, Counter] = {}
    cluster_districts: Dict[str, Counter] = {}
    cluster_places: Dict[str, Counter] = {}

    news_out_rows: List[Dict[str, str]] = []
    for idx, row in news_df.iterrows():
        url = clean_str(row["url"])
        content_hash = sha256_24(url)
        state_code, state_basis = classify_news_row(row)
        district_raw = clean_str(row["district"])
        place_raw = clean_str(row["place"])
        title = clean_str(row["title"])
        summary = clean_str(row["summary"])
        raw_category = clean_str(row["category"])
        category_name = CATEGORY_MAP.get(raw_category, raw_category)

        if state_code == "TS":
            district_name, geo_scope = resolve_ts_district(district_raw, place_raw, title, url)
        else:
            district_name = district_raw
            geo_scope = "OUT_OF_STATE" if state_code else "UNRESOLVED"

        locality = place_raw or district_raw or ""
        cluster_id = clean_str(row["cluster_id"])
        if cluster_id:
            if state_code:
                cluster_states.setdefault(cluster_id, Counter())[state_code] += 1
            if district_name:
                cluster_districts.setdefault(cluster_id, Counter())[district_name] += 1
            if locality:
                cluster_places.setdefault(cluster_id, Counter())[locality] += 1

        news_out_rows.append({
            "id": f"news-{content_hash}",
            "external_id": content_hash,
            "title": title,
            "summary": summary,
            "url": url,
            "source_name": clean_str(row["publisher"]) or clean_str(row["domain"]),
            "published_at": clean_str(row["published"]),
            "district_id": "",
            "district_name": district_name,
            "locality": locality,
            "category_id": "",
            "category_name": category_name,
            "relevance_score": "0.5",
            "trust_level": "UNVERIFIED_REPORT",
            "is_corroborated": "false",
            "linked_incident_id": "",
            "content_hash": content_hash,
            "is_demo": "false",
            "data_source_type": "UNVERIFIED_REPORT",
            "is_official": "false",
            "incident_date": "",
            "publisher": clean_str(row["publisher"]),
            "source_feed": clean_str(row["source_feed"]),
            "archive_url": clean_str(row["archive_url"]),
            "state_code": state_code,
            "state_basis": state_basis,
            "district_source": district_raw,
            "place": place_raw,
            "victim_group": clean_str(row["victim_group"]),
            "cluster_id": cluster_id,
            "labeller": clean_str(row["labeller"]),
            "geo_scope": geo_scope,
            "raw_category": raw_category,
        })

    news_out = os.path.join(args.out_dir, "crime_news_records.csv")
    with open(news_out, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=news_headers)
        writer.writeheader()
        writer.writerows(news_out_rows)

    # 3. Distinct event clusters synced with cleaned article geography/categories
    event_headers = [
        "cluster_id", "first_published", "last_published", "publication_start_date",
        "publication_end_date", "incident_date", "category", "category_id",
        "category_name", "state_code", "district_source", "district_id",
        "district_name", "locality", "victim_group", "n_articles", "n_publishers",
        "publishers", "example_url", "relevance_score", "trust_level",
        "is_corroborated", "is_demo", "data_source_type", "is_official", "notes",
    ]
    event_out_rows: List[Dict[str, str]] = []
    for _, row in events_df.iterrows():
        cid = clean_str(row["cluster_id"])
        raw_cat = clean_str(row["category"])
        raw_state = clean_str(row["state_code"]).upper()
        raw_dist = clean_str(row["district"])
        inferred_state = cluster_states.get(cid).most_common(1)[0][0] if cluster_states.get(cid) else raw_state
        # Prefer TS if any member article resolved to TS and raw state was empty or false-positive
        if cluster_states.get(cid) and "TS" in cluster_states[cid] and (not raw_state or raw_state != "TS"):
            if all(s == "TS" for s in cluster_states[cid]):
                inferred_state = "TS"

        if inferred_state == "TS":
            if cluster_districts.get(cid):
                dist_name = cluster_districts[cid].most_common(1)[0][0]
            else:
                dist_name, _ = resolve_ts_district(raw_dist, "", "", clean_str(row["example_url"]))
            locality = cluster_places[cid].most_common(1)[0][0] if cluster_places.get(cid) else raw_dist
        else:
            dist_name = raw_dist
            locality = raw_dist

        first_pub = clean_str(row["first_published"])
        last_pub = clean_str(row["last_published"])
        event_out_rows.append({
            "cluster_id": cid,
            "first_published": first_pub,
            "last_published": last_pub,
            "publication_start_date": first_pub,
            "publication_end_date": last_pub,
            "incident_date": "",
            "category": raw_cat,
            "category_id": "",
            "category_name": CATEGORY_MAP.get(raw_cat, raw_cat),
            "state_code": inferred_state,
            "district_source": raw_dist,
            "district_id": "",
            "district_name": dist_name,
            "locality": locality,
            "victim_group": clean_str(row["victim_group"]),
            "n_articles": str(int(row["n_articles"])),
            "n_publishers": str(int(row["n_publishers"])),
            "publishers": clean_str(row["publishers"]),
            "example_url": clean_str(row["example_url"]),
            "relevance_score": "0.5",
            "trust_level": "UNVERIFIED_REPORT",
            "is_corroborated": "false",
            "is_demo": "false",
            "data_source_type": "UNVERIFIED_REPORT",
            "is_official": "false",
            "notes": "Clustered news coverage only; publication dates are not verified incident dates.",
        })

    events_out = os.path.join(args.out_dir, "crime_distinct_events.csv")
    with open(events_out, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=event_headers)
        writer.writeheader()
        writer.writerows(event_out_rows)

    # 4. Source manifest
    manifest_rows = [
        {
            "original_dataset": "table_011.csv",
            "publisher": "NCRB",
            "source_url": "",
            "geographical_coverage": "Indian states and union territories (36 geography rows)",
            "year_date_coverage": "2020-2022",
            "transformations": "Removed section and aggregate totals; retained 36 state/UT rows; corrected category to Violent Crimes; preserved 2022 projected population, rate per lakh, and chargesheeting rate without conflating with conviction rate.",
        },
        {
            "original_dataset": "table_014.csv",
            "publisher": "NCRB",
            "source_url": "",
            "geographical_coverage": "Indian states and union territories (36 geography rows)",
            "year_date_coverage": "2020-2022",
            "transformations": "Parsed wrapped space-separated NCRB murder table; retained 36 state/UT rows; mapped Murder counts (2020-2022) and preserved 2022 projected population, murder rate, and chargesheeting rate.",
        },
        {
            "original_dataset": "table_011.txt",
            "publisher": "NCRB",
            "source_url": "",
            "geographical_coverage": "19 Indian metropolitan cities including Hyderabad (Telangana)",
            "year_date_coverage": "2022-2024",
            "transformations": "Parsed NCRB metropolitan cities Cognizable Crimes (2022, 2023, 2024 IPC+BNS total); separated city-level Hyderabad records from Telangana state aggregates; preserved 2024 population, crime rate, and chargesheeting rate.",
        },
        {
            "original_dataset": "news.parquet",
            "publisher": "Mixed Indian news publishers",
            "source_url": "Preserved per-record in url and archive_url",
            "geographical_coverage": "India; Telangana (TS) and Hyderabad Metro / District normalized without fabricated coordinates",
            "year_date_coverage": "2022-09-21 to 2026-11-23 publication dates",
            "transformations": "Retained all 7944 news records; fixed false-positive state codes and missing state_code on verified TS/Hyderabad feeds; normalized Telangana districts and all 22 categories; kept summary optional so titled TS articles are preserved; marked UNVERIFIED_REPORT.",
        },
        {
            "original_dataset": "news_events.parquet",
            "publisher": "Mixed Indian news publishers",
            "source_url": "Preserved in example_url; publisher list preserved",
            "geographical_coverage": "India; synced state_code and normalized Telangana district/category labels from member articles",
            "year_date_coverage": "2022-09-21 to 2026-11-23 publication-date ranges",
            "transformations": "Retained all 6041 clustered events; synced TS state classification and normalized Telangana district/category labels; preserved publication date ranges without inferring incident dates or police verification.",
        },
    ]
    manifest_headers = [
        "original_dataset", "publisher", "source_url", "geographical_coverage",
        "year_date_coverage", "transformations",
    ]
    manifest_out = os.path.join(args.out_dir, "data_source_manifest.csv")
    with open(manifest_out, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=manifest_headers)
        writer.writeheader()
        writer.writerows(manifest_rows)

    ts_news = [r for r in news_out_rows if r["state_code"] == "TS"]
    ts_titled = [r for r in ts_news if r["title"]]
    ts_hyd = [r for r in ts_titled if r["district_name"] == "Hyderabad"]
    ts_events = [r for r in event_out_rows if r["state_code"] == "TS"]
    print(f"NCRB rows: {len(ncrb_rows)} (Telangana state: {sum(1 for r in ncrb_rows if r['district']=='Telangana')}, Hyderabad city: {sum(1 for r in ncrb_rows if r['district']=='Hyderabad')})")
    print(f"News rows: {len(news_out_rows)} | TS total: {len(ts_news)} | TS titled: {len(ts_titled)} | TS Hyderabad district: {len(ts_hyd)}")
    print(f"Event clusters: {len(event_out_rows)} | TS clusters: {len(ts_events)}")


if __name__ == "__main__":
    main()
