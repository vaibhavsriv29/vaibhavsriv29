# Setup

1. Create a **public** repo named exactly `vaibhavsriv29` (same as your username) and upload everything in this folder, keeping the structure (`README.md`, `config.json`, `assets/`, `scripts/`, `data/`, `.github/`).
2. Open the repo's **Actions** tab, pick **Update black-hole profile**, and click **Run workflow**. If Actions are disabled, enable them first (Settings → Actions → General → allow actions, and set Workflow permissions to *Read and write*).
3. The first run replaces every placeholder with your real data: commits, repos, stars, collaborators, contribution grid, detected tech stack and pinned projects. It then refreshes every 6 hours.

## Make it yours: edit `config.json`

| Key | What it does |
|---|---|
| `name` | `"auto"` uses your GitHub display name; or type your own |
| `description`, `tagline`, `greeting` | Hero text (the description and tagline are placeholders, so write your own) |
| `interests` | Up to 3 badges that orbit the black hole |
| `tech.include` / `tech.exclude` | Add logos by [Simple Icons](https://simpleicons.org) slug (`"react"`, `"nodedotjs"`) or hide detected ones |
| `projects.manual` | Override pinned repos: `{ "name", "description", "url", "language" }` (max 3) |
| `exploring` | Learning bars. Percentages are manual and are not measured proficiency |
| `links` | Targets of the three hero buttons |
| `manageReadme` | Set to `false` if you want to hand-edit `README.md` |

Optional: add a personal access token as the repo secret `PROFILE_STATS_TOKEN` to count private contributions.

## Preview offline
`node scripts/generate.mjs --placeholder` rebuilds the assets with sample data and no network calls.

## What GitHub allows
READMEs run no JavaScript. Everything animated here is SVG-native (SMIL), which GitHub renders inside `<img>` tags. Clickable parts are the three buttons and the three project cards, each a separate image inside a link. Hover effects are not possible in a README.
