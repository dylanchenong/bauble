#!/usr/bin/env python3
"""Build the blog from Markdown. Standard library only; run before committing.

    python3 scripts/build_blog.py

Reads   _posts/<slug>.md      (front matter + Markdown body)
Writes  blog/<slug>.html      one page per post
        blog/index.html       the list of posts, newest first
        sitemap.xml           every public page, posts included
        llms.txt              only the part between the blog markers

Front matter is `key: value` lines between two `---` lines:

    ---
    title: How to study MCAT Psych/Soc on your phone
    description: One or two sentences for search results and link previews.
    date: 2026-12-09
    updated: 2026-12-09        (optional; defaults to date)
    author: The Bauble team    (optional)
    eyebrow: MCAT              (optional; the small label above the title)
    ---

The Markdown is a small, strict subset: # ## ### headings, paragraphs,
- and 1. lists, > quotes, | tables |, ---, **bold**, *italic*, `code` and
[links](url). A line starting with < passes through as raw HTML.

A `## Frequently asked questions` section whose questions are `###`
headings is also published as FAQPage structured data.

Cloudflare Pages serves blog/foo.html at /blog/foo, so canonical and
sitemap URLs leave off .html. Links between pages keep it, like the rest
of the site, so a local `python3 -m http.server` preview still works.
"""

import datetime
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS = ROOT / "_posts"
BLOG = ROOT / "blog"
SITE = "https://baublestudy.app"
STORE = "https://apps.apple.com/us/app/bauble-screentime-flashcards/id6789819513"

# Pages outside the blog that belong in the sitemap.
STATIC_PAGES = ["/", "/support", "/accessibility", "/privacy", "/terms"]


# ---------------------------------------------------------------- Markdown

def slugify(text):
    text = re.sub(r"<[^>]+>", "", text)
    text = re.sub(r"&[a-z]+;|&#\d+;", "", text)
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def inline(text):
    """Escape a line of text and apply inline Markdown."""
    codes = []

    def keep_code(m):
        codes.append("<code>" + html.escape(m.group(1), quote=False) + "</code>")
        return f"\x00{len(codes) - 1}\x00"

    text = re.sub(r"`([^`]+)`", keep_code, text)
    text = html.escape(text, quote=False)

    def link(m):
        label, url = m.group(1), m.group(2).replace('"', "%22")
        external = url.startswith("http") and not url.startswith(SITE)
        attrs = ' rel="noopener"' if external else ""
        return f'<a href="{url}"{attrs}>{label}</a>'

    text = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", link, text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", text)
    text = text.replace(" -- ", " &mdash; ")
    return re.sub(r"\x00(\d+)\x00", lambda m: codes[int(m.group(1))], text)


def is_table_rule(line):
    return bool(re.fullmatch(r"\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?", line.strip()))


def table_cells(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def markdown(src):
    """Return (html, headings) where headings is [(level, text, id)]."""
    lines = src.split("\n")
    out, headings = [], []
    i = 0
    para = []

    def flush():
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para.clear()

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            flush()
            i += 1
            continue

        m = re.match(r"(#{1,3})\s+(.*)", stripped)
        if m:
            flush()
            level, text = len(m.group(1)), m.group(2).strip()
            hid = slugify(text)
            headings.append((level, text, hid))
            out.append(f'<h{level} id="{hid}">{inline(text)}</h{level}>')
            i += 1
            continue

        if re.fullmatch(r"-{3,}", stripped):
            flush()
            out.append("<hr>")
            i += 1
            continue

        if stripped.startswith("<"):
            flush()
            out.append(line)
            i += 1
            continue

        if stripped.startswith("|") and i + 1 < len(lines) and is_table_rule(lines[i + 1]):
            flush()
            head = table_cells(stripped)
            rows = []
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(table_cells(lines[i]))
                i += 1
            t = ['<div class="table-wrap"><table>', "<thead><tr>"]
            t += [f'<th scope="col">{inline(c)}</th>' for c in head]
            t.append("</tr></thead><tbody>")
            for r in rows:
                t.append("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>")
            t.append("</tbody></table></div>")
            out.append("".join(t))
            continue

        if stripped.startswith(">"):
            flush()
            quote = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                quote.append(lines[i].strip()[1:].strip())
                i += 1
            out.append("<blockquote><p>" + inline(" ".join(quote)) + "</p></blockquote>")
            continue

        list_m = re.match(r"(-|\d+\.)\s+", stripped)
        if list_m:
            flush()
            tag = "ul" if list_m.group(1) == "-" else "ol"
            items = []
            while i < len(lines):
                s = lines[i].strip()
                m2 = re.match(r"(-|\d+\.)\s+(.*)", s)
                if m2:
                    items.append(m2.group(2))
                elif s and items and lines[i].startswith((" ", "\t")):
                    items[-1] += " " + s  # continuation line of an item
                else:
                    break
                i += 1
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
            continue

        para.append(stripped)
        i += 1

    flush()
    return "\n".join(out), headings


def faq_pairs(body_html):
    """Questions and answers from the 'Frequently asked questions' section."""
    m = re.search(r'<h2 id="frequently-asked-questions">.*?</h2>(.*?)(?=<h2 |\Z)', body_html, re.S)
    if not m:
        return []
    pairs = []
    for q, a in re.findall(r"<h3[^>]*>(.*?)</h3>(.*?)(?=<h3 |\Z)", m.group(1), re.S):
        text = lambda s: html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", s))).strip()
        pairs.append((text(q), text(a)))
    return pairs


# ---------------------------------------------------------------- Posts

def read_post(path):
    raw = path.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)", raw, re.S)
    if not m:
        sys.exit(f"{path.name}: missing front matter")
    meta = {}
    for line in m.group(1).splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip()] = v.strip()
    for key in ("title", "description", "date"):
        if not meta.get(key):
            sys.exit(f"{path.name}: front matter needs '{key}'")
    meta["slug"] = path.stem
    meta.setdefault("updated", meta["date"])
    meta.setdefault("author", "The Bauble team")
    meta["body"], meta["headings"] = markdown(m.group(2))
    words = len(re.sub(r"<[^>]+>", " ", meta["body"]).split())
    meta["minutes"] = max(1, round(words / 230))
    return meta


def nice_date(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.strftime('%B')} {d.day}, {d.year}"


def json_ld(data):
    text = json.dumps(data, indent=2, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/ld+json">\n{text}\n</script>'


def page(*, title, description, canonical, body, head_extra="", og_type="website"):
    e = lambda s: html.escape(s, quote=True)
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>{e(title)}</title>
  <meta name="description" content="{e(description)}">
  <link rel="canonical" href="{canonical}">
  <meta property="og:title" content="{e(title)}">
  <meta property="og:description" content="{e(description)}">
  <meta property="og:type" content="{og_type}">
  <meta property="og:url" content="{canonical}">
  <meta property="og:image" content="{SITE}/assets/app-icon-1024.png">
  <meta property="og:site_name" content="Bauble">
  <meta name="theme-color" content="#070C22">
  <link rel="alternate" type="application/rss+xml" title="Bauble blog" href="{SITE}/blog/feed.xml">
  <link rel="icon" type="image/png" href="../assets/app-icon.png">
  <link rel="apple-touch-icon" href="../assets/apple-touch-icon.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500&family=Inter:wght@400;500;600&family=Space+Mono:wght@400;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../styles.css">
{head_extra}
</head>
<body class="legal-page blog-page">

  <div class="sky-wash" aria-hidden="true"></div>

  <a class="skip-link" href="#main">Skip to content</a>

  <nav class="site-nav" aria-label="Main">
    <div class="container">
      <div class="nav-shell">
      <a class="brand" href="../index.html">
        <img src="../assets/moon-mark.png" alt="">
        <span>Bauble</span>
      </a>
      <div class="nav-links">
        <a href="../index.html#features">Features</a>
        <a href="../index.html#mcat">MCAT</a>
        <a href="index.html">Blog</a>
        <a href="../index.html#faq">FAQ</a>
      </div>
      <a class="pill" href="{STORE}">Get the app</a>
      </div>
    </div>
  </nav>

{body}

  <footer class="site-footer">
    <div class="container">
      <div class="footer-brand">
        <img src="../assets/moon-mark.png" alt="">
        <span>Bauble</span>
      </div>
      <div class="footer-links">
        <a href="index.html">Blog</a>
        <a href="../terms.html">Terms of Use</a>
        <a href="../support.html">Support</a>
        <a href="../privacy.html">Privacy Policy</a>
        <a href="../accessibility.html">Accessibility</a>
        <a href="mailto:bauble.the.app@gmail.com">Contact</a>
      </div>
      <span class="footer-copy">&copy; 2026 Bauble</span>
    </div>
  </footer>

  <script src="../in-app-browser.js" defer></script>
</body>
</html>
"""


APP_LD = {
    "@type": "MobileApplication",
    "name": "Bauble",
    "url": SITE + "/",
    "operatingSystem": "iOS, macOS",
    "applicationCategory": "EducationalApplication",
    "installUrl": STORE,
}


def post_page(p):
    url = f"{SITE}/blog/{p['slug']}"
    graph = [{
        "@type": "BlogPosting",
        "headline": p["title"],
        "description": p["description"],
        "datePublished": p["date"],
        "dateModified": p["updated"],
        "url": url,
        "mainEntityOfPage": url,
        "image": f"{SITE}/assets/app-icon-1024.png",
        "author": {"@type": "Organization", "name": p["author"], "url": SITE + "/"}
        if p["author"] == "The Bauble team" else {"@type": "Person", "name": p["author"]},
        "publisher": {"@type": "Organization", "name": "Bauble", "url": SITE + "/",
                      "logo": {"@type": "ImageObject", "url": f"{SITE}/assets/app-icon-1024.png"}},
        "mentions": APP_LD,
    }, {
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Bauble", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Blog", "item": SITE + "/blog/"},
            {"@type": "ListItem", "position": 3, "name": p["title"], "item": url},
        ],
    }]
    faqs = faq_pairs(p["body"])
    if faqs:
        graph.append({
            "@type": "FAQPage",
            "mainEntity": [{"@type": "Question", "name": q,
                            "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs],
        })

    updated = ""
    if p["updated"] != p["date"]:
        updated = f' &middot; Updated <time datetime="{p["updated"]}">{nice_date(p["updated"])}</time>'
    eyebrow = html.escape(p.get("eyebrow", "Blog"))

    body = f"""  <main class="legal-doc post" id="main" tabindex="-1">
    <article>
      <a class="eyebrow" href="index.html">{eyebrow}</a>
      <h1>{inline(p["title"])}</h1>
      <p class="effective">By {html.escape(p["author"])} &middot; <time datetime="{p["date"]}">{nice_date(p["date"])}</time>{updated} &middot; {p["minutes"]} min read</p>
{p["body"]}
    </article>
    <aside class="post-cta" aria-label="Get Bauble">
      <img src="../assets/app-icon.png" alt="" width="56" height="56">
      <div>
        <p class="post-cta-title">Bauble: screen time you earn back by studying</p>
        <p>Block distracting apps on your schedule, and unlock them by answering a question from your own Anki deck or a built-in pack. iPhone and Mac, 3-day free trial.</p>
      </div>
      <a class="pill" href="{STORE}">Get the app</a>
    </aside>
  </main>"""

    return page(
        title=f"{p['title']} | Bauble",
        description=p["description"],
        canonical=url,
        body=body,
        og_type="article",
        head_extra="  " + json_ld({"@context": "https://schema.org", "@graph": graph}).replace("\n", "\n  ")
        + f'\n  <meta property="article:published_time" content="{p["date"]}">'
        + f'\n  <meta property="article:modified_time" content="{p["updated"]}">',
    )


def index_page(posts):
    items = []
    for p in posts:
        items.append(f"""      <li>
        <a href="{p['slug']}.html">
          <span class="post-list-date"><time datetime="{p['date']}">{nice_date(p['date'])}</time> &middot; {p['minutes']} min read</span>
          <span class="post-list-title">{inline(p['title'])}</span>
          <span class="post-list-desc">{html.escape(p['description'])}</span>
        </a>
      </li>""")
    body = f"""  <main class="legal-doc blog-index" id="main" tabindex="-1">
    <span class="eyebrow">Field notes</span>
    <h1>The Bauble blog</h1>
    <p class="lede-s">Guides to studying more and scrolling less: MCAT prep, Anki, focus, and getting your phone back on your side.</p>
    <ul class="post-list">
{chr(10).join(items)}
    </ul>
  </main>"""
    ld = {"@context": "https://schema.org", "@type": "Blog", "name": "The Bauble blog",
          "url": SITE + "/blog/",
          "blogPost": [{"@type": "BlogPosting", "headline": p["title"],
                        "url": f"{SITE}/blog/{p['slug']}", "datePublished": p["date"]} for p in posts]}
    return page(
        title="Blog | Bauble",
        description="Guides to studying more and scrolling less: MCAT prep, Anki, focus, and screen time on iPhone.",
        canonical=SITE + "/blog/",
        body=body,
        head_extra="  " + json_ld(ld).replace("\n", "\n  "),
    )


def feed(posts):
    e = lambda s: html.escape(s, quote=False)
    rfc = lambda iso: datetime.datetime.fromisoformat(iso).strftime("%a, %d %b %Y 00:00:00 +0000")
    items = "".join(f"""
  <item>
    <title>{e(p['title'])}</title>
    <link>{SITE}/blog/{p['slug']}</link>
    <guid>{SITE}/blog/{p['slug']}</guid>
    <pubDate>{rfc(p['date'])}</pubDate>
    <description>{e(p['description'])}</description>
  </item>""" for p in posts)
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>The Bauble blog</title>
  <link>{SITE}/blog/</link>
  <description>Guides to studying more and scrolling less.</description>
  <language>en</language>{items}
</channel>
</rss>
"""


def sitemap(posts):
    urls = [(SITE + path, None) for path in STATIC_PAGES]
    urls.append((SITE + "/blog/", posts[0]["updated"] if posts else None))
    urls += [(f"{SITE}/blog/{p['slug']}", p["updated"]) for p in posts]
    rows = []
    for loc, lastmod in urls:
        mod = f"<lastmod>{lastmod}</lastmod>" if lastmod else ""
        rows.append(f"  <url><loc>{loc}</loc>{mod}</url>")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            + "\n".join(rows) + "\n</urlset>\n")


def update_llms(posts):
    path = ROOT / "llms.txt"
    text = path.read_text(encoding="utf-8")
    start, end = "<!-- blog:start -->", "<!-- blog:end -->"
    if start not in text or end not in text:
        sys.exit("llms.txt: blog markers missing")
    lines = "\n".join(f"- [{p['title']}]({SITE}/blog/{p['slug']}): {p['description']}" for p in posts)
    head, rest = text.split(start, 1)
    _, tail = rest.split(end, 1)
    path.write_text(f"{head}{start}\n{lines}\n{end}{tail}", encoding="utf-8")


def main():
    posts = sorted((read_post(f) for f in POSTS.glob("*.md")),
                   key=lambda p: (p["date"], p["slug"]), reverse=True)
    BLOG.mkdir(exist_ok=True)
    live = {f"{p['slug']}.html" for p in posts} | {"index.html", "feed.xml"}
    for stale in BLOG.glob("*.html"):
        if stale.name not in live:
            stale.unlink()
            print(f"removed blog/{stale.name}")
    for p in posts:
        (BLOG / f"{p['slug']}.html").write_text(post_page(p), encoding="utf-8")
        print(f"wrote blog/{p['slug']}.html")
    (BLOG / "index.html").write_text(index_page(posts), encoding="utf-8")
    (BLOG / "feed.xml").write_text(feed(posts), encoding="utf-8")
    (ROOT / "sitemap.xml").write_text(sitemap(posts), encoding="utf-8")
    update_llms(posts)
    print(f"wrote blog/index.html, blog/feed.xml, sitemap.xml, llms.txt ({len(posts)} posts)")


if __name__ == "__main__":
    main()
