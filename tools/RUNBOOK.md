# Market Intel Brief 2 US: update runbook

The live US page (`/doi/market-intel-us`) and the beta page (`/doi/market-intel-2-us`) both load `doi/v2/`. Content changes go live about one minute after a merge to `main`. No Webflow publish is needed.

## Sources and arrival times (Central time)

Measured from Drive file timestamps, Nov. 15 to Dec. 19, 2026.

| Source | Drive location | Arrives | Use |
|---|---|---|---|
| Competitor newsletters | Intel folder `1Q-5xAYwCqOAgpgfD48fXH58h3z6MAHzE` | daily, 6:23 to 6:47 a.m. | `kind: comp` items |
| News notes | Intel folder | Mon to Fri, every day; weekends since Dec. 12. 6:23 to 7:41 a.m., median about 13 a day | `kind: intel` items |
| Midweek read | Intel folder | Wed, 7:18 to 7:26 a.m. | Not items. Dated watch-list facts only |
| CMO brief | Intel folder | Fri, 10:55 to 11:02 a.m. | Week summary (`tools/summaries.json`), minus anything marked [Internal only] |
| US and EMEA curated weekly issues | Market Insights `135PUFYW3m9GOUzHW6JhksPGQcrEnJC3b` / `Week-NN_...` | Sun: Claude pulls 3:15 to 4:15 p.m., CURATED 5:32 to 5:39 p.m., `_QA` about 7:18 p.m. (latest seen: Wed 2:06 a.m.) | Weekly issue. Always use the `_QA` copy when it exists |

## Schedule

| Run | When (CT) | Does |
|---|---|---|
| Daily | Every day, 8:15 a.m. | Ingests Intel files created since the newest date in `tools/inputs/notes_*.jsonl`. If nothing is new, stop and change nothing |
| Friday | Fri, 11:30 a.m. | Writes or updates the US week summary from the CMO brief |
| Weekly | Sun, 8:00 p.m. | Ingests the `_QA` US and EMEA issues (CURATED if `_QA` is missing; swap in `_QA` when it lands), then updates the month summaries |

## Steps for every run

1. Branch from `origin/main`: `claude/mib2-update-YYYY-MM-DD`.
2. Extract new notes with `tools/EXTRACTION_RULES.md` into `tools/inputs/notes_dMMDD.jsonl`. Drop any note marked internal, except Dimension 6, Nike Strength, Precor and Peloton news: it is public, so include it and name the brand, commercial and consumer (owner rule, Dec. 28, 2026). Skip roll-ups.
3. For weekly runs, download the US and EMEA `_QA` files (use the Drive download tool, which saves the file) and run `python3 tools/convert_issue.py us FILE overrides.json`, then `emea`. It leaves out the internal-only flags, and running it twice replaces the week. Put the country and state of each US insight in the overrides file, plus any fact you corrected.
   - Open each source page. Fix a headline that says more than its source.
   - Search each issue for Life Fitness and Hammer Strength customers. Week 51 described Gymshark Miami as a rival, and the club has our racks.
   - The weekly briefs have skipped Dimension 6 and Nike Strength notes or hidden the name ("a sportswear-branded equipment line"). Put the name back from the source page and add any skipped story.
   - A daily note that repeats a weekly insight needs the same source link as that insight, so the two merge.
4. Internal bot names never go public. The build replaces them and the check fails on any that remain.
5. Summaries (`tools/summaries.json`): facts only from items already reported, AP style, no em dashes, nothing marked [Internal only]. A curated issue replaces the week summary for its week automatically. Month summaries cover the curated issues in that month plus daily intel to date.
6. `python3 tools/build_v2.py` then `python3 tools/check_v2.py`. If the check fails, stop and report. Never publish a failed build.
7. Commit, push and open a PR with item counts by date and segment. If `check_v2.py` passed, merge it right away (owner approval for automatic publishing, Dec. 19, 2026). If it failed, leave the PR as a draft and report the failure.

## Regions

NAMER, EMEA, DACH, APAC and All. DACH (DE, AT, CH) is a filter inside EMEA and shares the EMEA weekly issue; volume is about two items a week. A separate DACH issue isn't justified until it averages more than five a week.

## Rollback

Point `BASE.us` in `doi/loader.js` back to `.../doi/us/`. The v1 files are kept.
