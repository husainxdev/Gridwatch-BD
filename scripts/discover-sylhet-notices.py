"""Collect potential interruption notices for human review."""

import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import quote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener, urlopen

SOURCES = (
    "https://pbs1.sylhet.gov.bd/pages/notices",
    "https://pbs2.sylhet.gov.bd/pages/notices",
)
MAX_LIST_PAGES = 3
PDF_HOST = "objectstorage.ap-dcc-gazipur-1.oraclecloud15.com"
INTERRUPTION = re.compile(
    r"বিদ্যুৎ\s+সরবরাহ\s+(?:সাময়িকভাবে\s+|সাময়িকভাবে\s+)?বন্ধ|"
    r"শাট\s*ডাউন|লোড\s*শেডিং|বিদ্যুৎ\s+বিভ্রাট|"
    r"planned\s+outage|power\s+(?:outage|interruption)|shutdown",
    re.IGNORECASE,
)


class NoticeTable(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.source = source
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
                    and parsed.path.startswith("/pages/notices/")
                    and parsed.path.rstrip("/") != "/pages/notices"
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
        host = urlsplit(source).hostname
        self.office = "pbs1" if host == "pbs1.sylhet.gov.bd" else "pbs2"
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
                rf"/n/[a-z0-9]+/b/V2Ministry/o/office-{self.office}-sylhet/[\w/.-]+\.pdf",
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
        return candidate | {"matched_in": "listing"}, None
    try:
        parser = PdfLinks(url)
        parser.feed(read_url(url, "text/html", 1_000_000).decode("utf-8"))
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
                    return candidate | {
                        "matched_in": "pdf",
                        "attachment": pdf,
                        "excerpt": content[
                            max(0, match.start() - 100) : match.end() + 250
                        ],
                    }, None
                if not content:
                    warnings.append("PDF has no extractable text")
            except (OSError, ValueError, subprocess.SubprocessError) as error:
                warnings.append(type(error).__name__)
        return None, {"source_url": url, "reasons": warnings} if warnings else None
    except (OSError, ValueError) as error:
        return None, {"source_url": url, "reasons": [type(error).__name__]}


def scan(source):
    entries = {}
    page = last_page = 1
    while page <= min(last_page, MAX_LIST_PAGES):
        parser = NoticeTable(source)
        query = source if page == 1 else f"{source}?page={page}"
        parser.feed(read_url(query, "text/html", 1_000_000).decode("utf-8"))
        parser.close()
        if not parser.entries or not (parser.entries.keys() - entries.keys()):
            raise ValueError(f"Could not read distinct notice entries on page {page}")
        entries.update(parser.entries)
        last_page = max(last_page, parser.last_page)
        page += 1

    with ThreadPoolExecutor(max_workers=4) as workers:
        reviewed = list(workers.map(inspect_notice, entries.items()))
    return {
        "source": source,
        "pages_checked": page - 1,
        "rows_checked": len(entries),
        "candidates": [item for item, _ in reviewed if item],
        "manual_review": [warning for _, warning in reviewed if warning],
    }


def main():
    results = []
    success = True
    for source in SOURCES:
        try:
            results.append(scan(source))
        except (OSError, ValueError) as error:
            success = False
            results.append({"source": source, "error": str(error)})
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
