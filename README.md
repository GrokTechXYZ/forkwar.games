# Fork War · teaser

The public page at https://forkwar.games/. One screen, on purpose: the game is not launched, so the page shows almost nothing. A drowned city at night, only its lights visible, and the red core of the Fork tower. Every new Tezos block lights the whole city for a moment, and one line of Tezos lore decodes beneath the name. No accounts, backend, cookies, analytics, wallet code or signup form.

## Develop

Requires Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

`npm run build` type-checks and writes `dist/`. Asset paths are relative, so the same build works under the project URL or the custom domain.

## What the page does

- **The chain drives it.** The footer reads the latest mainnet block from `https://api.tzkt.io/v1/head` every 6 seconds while the tab is visible, with no credentials and no referrer, and links to that block on TzKT. Each new block flashes the city and pulses the tower's core. The line under the title is chosen by the block: line = level mod 10, so everyone sees the same line at the same block. If TzKT can't be reached, the lines rotate on a timer and the footer says "Listening". This is the page's only request to another site.
- **The lantern.** Moving a mouse or finger lights the city around it.
- **Sound** is off until the visitor turns it on: a low D minor drone, and on each block a low bell with distant thunder. Synthesized in the browser; nothing is downloaded.
- **Reduced motion** turns off the rain, the flashes, the drift, the lantern and the decoding; the words simply appear. The flash is two pulses inside 0.3 seconds, under the three-per-second limit, and its brightest frame is a dim night scene.
- **The string in the footer** (and in a comment at the top of the page source) is base58, the alphabet Tezos uses for addresses. It decodes to a hint about how the first players get in.

## Art

The only image is the game's Breach skyline, a path-traced render made by the game repository's own tracer (no generated art, no third-party assets). The game repository's `scripts/v2-art/landing-art.mjs` resizes it into `public/art/`, and `scripts/v2-art/landing-social.mjs` renders `public/social.jpg`. The game's `docs/RIGHTS.md` records both.

| File | Source in the game repository |
| --- | --- |
| `art/skyline-1600.webp`, `art/skyline-900.webp` | `public/v2-art/breach-skyline.webp` |
| `social.jpg` | Rendered from the skyline by `scripts/v2-art/landing-social.html` |

The Tezos symbol in the footer is the header mark from https://tezos.com/. Fonts are served locally under their SIL Open Font Licenses, in `public/fonts/`.

## Publish

Repository: [GrokTechXYZ/forkwar.games](https://github.com/GrokTechXYZ/forkwar.games).

```sh
npm run build
```

Push to `main` to build and deploy `dist/` through GitHub Actions. Repository **Settings → Pages → Source** must be **GitHub Actions**. Asset paths are relative, so the same build works under the project URL or a custom domain.

The source is self-contained. It is independent of the private game prototype and contains no game data, progression, economy, or settlement code. Only a few teaser references are public: Athens, cycles, self-amendment, and a Tezos sigil in the arena. The symbol is sourced from the header mark on https://tezos.com/.

## Interaction and accessibility

- “Watch the signal” expands the scene; Escape or “Back to the surface” exits.
- Sound is off until explicitly enabled. All sounds are synthesized in the browser.
- The pause control stops the presentation clock. System reduced-motion preferences start the scene paused.
- The scene and audio suspend when the page is hidden.
- If WebGL is unavailable, the page retains its illustrated backdrop, title, and coming-soon message.
- Fonts are served locally; their SIL Open Font Licenses are in `public/fonts/`.

## Custom domain

The production domain is `https://forkwar.games/`. GitHub Pages is configured with the apex domain and HTTPS enforcement is enabled. The `www.forkwar.games` alias redirects to the apex once DNS and its certificate propagate.

`public/CNAME` is included in the deployment artifact, and `index.html` uses the custom domain for canonical and social URLs. With Actions deployments, the repository's Pages custom-domain setting is authoritative.

Migadu hosts DNS; GoDaddy remains the registrar. Web records:

| Type | Name | Value |
| --- | --- | --- |
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | groktechxyz.github.io |

Preserve unrelated mail and verification records. The GitHub project URL redirects to the custom domain after the Pages domain setting is applied.
