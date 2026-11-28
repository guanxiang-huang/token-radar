# Token Radar — pre-token protocols ranked by implied value

Entry for the make.fun bounty **“Build the best token launch radar”**
(<https://make.fun/bounty/token-radar-01>).
Prize pool $1,325 · 10 places paid (1st $1,000) · closes 2026-12-14 10:00 UTC /
18:00 Beijing. The board is built, verified locally, and **not yet submitted** —
no account, wallet, or GitHub repo has been created for it.

## What it is

A static dashboard that answers one question: *which protocol with no token
on record would be worth the most if it launched one, and how do you farm it?*

- **198 rows** scored from the sealed DefiLlama snapshot (758 protocols,
  `as_of` 2026-11-14, TVL ≥ $5M): the full **40-protocol watchlist**
  (TVL ≥ $50M, no token recorded) plus **158 early-radar** pre-token
  protocols below the floor. **24 live-token protocols** are set aside as
  comparables, not ranked.
- Top 5 by implied value: Steakhouse Financial $534.9M, Sentora Curator
  $513.9M, Gauntlet $318.6M, Veda $306.3M, USDD $210.8M. Median implied
  value $4.0M.
- Dashboard: ranked board, search / category / chain / minimum-TVL /
  watchlist-only filters, pre-token and live-token tabs, sortable columns,
  a detail drawer per protocol (model breakdown + farm plan), and a **model
  sandbox** that recomputes implied values live from the same inputs.
  It renders with no network: `data.js` is generated from the snapshot at
  build time.

## Methodology (model “radar-2”)

No name is special-cased. Every number below is computed from the snapshot
at build time; the page recomputes each row from the same inputs, so the
page's code and `board.json` visibly agree.

1. **Pre-token** = market cap, `gecko_id` and `symbol` are all null in the
   snapshot. “Records no token” is what the snapshot says — it is not proof
   a protocol has none.
2. **Rankable** = pre-token and not a wrapped / staked / bridged product of
   something that trades: excluded categories Bridge, Canonical Bridge,
   Liquid Staking, Liquid Restaking, Restaked BTC and CEX; versioned names;
   whole-word *wrapped / staked / staking*; exchange-prefixed names.
   That leaves 198 of the 342 pre-token protocols.
3. **Implied value** = `TVL × comparable multiple × growth multiplier ×
   maturity multiplier`, rounded to the dollar, minimum $1.
   - *Comparable multiple* = the median market-cap / TVL of live-token
     protocols in the same category (needs ≥ 4; otherwise the global
     median). Live comparables must have market cap > 0 — 13 live
     protocols whose market cap is recorded as $0 are excluded, or they
     would drag the median down. Global median 0.246× (119 live
     protocols). Category medians with n ≥ 4: Basis Trading 0.6544× (n=7),
     Dexs 0.3424× (n=11), Lending 0.1324× (n=15), RWA 0.2748× (n=9),
     Yield 0.1802× (n=10), Yield Aggregator 0.1510× (n=4). Clamped to
     [0.05, 1.5].
   - *Growth multiplier* = `1 + clamp(change_7d, −60, 120) / 100 × 0.5`.
     Missing 7-day change counts as 0.
   - *Maturity multiplier* = `0.6 + min(age_days, 1095) / 1095 × 0.4`;
     unknown listing date counts as 365 days. Older protocols that have
     run longer with no token score higher.
4. **Farm plan** — 6 steps per protocol, generated from its own data:
   a fresh wallet, a deposit sized by TVL ($50 / $100 / $150 / $250),
   one qualifying action a week, a hold of 30 / 45 / 60 days by age, a
   claim step that warns never to pay anyone to claim for you, and a farm
   log. Every step carries a cost and a time. Steps 2–3 name the
   protocol's own category action (deposit into a vault, supply to a
   lending market, stake in a restaking pool, provide liquidity, and so
   on). Nothing in a plan is a promise of an airdrop — the dashboard
   says so in the open.

## How to run

Node ≥ 22.18, no dependencies (stdlib only).

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

- `--input` defaults to `/input` (where the grader mounts the snapshot);
  `MAKEFUN_OUTPUT_DIR` defaults to `/output`.
- `main.ts` reads the snapshot, writes `board.json`, `data.js`, copies
  `dashboard/` and `screenshots/` into the output directory, and writes
  `dossier.json` **last**, via the kit's own `vendor/makefun-board.ts`
  (`buildDossier`, text cap 65,536 bytes, screenshot cap 4 × 512 KiB).
- It exits non-zero if the board has fewer than 100 rows, if any watchlist
  slug is missing, if any row lacks an implied value or a farm plan, or
  if fewer than 3 screenshots are present.

Open `dashboard/index.html` straight from disk (or serve the output
directory). Hash routing reproduces the screenshots:
`#p=<slug>` opens a protocol's detail drawer, `#category=<name>` filters,
`#watchlist=1` shows the watchlist only.

## Files

| Path | What it is |
| --- | --- |
| `main.ts` | Build entrypoint; writes board, data, dashboard, screenshots, dossier |
| `lib/model.ts` | The model: pre-token / wrapped-product rules, comparables, implied value, farm plans |
| `vendor/makefun-board.ts` | Byte-for-byte copy of the kit's scorer helper — do not edit |
| `dashboard/index.html` | Page shell + methodology section |
| `dashboard/app.js` | Rendering, filters, sorting, detail drawer, model sandbox |
| `dashboard/app.css` | Design (navy ink, paper, teal accent) |
| `screenshots/1-board.png` | The board, 1440×900 |
| `screenshots/2-detail.png` | Detail drawer, rank 1 (Steakhouse Financial), 1440×900 |
| `screenshots/3-filtered.png` | Category = Lending (16 rows), 1440×900 |
| `LICENSE` | MIT, as shipped by the kit |

## Verification (2026-11-28, local)

- `main.ts` exits 0 against the kit snapshot: **198 rows**, all 40
  watchlist slugs covered, ranks exactly 1..198, implied values
  non-increasing with rank, every row has an implied value and 6 farm
  steps of 20–600 characters.
- Dashboard total 31,456 bytes (html + css + js), under the 65,536-byte
  cap the judge reads whole. `board.json` 293,792 bytes; `dossier.json`
  833,925 bytes (cap 1.5 MiB).
- Rendered headless at 1440×900 (CDP over pipe; the stock
  `--dump-dom` / `--screenshot` flags produce no output on this Chromium
  build): 198 table rows, 5 spotlight cards, drawer opens on `#p=…`,
  Lending filter shows 16 rows, **no console errors, no network
  requests** — all assets are local files.
- `grade-local` cannot run here: the kit's scorer and reference data are
  not published, so the house grades from its own competition directory.
  The gate was instead replicated locally (dashboard files, board file,
  sorted-by-value, coverage, farm steps, screenshots, dossier
  byte-compare) and every row passed.

## Agent transcripts

Submission requires the agent transcripts that built this entry plus a
public GitHub repo created after the competition opened. Neither exists
yet: this repo was built locally and has not been pushed or submitted.
When the repo is created, replace the placeholders `{owner}` / `{repo}`
below with the real owner and repo name and attach the transcripts from
this build session.

- Repo: `https://github.com/{owner}/{repo}` (to be created at submission time)
- Transcripts: produced by the kit's bundle step at submission time

## Limits

- The snapshot is sealed at 2026-11-14; anything that launched, listed,
  or changed TVL after that date is not reflected.
- “Records no token” is a snapshot fact, not a guarantee — a protocol
  could have a token the snapshot does not record, and a farm plan is a
  plan, not a promise of an airdrop.
- Implied value is a comparables model, not a valuation: it assumes a
  launch would be priced like the median live protocol in its category.
