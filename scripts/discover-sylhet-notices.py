"""Collect potential Sylhet electricity interruption notices for human review.

Covers BPDB Sylhet Sales & Distribution Divisions 1-5, BPDB Sylhet District/Zone,
and Sylhet Palli Bidyut Samity 1 & 2 (both /pages/notices and /pages/news).
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener, urlopen

OFFICES = (
    {
        "code": "pdb1",
        "name_bn": "বিউবো, বিক্রয় ও বিতরণ বিভাগ-১, সিলেট",
        "urls": (
            "https://pdb1.sylhet.gov.bd/pages/notices",
            "https://pdb1.sylhet.gov.bd/pages/news",
        ),
    },
    {
        "code": "pdb2",
        "name_bn": "বিউবো, বিক্রয় ও বিতরণ বিভাগ-২, সিলেট",
        "urls": (
            "https://pdb2.sylhet.gov.bd/pages/notices",
            "https://pdb2.sylhet.gov.bd/pages/news",
        ),
    },
    {
        "code": "pdb3",
        "name_bn": "বিউবো, বিক্রয় ও বিতরণ বিভাগ-৩, সিলেট",
        "urls": (
            "https://pdb3.sylhet.gov.bd/pages/notices",
            "https://pdb3.sylhet.gov.bd/pages/news",
        ),
    },
    {
        "code": "pdb4",
        "name_bn": "বিউবো, বিক্রয় ও বিতরণ বিভাগ-৪, সিলেট",
        "urls": (
            "https://pdb4.sylhet.gov.bd/pages/notices",
            "https://pdb4.sylhet.gov.bd/pages/news",
        ),
    },
    {
        "code": "pdb5",
        "name_bn": "বিউবো, বিক্রয় ও বিতরণ বিভাগ-৫, সিলেট",
        "urls": (
            "https://pdb5.sylhet.gov.bd/pages/notices",
            "https://pdb5.sylhet.gov.bd/pages/news",
        ),
    },
    {
        "code": "pdb_sylhet",
        "name_bn": "জেলা বিদ্যুৎ উন্নয়ন বোর্ড অফিস, সিলেট",
        "urls": ("https://pdb.sylhet.gov.bd/pages/notices",),
    },
    {
        "code": "pdb_zone",
        "name_bn": "বিউবো, বিতরণ অঞ্চল, সিলেট",
        "urls": ("https://pdb.sylhetdiv.gov.bd/pages/notices",),
    },
    {
        "code": "pbs1",
        "name_bn": "সিলেট পল্লী বিদ্যুৎ সমিতি-১",
        "urls": (
            "https://pbs1.sylhet.gov.bd/pages/notices",
            "https://pbs1.sylhet.gov.bd/pages/news",
        ),
    },
    {
        "code": "pbs2",
        "name_bn": "সিলেট পল্লী বিদ্যুৎ সমিতি-২",
        "urls": (
            "https://pbs2.sylhet.gov.bd/pages/notices",
            "https://pbs2.sylhet.gov.bd/pages/news",
        ),
    },
)

SOURCES = tuple(url for office in OFFICES for url in office["urls"])
OFFICE_BY_HOST = {
    urlsplit(url).hostname: office for office in OFFICES for url in office["urls"]
}

MAX_LIST_PAGES = 3
PDF_HOST = "objectstorage.ap-dcc-gazipur-1.oraclecloud15.com"
INTERRUPTION = re.compile(
    r"বিদ্যুৎ\s+(?:সরবরাহ\s+)?(?:সাময়িকভাবে\s+|সাময়িকভাবে\s+)?বন্ধ|"
    r"বিদ্যুৎ\s+বন্ধের\s+বিজ্ঞপ্তি|শাট\s*ডাউন|লোড\s*শেডিং|বিদ্যুৎ\s+বিভ্রাট|"
    r"মেরামত\s+ও\s+সংরক্ষণ|গাছের\s+ডালপালা|গাছের\s+শাখা|"
    r"planned\s+outage|power\s+(?:outage|interruption)|shutdown",
    re.IGNORECASE,
)
FEEDER_RE = re.compile(
    r"(?:৩৩/১১\s*কেভি|১১\s*কেভি|33/11\s*kV|11\s*kV)?\s*[\u0980-\u09FFA-Za-z0-9\s-]{2,32}ফিডার",
    re.IGNORECASE,
)
TIME_HINT_RE = re.compile(
    r"(?:সকাল|দুপুর|বিকাল|সন্ধ্যা|রাত)?\s*[০-৯0-9]{1,2}[:.ঃ][০-৯0-9]{2}\s*"
    r"(?:টা|ঘটিকা)?\s*(?:হতে|থেকে|-|–)\s*"
    r"(?:সকাল|দুপুর|বিকাল|সন্ধ্যা|রাত)?\s*[০-৯0-9]{1,2}[:.ঃ][০-৯0-9]{2}",
    re.IGNORECASE,
)


def extract_hints(text: str) -> dict:
    feeders = list(dict.fromkeys(m.group(0).strip() for m in FEEDER_RE.finditer(text)))
    windows = list(
        dict.fromkeys(m.group(0).strip() for m in TIME_HINT_RE.finditer(text))
    )
    hints = {}
    if feeders:
        hints["feeders"] = feeders[:6]
    if windows:
        hints["time_windows"] = windows[:4]
    return hints


class NoticeTable(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.source = source
        self.base_path = urlsplit(source).path.rstrip("/")
        self.entries = {}
        self.last_page = 1
        self.row = None

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        page = attributes.get("data-page") or ""
        if tag == "a" and page.isascii() and page.isdigit() and len(page) <= 4:
            self.last_page = max(self.last_page, int(page))
        if tag == "tr":
            self.row = ([], [])
        if tag == "a" and self.row is not None:
            href = attributes.get("href")
            if href:
                url = urljoin(self.source, href)
                parsed = urlsplit(url)
                if (
                    parsed.scheme == "https"
                    and parsed.netloc == urlsplit(self.source).netloc
                    and parsed.path.startswith(f"{self.base_path}/")
                    and parsed.path.rstrip("/") != self.base_path
                ):
                    self.row[1].append(url)

    def handle_data(self, text):
        if self.row is not None:
            self.row[0].append(text)

    def handle_endtag(self, tag):
        if tag != "tr" or self.row is None:
            return
        parts, links = self.row
        self.row = None
        if not links:
            return
        summary = " ".join(" ".join(parts).split())
        for link in links:
            self.entries[link] = summary


class PdfLinks(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.urls = {}

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        url = values.get("href" if tag == "a" else "src" if tag == "iframe" else "data")
        if not url:
            return
        parsed = urlsplit(url)
        if (
            parsed.scheme == "https"
            and parsed.netloc == PDF_HOST
            and re.fullmatch(
                r"/n/[a-z0-9]+/b/V2Ministry/o/[\w.-]+/[\w/.-]+\.pdf",
                parsed.path,
                re.IGNORECASE,
            )
            and ".." not in parsed.path
            and not parsed.query
            and not parsed.fragment
        ):
            self.urls[url] = None


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def read_url(url, content_type, limit):
    open_url = (
        build_opener(NoRedirects).open if content_type == "application/pdf" else urlopen
    )
    with open_url(quote(url, safe=":/%?=&-._~"), timeout=8) as response:
        if (
            urlsplit(response.url).netloc != urlsplit(url).netloc
            or urlsplit(response.url).scheme != "https"
            or response.headers.get_content_type() != content_type
        ):
            raise ValueError("Unexpected response type or location")
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Response exceeds size limit")
    return data


def inspect_notice(entry):
    url, listing = entry
    candidate = {"source_url": url, "listing_text": listing}
    if INTERRUPTION.search(listing):
        return candidate | {"matched_in": "listing"} | extract_hints(listing), None
    try:
        parser = PdfLinks(url)
        html = read_url(url, "text/html", 1_000_000).decode("utf-8", "replace")
        parser.feed(html)
        warnings = []
        for pdf in list(parser.urls)[:2]:
            try:
                data = read_url(pdf, "application/pdf", 4_000_000)
                if not data.startswith(b"%PDF-"):
                    raise ValueError("Invalid PDF signature")
                result = subprocess.run(
                    ["pdftotext", "-f", "1", "-l", "4", "-", "-"],
                    input=data,
                    capture_output=True,
                    check=True,
                    timeout=5,
                ).stdout.decode("utf-8", "replace")
                content = " ".join(result.split())
                match = INTERRUPTION.search(content)
                if match:
                    excerpt = content[max(0, match.start() - 100) : match.end() + 250]
                    return (
                        candidate
                        | {
                            "matched_in": "pdf",
                            "attachment": pdf,
                            "excerpt": excerpt,
                        }
                        | extract_hints(content),
                        None,
                    )
                if not content:
                    warnings.append("PDF has no extractable text (scanned image)")
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                warnings.append(type(error).__name__)
        return None, {"source_url": url, "reasons": warnings} if warnings else None
    except (OSError, ValueError) as error:
        return None, {"source_url": url, "reasons": [type(error).__name__]}


def scan(source):
    host = urlsplit(source).hostname
    office = OFFICE_BY_HOST.get(
        host, {"code": "unknown", "name_bn": "সিলেট বিদ্যুৎ অফিস"}
    )
    entries = {}
    page = last_page = 1
    while page <= min(last_page, MAX_LIST_PAGES):
        parser = NoticeTable(source)
        query = source if page == 1 else f"{source}?page={page}"
        parser.feed(read_url(query, "text/html", 1_000_000).decode("utf-8", "replace"))
        parser.close()
        if not parser.entries or not (parser.entries.keys() - entries.keys()):
            if page == 1:
                return {
                    "source": source,
                    "office_code": office["code"],
                    "office_name_bn": office["name_bn"],
                    "pages_checked": 1,
                    "rows_checked": 0,
                    "candidates": [],
                    "manual_review": [],
                }
            break
        entries.update(parser.entries)
        last_page = max(last_page, parser.last_page)
        page += 1

    with ThreadPoolExecutor(max_workers=4) as workers:
        reviewed = list(workers.map(inspect_notice, entries.items()))
    return {
        "source": source,
        "office_code": office["code"],
        "office_name_bn": office["name_bn"],
        "pages_checked": page - 1,
        "rows_checked": len(entries),
        "candidates": [item for item, _ in reviewed if item],
        "manual_review": [warning for _, warning in reviewed if warning],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--offices",
        help="Comma-separated office codes to scan (e.g. pdb1,pdb2,pbs1)",
    )
    parser.add_argument("--output", help="Optional path to write JSON output")
    args = parser.parse_args()

    selected_codes = (
        {c.strip() for c in args.offices.split(",") if c.strip()}
        if args.offices
        else None
    )
    targets = [
        url
        for office in OFFICES
        if selected_codes is None or office["code"] in selected_codes
        for url in office["urls"]
    ]

    results = []
    any_ok = False
    for source in targets:
        try:
            results.append(scan(source))
            any_ok = True
        except (OSError, ValueError) as error:
            host = urlsplit(source).hostname
            office = OFFICE_BY_HOST.get(
                host, {"code": "unknown", "name_bn": "সিলেট বিদ্যুৎ অফিস"}
            )
            results.append(
                {
                    "source": source,
                    "office_code": office["code"],
                    "office_name_bn": office["name_bn"],
                    "error": str(error),
                }
            )

    rendered = json.dumps(results, ensure_ascii=False, indent=2)
    if args.output:
        Path(args.output).write_text(rendered, encoding="utf-8")
    else:
        print(rendered)
    return 0 if any_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
