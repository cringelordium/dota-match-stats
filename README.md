# Dota Match Stats

A small Dota 2 match statistics viewer built as a portfolio project. It uses the OpenDota API and is deployed on Cloudflare Pages.

**Live demo:** https://dota-match-stats.pages.dev/

The interface is currently in Russian. This project is a work in progress.

## Features

- Look up a match by its ID and view team scores, match duration, start time, player teams, heroes, K/D/A, and GPM.
- Browse match history for one configured Steam account (ID 147730644), 50 matches at a time.
- Compare per-hero win rate, KDA, average GPM, average XPM, and last hits against the account's overall averages.
- Cache profile history at the Cloudflare edge for five minutes to reduce repeated upstream requests.

The profile endpoint currently serves this configured account to all visitors. Match details can be looked up by any visitor using a match ID. OpenDota data availability depends on profile privacy and match processing.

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

An OpenDota API key is optional. Basic requests work without one. To use a key locally, copy .dev.vars.example to .dev.vars and set OPENDOTA_API_KEY. The local .dev.vars file is ignored by Git.

For Cloudflare Pages, add OPENDOTA_API_KEY in the project's environment variable settings and mark it as a secret. Never commit real keys or credentials. The repository contains only a blank example file.

## Deploy on Cloudflare Pages

Connect this GitHub repository to Cloudflare Pages with these settings:

- Framework preset: None
- Build command: leave empty
- Build output directory: public
- Functions directory: functions/ (detected automatically)

Cloudflare Pages builds the static interface and deploys the Functions alongside it. New commits on the production branch trigger a deployment.

## API flow

The browser calls same-origin /api routes. Cloudflare Pages Functions validate the input, optionally attach the server-side OpenDota key, and forward requests to OpenDota. The key is never sent to the browser.

## License

No license has been added yet. Contact the author before reusing or redistributing this project.
