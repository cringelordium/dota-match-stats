# Dota Hero Stats

A Dota 2 statistics dashboard focused on three heroes: Naga Siren, Terrorblade, and Phantom Lancer. It uses the OpenDota API and runs on Cloudflare Pages.

**Live demo:** https://dota-match-stats.pages.dev/

The interface is in Russian and currently shows the configured Steam account 147730644. This project is a work in progress.

## Features

- Hero cards show lifetime match and win counts for the three selected heroes.
- Select a hero portrait to load its match history directly from OpenDota, in pages of 50.
- View K/D/A, KDA, GPM, XPM, last hits, denies, hero damage, tower damage, healing, level, match duration, side, lane role, patch, party size, and rank where the match data provides them.
- Review recent GPM and XPM trends, win rate by side, and lane-role distribution.
- Open a match to review both team lineups, player performance, inventories, match events, and your parsed item purchase timeline.
- Calculate the most frequent opposing heroes in losses and compare item timing with win rate for the currently loaded match pages.
- Cloudflare caches hero aggregates and match-history pages to reduce repeated API calls.

Lifetime games and wins come from OpenDota's player-heroes summary. Detailed averages and trends use the match pages loaded for the selected hero. Some details are unavailable for unparsed or private matches.

Matchup and item-timing analysis uses only the match pages currently loaded in the browser. It requests match details one at a time and relies on Cloudflare's cache to reduce repeat requests. Results describe the observed sample; item timing correlations do not prove that a faster purchase causes a win.

## Tech stack

- HTML, CSS, and vanilla JavaScript
- Cloudflare Pages Functions
- OpenDota REST API
- Wrangler for local development

## Run locally

Requirements: Node.js 20 or newer.

    npm install
    npm run dev

Wrangler prints the local URL (usually http://localhost:8788).

## Environment variables

An OpenDota API key is optional. To use one locally, copy `.dev.vars.example` to `.dev.vars` and set `OPENDOTA_API_KEY`. The local `.dev.vars` file is ignored by Git.

For Cloudflare Pages, add `OPENDOTA_API_KEY` in the project's environment variable settings and mark it as a secret. Never commit real keys or credentials.

## Deploy on Cloudflare Pages

Connect this GitHub repository to Cloudflare Pages with these settings:

- Framework preset: None
- Build command: leave empty
- Build output directory: `public`
- Functions directory: `functions/` (detected automatically)

New commits on the production branch trigger deployment.

## API flow

The dashboard requests lifetime hero counts from `/api/profile-heroes`. When a hero is selected, it requests `/api/profile-matches?hero_id=...`; the function accepts only the three configured hero IDs and forwards the request to the account's OpenDota history. The API key, if configured, is added only on the server.

## License

No license has been added yet. Contact the author before reusing or redistributing this project.
