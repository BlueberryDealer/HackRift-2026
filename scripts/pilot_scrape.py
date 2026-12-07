"""Conservative pilot fetcher for a few public SIT award pages.

Run ONLY after someone has checked SIT's website terms and robots.txt.
It fetches a short allowlist of pages one at a time, with a delay, and
stops on 403/429. It never logs in or bypasses restrictions.

Install:  pip install requests beautifulsoup4
Run:      python scripts/pilot_scrape.py --terms-reviewed
Output:   data/raw/pilot_output.json  (git-ignored: contains page text)
"""
import argparse
import hashlib
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

BASE = "https://www.singaporetech.edu.sg"
AGENT = "ScholariaResearchPilot/0.1 (student hackathon project)"
PATHS = [
    "/admissions/scholarships/bond-free-scholarships",
    "/bursaries-and-study-grants",
    "/sit-scholarship",
    "/admissions/scholarships/bond-free-scholarship/ocbc-sit-scholarship",
    "/admissions/financial-aid/bursaries-and-study-grants/synthesize-bursary",
    "/admissions/financial-aid/bursaries-and-study-grants/ti-sui-tsu-bursary",
]
# Only links into these sections count as award links.
AWARD_PATH_MARKERS = ("/bond-free-scholarship/", "/bursaries-and-study-grants/")
AMOUNT_RE = re.compile(r"(?:S\$|\$)\s*[\d,]+(?:\.\d{2})?")
MIN_DELAY_S = 3
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "data" / "raw" / "pilot_output.json"


def load_robots(session: requests.Session) -> RobotFileParser:
    r = session.get(BASE + "/robots.txt", timeout=15, allow_redirects=False)
    if r.status_code != 200 or "<html" in r.text.lower():
        raise RuntimeError(f"Cannot verify robots.txt (status {r.status_code}); stopping.")
    robots = RobotFileParser()
    robots.parse(r.text.splitlines())
    return robots


def extract_page(url: str, html: str) -> dict | None:
    soup = BeautifulSoup(html, "html.parser")
    main = soup.find("main") or soup.find("article") or soup.body
    if main is None:
        return None
    for el in main.select("nav, footer, header, script, style, aside"):
        el.decompose()

    h1 = main.find("h1")
    text = main.get_text("\n", strip=True)

    links = {}
    for a in main.find_all("a", href=True):
        u = urljoin(url, a["href"]).split("#")[0]
        q = urlparse(u)
        if q.netloc == urlparse(BASE).netloc and any(m in q.path for m in AWARD_PATH_MARKERS):
            links[u] = {"name": a.get_text(" ", strip=True), "url": u}

    return {
        "source_url": url,
        "source_retrieved_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "content_sha256": hashlib.sha256(text.encode("utf-8")).hexdigest(),
        "title": h1.get_text(" ", strip=True) if h1 else None,
        "amount_candidates": AMOUNT_RE.findall(text),
        "discovered_links": list(links.values()),
        "clean_text": text,
    }


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--terms-reviewed", action="store_true", help="confirm SIT terms/robots were checked")
    p.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = p.parse_args()
    if not args.terms_reviewed:
        p.error("Review SIT site terms and robots.txt first, then pass --terms-reviewed.")

    session = requests.Session()
    session.headers["User-Agent"] = AGENT
    robots = load_robots(session)
    delay = max(MIN_DELAY_S, robots.crawl_delay(AGENT) or robots.crawl_delay("*") or 0)

    out = []
    for path in PATHS:
        url = BASE + path
        if not robots.can_fetch(AGENT, url):
            print("Disallowed by robots.txt:", url)
            continue
        time.sleep(delay)
        try:
            r = session.get(url, timeout=20, allow_redirects=False)
        except requests.RequestException as e:
            print("Fetch error; stopping:", url, e)
            break
        if r.status_code in (403, 429):
            print(f"Access restricted ({r.status_code}); stopping.")
            break
        if r.status_code != 200:
            print("Skipped", r.status_code, url)
            continue
        record = extract_page(url, r.text)
        if record:
            out.append(record)
            print("Fetched", url)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {len(out)} page(s) to {args.out}")


if __name__ == "__main__":
    main()
