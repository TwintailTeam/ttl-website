# ttl-website

The marketing site for [Twintail Launcher](https://github.com/TwintailTeam/TwintailLauncher), a free,
open-source launcher for anime games on Windows and Linux.

## Stack

A fully static, dependency-free site (no framework, no build step):

- `index.html`: landing page
- `privacy.html`: privacy policy (served at `/privacy`)
- `404.html`: not-found page
- `assets/css/style.css`: design system (dark theme, violet/fuchsia accent) and all motion
- `assets/js/main.js`: nav, mobile menu, OS-aware download button, download tabs, copy buttons,
  screenshot lightbox, ribbon background, hero launcher demo, odometer stats, typing install
  commands, console (Ctrl + \`)
- `assets/images/icons.svg`: icon sprite, used as `<svg class="i"><use href="/assets/images/icons.svg#copy"/></svg>`
- `assets/images/games/`: game icons, refreshed daily from the game manifests
- `assets/fonts/`: Inter (variable, Latin subset), SIL Open Font License
- `scripts/fetch_game_icons.py`: downloads the game icons used on the page (run by the stats workflow)
- `deploy/`: example nginx and Caddy configs (routing, security headers, caching)

All animation respects `prefers-reduced-motion` and pauses when off-screen or in a background tab.

## Running locally

The site uses root-absolute paths (`/assets/...`), so serve the folder as the web root:

```bash
# Python
python -m http.server 5173

# Node
npx serve .
```

`/privacy` only resolves with a server that maps it to `privacy.html` (see `deploy/`); locally, open
`/privacy.html`.

## Live numbers and game icons

`.github/workflows/stats.yml` runs once a day. It writes GitHub stars, Flathub installs and the latest
release to `assets/data/stats.json` (and bails out instead of writing if a value looks wrong), then runs
`scripts/fetch_game_icons.py` to save one 96×96 WebP icon per `data-manifest` entry in
`assets/images/games/`, and commits both. The page reads `stats.json` from its own origin on load; the
numbers in the HTML are only fallbacks.

To fetch the icons by hand (Python 3.10+, Pillow):

```bash
python3 scripts/fetch_game_icons.py
```

## Adding a game

Copy a `.game-card` block in `index.html`, set `data-game`, the `data-manifest` file name and the
fallback abbreviation, and point the `<img>` at `/assets/images/games/<manifest name>.webp`. The next
refresh downloads the icon; until then the abbreviation shows. The games count and the ticker update
on their own.

## Adding a sponsor

Sponsors live in `#sponsors` in three tiers: `sponsor-tier--lg`, `--md` and `--sm`. Empty tiers are
hidden. Put the logo in `assets/images/sponsors/` (SVG preferred, otherwise a transparent PNG/WebP at
least 2× the displayed height: 72 px, 46 px and 26 px) and add a card to the right tier:

```html
<a class="sponsor" href="https://example.org" target="_blank" rel="sponsored noopener" data-logo="color">
	<img src="/assets/images/sponsors/example.svg" alt="Example" width="240" height="72" loading="lazy">
	<span class="sponsor-caption">Infrastructure</span>
</a>
```

- `data-logo="mono"` turns the logo white (good for single-colour marks).
- `data-logo="color"` keeps the brand colours.
- `data-plate="light"` puts the card on a light background, for logos with dark text.

Check each sponsor's brand guidelines and any wording their programme requires. The SignPath
Foundation, for example, requires the "Code signing policy" text shown under the sponsors.

## Deploying

Upload the repository contents (without `.github/`, `scripts/` and `deploy/`) to the web root.
`deploy/nginx.conf` and `deploy/Caddyfile` show the expected setup: `/privacy` mapped to
`privacy.html`, `404.html` as the error page, long caching for `/assets/` and a strict
Content-Security-Policy (the site has no inline scripts or styles).
