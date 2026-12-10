# Polls source and operations

Norstat Eesti AS conducts the survey for MTÜ Ühiskonnauuringute Instituut.
[Reitingud.ee](https://reitingud.ee/reitingud/) publishes the methodology and
national weekly and four-week results. Its public front end uses a
[compact JSON feed](https://kiir.kusitlus.com/_datasets_public/rk-ratings/ratings-compact.json).
The supplied November 18, 2026 capture records gzip, ETag and Last-Modified.
The handoff identifies the [publisher decoder inspected as text](https://rk.kusitlus.com/_app/immutable/chunks/zL1TjGn9.js).
The feed is an implementation detail of the public website. Confirm permission
to redistribute the normalized historical series and any attribution conditions
with the publisher before merging or publishing. Public access alone establishes
neither a redistribution license nor an API contract.

## Data and display

The importer supports compact v3 and validates the national references in
`r`, the `w1` and `w4` axes in `a`, category indexes into `p`, the ordered
sample labels in `s`, and the five fields and row lengths in each block
`b`. It checks demographic references and dimensions at the source boundary.
Only the two national blocks enter the app. For dates, explicit source periods
take precedence. A legacy weekly row without a start uses the previous weekly
end plus one day, or its own end for the first row. A legacy four-week row uses
the first component's resolved weekly start. The normalized output records
whether a start was inferred.

`data/poll-parties.json` is the curated contract for IDs, display names, aliases,
colors and grouping. The ranked named categories are Center, Isamaa, SDE, EKRE,
Reform, Eesti 200, Parempoolsed and Greens. Other sums each of these source
categories once:

- Eesti Vabaduspartei - Põllumeeste kogu
- Eestimaa Ühendatud Vasakpartei
- Muu erakond
- Elurikkuse erakond
- Eesti Vabaerakond
- Eesti Iseseisvuspartei
- Üksikkandidaadi poolt
- Mihhail Stalnuhhin
- Eesti Rahvuslased ja Konservatiivid (ERK)
- Erakond KOOS
- Vabaerakond Aru Pähe
- Eesti Rahvusliberaalid - Vabaerakond

Other is unavailable when any component is missing. An unknown category or a
missing expected category blocks a proposal pending review. Party aliases use
Unicode NFC, collapsed whitespace and case folding before exact lookup. Party
metadata is embedded in the same served snapshot as observations so both
surfaces render a consistent version.

Normalized schema 1 stores scaled integer percentage values (divide by `scale`),
`null` for missing values, source `Mittevalija` separately, and sample counts
`total`, `voters`, `effectiveTotal` and `effectiveVoters`. The app displays the
first two counts and uses the publisher's `voters` distribution. The four-week
series comes from the publisher's aggregate block. Totals can deviate by up to
half one source precision unit per available category. A partial historical
wave can be below the lower bound. The latest wave needs every expected
category, including explicit zeroes, and values are never renormalized.

`source.sha256` hashes the decompressed response bytes. `source.retrievedAt`
records the acquisition time. HTTP validators are for conditional requests.
`published` belongs to an individual observation and is populated only after
separate verification. The importer carries forward verified publication dates
when the wave and fieldwork match. The date shown on the page is the publication
date when known, otherwise the source snapshot retrieval date.

### Seed cross-check

The November 18 handoff supplied 395 weekly and 392 four-week waves. Both archive
hashes, gzip round-trip and both independently decoded latest observations
matched. For the 19 October–15 November aggregate the decoded table reads Center
25.3%, Isamaa 21.9%, SDE 17.5%, EKRE 12.6%, Reform 12.3%, Parempoolsed 5.8%,
Eesti 200 1.0%, Greens 0.8% and Other 2.8%. Weekly wave 395 covers 9–15 November.

The [November 18 Reitingud.ee release](https://reitingud.ee/uudised/keskerakond-juhib-reitingutabelit-isamaa-edestab-kindlalt-sotsiaaldemokraate/)
matches all nine displayed rows in both the latest and previous columns. Its
fieldwork and total sample of 4,000 match the aggregate. The release's Other
values are 2.8% and 2.7% respectively, compared with 0.3% and 0.2% for the single
`Muu erakond` category. The [November 11 Reitingud.ee release](https://reitingud.ee/uudised/keskerakond-kasvatas-edu-isamaa-ees/)
also matches all nine rows in the previous aggregate (12 October–8 November).

### Seat projection

`src/lib/seats.js` turns the selected wave into 101 seats. Every named party
with at least 5% competes; Other never wins seats. Seats go one at a time to the
highest quotient `share / k^0.9`, where k counts the seats a party already holds
plus one. This modified d'Hondt rule is the one used in Estonia's nationwide
compensation stage. It is checked here against Panoptikum's output, not yet
against the statute text. On the 2,000 Norstat simulations in Panoptikum's
`forecast.json` (generated 21 November 2026) it reproduced 1,980 allocations
exactly. The other 20 differed by one seat because Panoptikum publishes rounded
shares. Plain d'Hondt reproduced 37.

The ranges come from 2,000 redraws of the poll. Each redraw is a Dirichlet
sample sized to the wave's `effectiveVoters`. The redraws are seeded from the
series and wave, so a given wave always shows the same figures. They measure
sampling error only. House effects, late swing and turnout are excluded, as are
the district stage and the national list's closed-list order. The panel
therefore says it is not a forecast.

## Refresh and offline behavior

Polls loads the app's own `data/polls.json` when opened or retried. The loader
times out after five seconds and only saves a structurally valid, non-rollback
snapshot. The shared service worker precaches the interface and leaves requests
for polling JSON to its network-first loader. Both apps reuse the same saved
snapshot. If the network or response fails, the app labels the saved copy.
First-time offline use displays a message and retry. The fieldwork end determines
the overdue notice after 14 days (`OVERDUE_DAYS` in `src/lib/polls.js`).
A new check leaves the original retrieval time on unchanged published content.

## Update and review

The **Weekly polling data** workflow checks every Wednesday at 09:00 Tallinn local time.
For a manual check, choose **Run workflow** on `main`. The default **dry_run**
validates and tests with read-only permissions. Clear it to use the scheduled
workflow behavior, including automatic merge for eligible updates.

After validation and testing, the workflow opens or updates the
`automation/polls-data` PR. The polling App merges it after the required
**Usability Contract (full suite)** succeeds if the PR changes only
`data/polls.json` and the validation report has no historical corrections or
review flags. The merge requires the exact PR commit validated by the
workflow. If the PR or tested main revision changes, or the check fails or
takes too long, consult the workflow summary and review the PR manually.

A no-write local rehearsal using capture files:

```sh
stage=$(mktemp -d)
python3 scripts/fetch_polls.py --baseline data/polls.json \
  --input /path/to/ratings-compact.json \
  --capture-metadata /path/to/response-metadata.json \
  --output "$stage/polls.json" --report "$stage/report.json"
python3 scripts/polls_update_summary.py "$stage/report.json"
npm test
```

Omit both capture flags to exercise live GET and conditional requests. Live
access from the workspace returned a proxy 403. The GitHub-hosted runner's
reachability and the scheduled trigger remain unverified. If GitHub cannot
reach the feed, use an authorized capture and submit the locally validated
file through a human-reviewed PR.

Check the run summary and source release before reviewing the data diff. Verify
fieldwork, sample counts, totals and scope. Look at listed historical
corrections and flags for new-wave movements of at least 10 pp weekly or 5 pp
in the aggregate. Check the provider for explanations of large movements.
For corrections, inspect changed dates, samples and values with the original
release. If the source withdraws an unmerged update, close the stale data PR
after checking the current release. An unchanged normalized feed creates no
timestamp-only update. Missing releases leave the published snapshot in place.
A validation failure stops the workflow and gives the reason in its summary.

For a schema change or unfamiliar category, compare with the publisher's
decoder as text, update the mapping or adapter in a separate reviewed PR, keep
all historical observations or document the source correction, and rerun both
the local import and full suite. To stop checks, disable **Weekly polling
data** in Actions. To roll back a released dataset, submit a reviewed revert.
A deliberate rollback requires a polling cache generation change in both
`src/polls-data.js` and `service-worker.js` and a worker version bump so installed
clients accept the older curated snapshot. Verify both installed apps after
rollout.

### GitHub App setup

Before enabling proposals with this workflow, install a dedicated GitHub App on
`igorljapin/riigikogu-mobile` with Contents and Pull requests set to read/write.
Leave webhooks disabled and keep the App outside the main ruleset bypass list.
In repository Settings → Secrets and variables → Actions, set the variable
`POLLS_APP_CLIENT_ID` to the App’s client ID and the secret
`POLLS_APP_PRIVATE_KEY` to its full PEM private key. Only the proposal job mints
a short-lived installation token, scoped to this repository. Dry runs and
unchanged feeds do not exercise these credentials.

On the first changed feed, check that the App opens the data PR and the
required **Usability Contract (full suite)** starts on its head. If a later
change arrives before merge, the App updates the same PR and a fresh check
should start. A matching candidate reuses the PR without another push.
For routine updates, check that the workflow summary confirms the merge and
Pages deploys from `main` at the repository root. Flagged updates stay open for
maintainer review.

An open PR from the old github-actions bot, or unmerged commits from that
identity, will fail the ownership check. Review and resolve that branch
before retrying. A legacy branch already merged into main can be reused.
