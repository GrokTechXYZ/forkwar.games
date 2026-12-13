# Fork War · teaser

The public page at https://forkwar.games/. One screen, on purpose: the game is not launched, so the page shows a world, not a product. A real-time 3D drowned neon city at night under rain, with the Fork at its heart, driven by the live Tezos chain. No accounts, backend, cookies, analytics, wallet code or signup form.

## Develop

Requires Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

`npm run build` type-checks and writes `dist/`. Asset paths are relative, so the same build works under the project URL or the custom domain. three.js (0.186.1) is split into its own chunk, about 150 KB gzipped, loaded after the page shows.

## What the page does

- **The city** (`src/city.ts`) is generated in code: about 3,000 instanced towers with windows and neon drawn in their shader, a canal that mirrors them, the Fork with its red core and neon trim, drones, rooftop beacons, rain, a sky with lightning, bloom and film grain. No models or textures are downloaded.
- **The opening.** "You kept the chain alive." over the dark city, a lightning strike, the camera rises off the water, and the name decodes over "It never forgot you."
- **The chain drives it.** The readout reads the latest mainnet block from `https://api.tzkt.io/v1/head` every 6 seconds while the tab is visible (block, cycle, protocol, hash), with no credentials and no referrer. Each new block sends a shockwave from the core across the water and the city, raises a new tower in the inner ring (picked by the block hash) with the block's number floating over it, and about four blocks in ten bring lightning. The line under the readout is chosen by the block: level mod 12. This is the page's only request to another site.
- **Hold to fork.** Holding the button (or anywhere on the city) splits the world into two timelines, red and cyan, tearing apart. Hold long enough and consensus rejects the fork: a flash, a shockwave and "Fork rejected. Two thirds attested. The lights stay on." Space or Enter on the button does the same from a keyboard.
- **Sound** is off until the visitor turns it on: a low drone; on each block a bell with distant thunder; a detuned roar while forking; a chord when the fork is rejected. Synthesized in the browser.
- **Reduced motion** keeps the city still: no opening, camera orbit, rain, lightning, glitch or decoding.
- **Performance.** The resolution steps down by itself if frames take longer than 24 ms. Without WebGL 2 the page shows the still skyline with rain instead.
- **The string in the footer** (and in a comment at the top of the page source) is base58, the alphabet Tezos uses for addresses. It decodes to a hint about how the first players get in.

## Art

The 3D city is code. The only images are the game's Breach skyline, a path-traced render made by the game repository's own tracer, used for the fallback, and `social.jpg`, a screenshot of the 3D teaser. The game repository's `scripts/v2-art/landing-art.mjs` makes `public/art/`, and `scripts/v2-art/landing-social.mjs` renders `public/social.jpg` from the running teaser. The game's `docs/RIGHTS.md` records them.

Fonts are served locally under their SIL Open Font Licenses, in `public/fonts/`.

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
