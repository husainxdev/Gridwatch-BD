"""Collect potential interruption notices for human review."""

import json
import re
from html.parser import HTMLParser
from urllib.error import URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen

SOURCES = (
    "https://pbs1.sylhet.gov.bd/pages/notices",
    "https://pbs2.sylhet.gov.bd/pages/notices",
)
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
        self.rows = 0
        self.candidates = {}
        self.row = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = ([], [])
        if tag == "a" and self.row is not None:
            href = dict(attrs).get("href")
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
        self.rows += 1
        summary = " ".join(" ".join(parts).split())
        if INTERRUPTION.search(summary):
            for link in links:
                self.candidates[link] = {"source_url": link, "listing_text": summary}


def scan(source):
    with urlopen(source, timeout=15) as response:
        if (
            urlsplit(response.url).netloc != urlsplit(source).netloc
            or urlsplit(response.url).scheme != "https"
            or response.headers.get_content_type() != "text/html"
        ):
            raise ValueError("Unexpected notice page")
        data = response.read(1_000_001)
    if len(data) > 1_000_000:
        raise ValueError("Notice page exceeds size limit")
    parser = NoticeTable(source)
    parser.feed(data.decode("utf-8"))
    parser.close()
    if not parser.rows:
        raise ValueError("Notice table format was not recognized")
    return {
        "source": source,
        "rows_checked": parser.rows,
        "candidates": list(parser.candidates.values()),
    }


def main():
    results = []
    success = True
    for source in SOURCES:
        try:
            results.append(scan(source))
        except (OSError, ValueError, URLError) as error:
            success = False
            results.append({"source": source, "error": str(error)})
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
