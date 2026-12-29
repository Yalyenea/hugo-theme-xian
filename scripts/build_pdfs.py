# /// script
# requires-python = ">=3.11"
# dependencies = ["beautifulsoup4==4.15.0", "pypdf==7.4.2"]
# ///
"""Print published articles and attach bookmarks at Chromium's actual section destinations."""

from contextlib import contextmanager
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import unquote, urlsplit

from bs4 import BeautifulSoup
from pypdf import PdfReader, PdfWriter
from pypdf.generic import Fit

PUBLIC = Path("public")
CACHE = Path(".tmp/pdf")
PREPARE = """(async () => {
  const canonical = document.querySelector('link[rel=canonical]').href;
  for (const link of document.querySelectorAll('#post-content a[href]')) {
    const href = link.getAttribute('href');
    if (!href.startsWith('#')) link.href = new URL(href, canonical).href;
  }
  if (document.querySelector('script[src*="katex.min.js"]') && !window.katex)
    throw Error('KaTeX failed to load');
  document.documentElement.removeAttribute('data-xian-theme');
  window.dispatchEvent(new Event('beforeprint'));
  await Promise.all(Array.from(document.querySelectorAll('#post-content img'), image => {
    image.loading = 'eager';
    return image.decode();
  }));
  await document.fonts.ready;
  if (document.querySelector('.math-inline:empty, .math-block:empty'))
    throw Error('Unrendered formula');
})()"""


class Site(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=PUBLIC)

    def log_message(self, *args):
        pass


@contextmanager
def renderer():
    # CI has no desktop profile. Only the build runner needs a headless browser.
    if os.environ.get("GITHUB_ACTIONS") == "true":
        from playwright.sync_api import sync_playwright
        with sync_playwright() as driver:
            browser = driver.chromium.launch()
            page = browser.new_page(color_scheme="light")

            def render(url, path):
                page.goto(url)
                page.evaluate(PREPARE)
                page.pdf(path=path, print_background=True, tagged=True)

            yield render
            browser.close()
    else:
        def browse(*args):
            subprocess.run(["ardia", "browse", "--session", f"xian-pdf-{os.getpid()}", *args],
                           check=True, stdout=subprocess.DEVNULL)

        def render(url, path):
            browse("open", url, "--no-changes")
            browse("eval", PREPARE)
            browse("pdf", str(path))

        try:
            yield render
        finally:
            browse("close")


def write_pdf(doc, raw, output):
    reader = PdfReader(raw)
    writer = PdfWriter(clone_from=reader)
    writer.page_mode = "/UseOutlines"
    links = doc.select("#TableOfContents a")
    if not links:
        writer.add_outline_item(title=doc.select_one(".post-title").get_text(strip=True), page_number=0)
    destinations = {unquote(k.removeprefix("/")): v for k, v in reader.named_destinations.items()}
    parents = [(0, None)]
    for link in links:
        dest = destinations[unquote(link["href"][1:])]
        level = len(link.find_parents("ul"))
        while parents[-1][0] >= level:
            parents.pop()
        # Chromium's automatic outlines omit the math inside KaTeX headings.
        title = re.sub(r"\$([^$]+)\$", r"\1", link.get_text().strip())
        item = writer.add_outline_item(
            title=title, page_number=reader.get_destination_page_number(dest),
            parent=parents[-1][1], fit=Fit.xyz(left=dest.left, top=dest.top, zoom=None),
        )
        parents.append((level, item))
    writer.write(output)


def build():
    CACHE.mkdir(parents=True, exist_ok=True)
    version = sha256(Path(__file__).read_bytes())
    jobs = []
    for path in sorted(PUBLIC.rglob("index.html")):
        html = path.read_bytes()
        if b"export-pdf" not in html:
            continue
        doc = BeautifulSoup(html, "html.parser")
        link = doc.select_one("a#export-pdf")
        if not link:
            continue
        target = Path(unquote(urlsplit(link["href"]).path).lstrip("/"))
        key = version.copy()
        key.update(html)
        for image in doc.select("#post-content img[src]"):
            src = urlsplit(image["src"])
            if not src.netloc:
                key.update((PUBLIC / unquote(src.path).lstrip("/")).read_bytes())
        cached = CACHE / target
        stamp = cached.with_suffix(".sha256")
        if cached.is_file() and stamp.is_file() and stamp.read_text() == key.hexdigest():
            shutil.copyfile(cached, PUBLIC / target)
        else:
            jobs.append((path, doc, target, key.hexdigest()))

    print(f"Rendering {len(jobs)} changed PDFs", flush=True)
    if not jobs:
        return
    with (ThreadingHTTPServer(("127.0.0.1", 0), Site) as server,
          TemporaryDirectory(dir=CACHE) as tmp, renderer() as render):
        Thread(target=server.serve_forever, daemon=True).start()
        raw = Path(tmp) / "render.pdf"
        for path, doc, target, digest in jobs:
            print(target, flush=True)
            render(f"http://127.0.0.1:{server.server_port}/{path.parent.relative_to(PUBLIC)}/", raw)
            cached = CACHE / target
            cached.parent.mkdir(parents=True, exist_ok=True)
            write_pdf(doc, raw, cached)
            cached.with_suffix(".sha256").write_text(digest)
            shutil.copyfile(cached, PUBLIC / target)
        server.shutdown()


if __name__ == "__main__":
    build()
