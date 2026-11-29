# Bauble — landing page

Marketing site for **Bauble**, an iOS app that blocks distracting apps on a
schedule and unlocks them when you read a short fact and answer one quiz
question about it.

Static HTML/CSS/JS, no build step. The homepage's motion lives in `site.js`,
using GSAP (ScrollTrigger, SplitText) and Lenis, vendored in `assets/vendor/`
so the site makes no third-party script requests. Sky art in `assets/sky/` and
`assets/thumbs/` is copied from the app repo's `celestial/` generator. Served via GitHub Pages from the root of
`main`. Legal pages (`terms.html`, `privacy.html`) are generated from the
Markdown sources kept in the app's main repository. `accessibility.html` is
maintained here directly — keep its claims in sync with what the app actually
ships.

To preview locally:

```sh
python3 -m http.server
```
