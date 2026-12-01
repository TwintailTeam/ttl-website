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
- `assets/fonts/`: Inter (variable, Latin subset), SIL Open Font License

All animation respects `prefers-reduced-motion` and pauses when off-screen or in a background tab.

## Running locally

The site uses root-absolute paths (`/assets/...`), so serve the folder as the web root:

```bash
# Python
python -m http.server 5173

# Node
npx serve .
```

Locally, open `/privacy.html` (the production server maps `/privacy` to it).

## Live data

`.github/workflows/stats.yml` runs once a day and writes GitHub stars and Flathub installs to
`assets/data/stats.json`. The numbers in the HTML are only fallbacks.

The games list is built in the browser from [game-manifests](https://github.com/TwintailTeam/game-manifests):
`repository.json` decides which games are shown, and each manifest supplies the name, region, latest
version and icon. Nothing about individual games lives in this repo, so adding a game to the manifests
adds it to the site. The result is cached in the browser for six hours. The games count, the ticker and
the console `games` command all follow the rendered list. Only `readManifest` in `assets/js/main.js`
knows the manifest format.

The latest release tag and date come from the GitHub releases API, cached for an hour.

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
