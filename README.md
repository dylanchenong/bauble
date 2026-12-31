# Bauble — landing page

Marketing site for **Bauble**, an iOS app that blocks distracting apps on a
schedule and unlocks them when you read a short fact and answer one quiz
question about it.

Static HTML/CSS/JS, no build step. The homepage's motion lives in `site.js`,
using GSAP (ScrollTrigger, SplitText) and Lenis, vendored in `assets/vendor/`
so the site makes no third-party script requests. Sky art in `assets/sky/` and
`assets/thumbs/` is copied from the app repo's `celestial/` generator. Two pieces differ
from the generator's output on purpose: `25-spiral-galaxy.svg` and
`26-black-hole.svg` have their blurred layers baked into embedded WebP, because
live SVG blurs re-ran dozens of times per frame. Don't copy over them. Served at
https://baublestudy.app by Cloudflare from the root of `main` (and still by
GitHub Pages at dylanchenong.github.io/bauble, for links in older app builds).

Friend invites: `baublestudy.app/add/<username>` is `add.html` (rewritten by
`_redirects`). `.well-known/apple-app-site-association` lets those links open
the app directly; `_headers` serves it as JSON. Its app ID is the team ID plus
`ong.quiz-app`. Legal pages (`terms.html`, `privacy.html`) are generated from the
Markdown sources kept in the app's main repository. `accessibility.html` is
maintained here directly — keep its claims in sync with what the app actually
ships.

To preview locally:

```sh
python3 -m http.server
```

Files in `assets/` are cached by browsers for a week (`_headers`), so give a
changed file a new name. Pages use the `.webp` copies of the thumbs, icons and
pack covers (`cwebp -q 86 in.png -o out.webp`). Fonts are self-hosted in
`assets/fonts/`; don't add Google Fonts links back.

## Blog

Posts are Markdown files in `_posts/` (front-matter format and supported
Markdown are described at the top of `scripts/build_blog.py`). After adding or
editing one, run:

```sh
python3 scripts/build_blog.py
```

It writes `blog/<slug>.html`, `blog/index.html`, `blog/feed.xml` and
`sitemap.xml`, and refreshes the post list in `llms.txt`. Commit the generated
files: Cloudflare serves them as they are, with no build step. Never edit
`blog/*.html` or `sitemap.xml` by hand — the next build overwrites them.

`robots.txt` allows search and AI crawlers. `llms.txt` is a plain-text summary
of the app for AI assistants — keep its facts (price, packs, platforms) in step
with the homepage.
