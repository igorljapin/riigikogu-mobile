# The Usability Contract

> **What this is.** The list of things this app must always do, and the
> executable suite that proves it still does them. Phase 2 of
> `ARCHITECTURE_PLAN.md`.
>
> **Why it exists.** A redesign of this app has already failed once — commit
> `4dae72b "Restore original app from before the redesign"` — because design,
> data and logic are fused into one minified bundle, and nothing could tell
> anyone what had broken until a human noticed. This document plus
> `tests/` is that missing signal. From here on, *green suite* is the
> definition of "the app still works."
>
> **The rule.** Never merge a red suite. Not "usually", not "unless it's
> unrelated". That single rule is what makes every later phase — including a
> full rewrite of the UI in Phase 4 — safe.

| | |
|---|---|
| Written against | `index.html` @ `006467d`, the shipped minified bundle |
| Now enforced against | the Phase-4 rebuild — plain HTML + CSS + ES modules |
| Reference behaviour | `BEHAVIOR_SNAPSHOT.md` (Phase 0, measured not assumed) |
| Runner | Playwright 1.62 + Chromium, viewport 390×844 |
| Run it | `npm test` |
| CI | `.github/workflows/usability-tests.yml`, on every PR to `main` |

> **Phase 4 (2026-08-12): Tier 2 is live.** The rebuild supplies both halves Tier
> 2 was waiting on — `data-testid` hooks and runtime loading of `data/*.json` —
> so `tests/tier2/` is no longer skipped. Two Tier-1 assertions changed with it,
> because the *contract* changed and not just the markup; both are called out
> inline below and in §8.

> **Redesign amendment (2026-08-17): the contract moved first, on purpose.**
> This document was amended **before** any redesign code was written, so the
> implementation has a fixed target instead of a moving one. The changes are
> owner-approved and listed in §9; the new and changed testids are in §3.
> Everything not listed in §9 is unchanged and must stay green **as it is** —
> in particular the redesign does not touch `data/`, `src/data.js` or
> `src/lib/`, and no seat count may be hardcoded anywhere.
>
> **Three things the redesign proposed and the owner declined or altered.**
> Recorded here because a future session reading the design bundle will
> otherwise "fix" the app back towards it:
>
> | Design proposed | Decision |
> |---|---|
> | Rename the Parliament tab to **Standing**, calculator tab id to `majority` | **Declined.** Tab names and ids stay `Parliament` / `Members` / `Calculator`. |
> | **Initials circles** in member rows; photos only on the profile | **Altered.** Rows show the MP photo, with the initials circle as the fallback when it is absent or fails to load (see 3.9). |
> | Header kicker reading `UPDATED 12 AUG 2026` | **Declined as written.** That date is a literal in the prototype. The label renders from `meta.updatedAt` — already required by 2.10. |

---

## 1. The features that must survive any change

Each row is a promise to the user. The right-hand column is where that promise
is enforced; a feature with no test in this table is not protected, and adding
one is part of the work that introduces it.

### Shell and navigation

| # | Must always be true | Enforced by |
|---|---|---|
| 1.1 | The page is titled `XV Riigikogu Dashboard` and the header names the parliament and its 101 members | `tier1/shell.spec.js` |
| 1.2 | Four tabs exist in order and are reachable: **Parliament**, **Members**, **Calculator**, **Polls** | `tier1/shell.spec.js` |
| 1.3 | Each tab shows its own content and hides the others | `tier1/shell.spec.js` |
| 1.4 | Loading the app and visiting every tab raises no uncaught JavaScript error | `tier1/shell.spec.js` |

### Parliament tab

| # | Must always be true | Enforced by |
|---|---|---|
| 2.1 | A coalition section and an opposition section are both shown, with the majority threshold stated | `tier1/parliament.spec.js` |
| 2.2 | The bloc totals account for all 101 seats — no seat is invented or lost — **however many blocs there are** | `tier1/parliament.spec.js` |
| 2.3 | The party chips sum to the section headings that contain them, and to 101 overall | `tier1/parliament.spec.js` |
| 2.4 | Every party is shown as a labelled, clickable chip carrying its seat count | `tier1/parliament.spec.js` |
| 2.5 | Tapping a party opens a member list whose stated size equals the chip's number — **as a full-screen overlay** (was a bottom sheet; §9) | `tier1/parliament.spec.js` |
| 2.6 | The Board of the Riigikogu shows three officers, each opening that MP's profile | `tier1/parliament.spec.js` |
| 2.7 | Party colours are the canonical ones in `data/parties.json` | `tier2/parliament-data.spec.js` |
| 2.8 | Headline numbers are **voting-bloc** counts, never registered counts | `tier2/parliament-data.spec.js` |
| 2.9 | Unaligned MPs are a visible third bucket, never folded into a bloc | `tier2/parliament-data.spec.js` |
| 2.10 | The staleness label is rendered from `meta.updatedAt`, never hand-typed | `tier2/parliament-data.spec.js` |
| 2.11 | **New.** The seat chart shows the three blocs in proportion, its segments sum to 101, and each segment's width matches its bloc's share | `tier2/parliament-data.spec.js` |
| 2.12 | **New.** The chart carries a majority marker positioned from `meta.simpleMajority`, not from a literal | `tier2/parliament-data.spec.js` |
| 2.13 | **New.** The chart legend states all three bloc totals, and they agree with the bloc headings (2.2) | `tier1/parliament.spec.js` |
| 2.14 | **New.** An MP opened from a party's member list can get back to that list — the profile carries a back control, and one opened from anywhere else does not | `tier1/parliament.spec.js` |

### Members tab

| # | Must always be true | Enforced by |
|---|---|---|
| 3.1 | All 101 MPs are listed, and the "All" filter chip agrees with the row count | `tier1/members.spec.js` |
| 3.2 | Every row carries a real, distinct MP name and a party label | `tier1/members.spec.js` |
| 3.3 | Search narrows the list to rows that genuinely match, and clearing it restores all 101 | `tier1/members.spec.js` |
| 3.4 | A search with no matches empties the list without breaking the app | `tier1/members.spec.js` |
| 3.5 | Every filter yields exactly the number of rows its own label promises — **now including the Coalition, Opposition and Unaligned segments** (§9) | `tier1/members.spec.js` |
| 3.6 | Tapping an MP opens a popup containing an external `riigikogu.ee` profile link | `tier1/members.spec.js` |
| 3.7 | Profile URLs, portraits and committee lists match `data/mps.json` — the portrait being the `photo` file, not the upstream `photoUrl` | `tier2/roster-data.spec.js` |
| 3.8 | MPs assigned to another voting bloc show its party and their party history, including a documented announcement during a transition. Unaligned MPs are labelled unaligned | `tier2/roster-data.spec.js` |
| 3.9 | **New.** Every row carries an avatar: the MP's portrait — `assets/mps/<uuid>.webp`, the file `mps.json` names in `photo` — and their initials on the party colour behind it, which is what shows for a member with no portrait. The rows on the first screen must reach the portrait, offline included (§4, §9) | `tier1/members.spec.js`, `tier2/roster-data.spec.js` |
| 3.10 | **New.** Filtering is single-select: choosing one filter clears the others, and there is always exactly one active | `tier1/members.spec.js` |

### Calculator

This is the part of the app that answers a question people act on — *will this
pass?* — so it gets the most coverage.

| # | Must always be true | Enforced by |
|---|---|---|
| 4.1 | Empty state reads `0 / 101` with no majority | `tier1/calculator.spec.js` |
| 4.2 | The party rows account for all 101 seats | `tier1/calculator.spec.js` |
| 4.3 | Selecting a party adds **exactly** the seat count that party displays | `tier1/calculator.spec.js` |
| 4.4 | Deselecting removes exactly what it added; selecting everything gives 101 | `tier1/calculator.spec.js` |
| 4.5 | The Coalition and Opposition presets each total the sum of the rows they select | `tier1/calculator.spec.js` |
| 4.6 | Coalition + Opposition together cover every **aligned** seat, none twice | `tier1/calculator.spec.js` |
| 4.7 | **The 51 badge is inactive at 50 and active at 51**, and the verdict flips with it | `tier1/calculator.spec.js` |
| 4.8 | **The 68 badge is inactive at 67 and active at 68** | `tier1/calculator.spec.js` |
| 4.9 | A threshold above the current selection stays inactive | `tier1/calculator.spec.js` |
| 4.10 | Adding one individual MP adds exactly one seat | `tier1/calculator.spec.js` |
| 4.11 | Excluding one individual MP removes exactly one seat, reflected in that party's row | `tier1/calculator.spec.js` |
| 4.12 | Reset clears the selection **and** the individual adjustments | `tier1/calculator.spec.js` |
| 4.13 | The calculator uses voting-bloc counts, and unaligned MPs belong to no preset | `tier2/roster-data.spec.js` |
| 4.14 | The threshold badges read their values from `meta.json`, not from literals | `tier2/roster-data.spec.js` |
| 4.15 | **New.** Every individual add or exclude appears as a named adjustment row identifying the MP, and its **Undo** control reverses exactly that one adjustment | `tier1/calculator.spec.js` |
| 4.16 | **New.** The picker offers only eligible MPs — to add, those in unselected parties; to exclude, those in selected parties — and an MP leaves the pool once adjusted | `tier1/calculator.spec.js` |
| 4.17 | **New.** The seat total's progress fill is proportional to `total / meta.totalSeats`, and the verdict states the shortfall to `meta.simpleMajority` when it is not met | `tier2/roster-data.spec.js` |

### PWA

| # | Must always be true | Enforced by |
|---|---|---|
| 5.1 | The service worker registers without error | `pwa/offline.spec.js` |
| 5.2 | The precache entries resolve under the path the app is served from, and cover `data/*.json` | `pwa/offline.spec.js` |
| 5.3 | `manifest.json` `start_url` and `scope` match the deployment path | `pwa/offline.spec.js` |
| 5.4 | The app renders after going offline | `pwa/offline.spec.js` |
| 5.5 | The calculator works offline, from cached data | `pwa/offline.spec.js` |
| 5.6 | **New.** Every icon either manifest declares exists at the size it claims, the maskable icon is its own asset rather than the rounded one reused, the iOS tiles carry no alpha channel, and the precache list and the manifests name the same files | `unit/icons.test.mjs` |
| 5.7 | **New (Aug 2026).** MP portraits are drawn offline, from the cache | `pwa/offline.spec.js` |
| 5.8 | **New (Aug 2026).** Every MP names a portrait keyed by their own uuid; every named portrait is a WebP on disk of a plausible size; `assets/mps/`, `data/mps.json` and the precache list name exactly the same set | `unit/photos.test.mjs` |

---

## 2. How the suite is built, and why it can outlive a rewrite

```
tests/
  helpers/app.js              shared text/role selectors and readouts
  tier1/  shell · parliament · members · calculator     ← green now, green forever
  tier2/  parliament-data · roster-data                 ← live since Phase 4
  pwa/    offline                                       ← live since Phase 6
```

### Tier 1 — behaviour core

Runs against the **current minified bundle** and must keep running against the
Phase-4 rebuild without modification. Two design rules make that possible:

**Text and role selectors only.** The shipped bundle has no `data-testid` and no
ARIA beyond the implicit roles, so Tier 1 addresses the app the way a user does:
by the label on the button. It also means a Phase-4 rewrite that keeps the
labels keeps the tests.

*(One documented exception: an overlay has no user-visible handle of its own to
scope to. It is isolated in one function, `modal()`. Against the bundle that
meant a raw Tailwind class (`div.fixed.inset-0`); since Phase 4 it is
`[data-overlay]`, the marker every overlay carries alongside its own testid.
Still the only structural coupling in Tier 1 — but now part of the contract
below rather than a detail borrowed from a stylesheet.)*

**Self-consistency, not fixtures.** No Tier-1 test hardcodes today's roster.
They compare numbers the app renders against other numbers the app renders:

- "selecting Reform adds exactly the number written on the Reform row"
- "the party chips sum to the section heading above them"
- "the USA filter returns exactly the count printed on the USA chip"
- "the sheet for a party says it has as many members as the chip claimed"

The threshold tests go further: they *derive* a route to one seat below 51 (and
below 68) from whatever seat counts the app is currently displaying, via a
subset-sum over the party rows, then step over the line with a single individual
MP. So the boundary is tested exactly, on any data vintage — today's 50→51
happens to run through Reform + Isamaa, but nothing in the test knows that.

This matters because the data underneath is *expected* to change. The deployed
bundle shows coalition 52; `data/meta.json` already says 50, and it will move
again. A suite pinned to 52 would be a suite that has to be rewritten every time
the truth changes, which is a suite people learn to ignore.

### Tier 2 — data-driven

Cross-checks the DOM against `data/*.json` using `data-testid` selectors: party
colours, seat counts, the 101-row roster, profile and photo URLs, defector and
unaligned classification, and the calculator's use of voting-bloc counts.

**Live since Phase 4.** It could not run before: the shipped bundle had no
testids and performed no runtime data loading at all — no `fetch`, no reference
to `data/` (`ARCHITECTURE_PLAN.md` findings 1 and 2) — so comparing it against
`data/*.json` would have been comparing the app against data it never read. The
rebuild supplies both halves, and the specs were un-skipped in the same commit.

They had been written as the acceptance criteria for Phase 4, and they were used
that way: the rebuild is what had to change to make them pass, not the specs.
One exception, and it is mechanical rather than substantive — the committee
assertion moved from `toContainText` to the array form of `toHaveText`, because
`mp-committee` resolves to one pill per committee and Playwright's single-element
form throws strict-mode on that. The array form asserts strictly more: exactly
these committees, in `data/mps.json` order, and no extras.

### PWA

Live since Phase 6 — see §4. These are the only specs that allow service
workers; everything else blocks them, so a cached roster can never make a
data-driven assertion lie.

---

## 3. The `data-testid` contract

**This is the mechanism that makes future redesigns safe.** A redesign may
change any markup, any class, any layout, any colour — but it must keep these
attributes and keep the suite green. Phase 4 introduces them; every later change
inherits them.

Introduced in Phase 4 and shipping now. `<id>` is always a party id from
`parties.json`: `reform`, `e200`, `sde`, `ekre`, `isamaa`, `center`,
`independent`.

| Area | `data-testid` | Notes |
|---|---|---|
| Navigation | `tab-parliament`, `tab-members`, `tab-calculator`, `tab-polls` | |
| Shell | `data-updated` | rendered from `meta.updatedAt` — replaces the hand-typed "Jan 2026" |
| Parliament | `party-chip-<id>` | also carries `data-party-id` |
| | `bloc-total-coalition`, `bloc-total-opposition`, `bloc-total-unaligned` | the third one is new in Phase 4 |
| | `bloc-heading-coalition`, `-opposition`, `-unaligned` | the "Coalition (50 seats)" section headings |
| | `board-president`, `board-vice-president-1`, `board-vice-president-2` | each also carries `data-party-id` |
| | `party-sheet`, `party-sheet-member`, `party-sheet-close` | members carry `data-mp-uuid`. **Names kept deliberately** though the sheet is now a full-screen overlay — renaming them would churn every spec for a pure presentation change |
| | `seat-chart` **(new)** | carries `data-total` |
| | `seat-chart-segment-coalition`, `-opposition`, `-unaligned` **(new)** | each carries `data-seats` |
| | `seat-chart-marker` **(new)** | carries `data-threshold`, sourced from `meta.simpleMajority` |
| | `seat-chart-legend-coalition`, `-opposition`, `-unaligned` **(new)** | |
| Members | `mp-search`, `filter-all`, `filter-usa`, `filter-chairs` | |
| | `filter-coalition`, `filter-opposition`, `filter-unaligned` **(new)** | the bloc segmented control; all six filters carry `data-active="true\|false"` |
| | `mp-row` | one per MP, each carrying `data-mp-uuid` and `data-party-id` |
| | `mp-row-avatar` **(new)** | one per row; carries `data-avatar="photo\|initials"` so 3.9 is checkable either way |
| | `mp-count` **(new)** | the "101 members" line |
| | `mp-popup`, `mp-photo`, `mp-profile-link`, `mp-popup-close` | `mp-photo`'s `src` is the portrait `mps.json` names in `photo`, resolved against the app's base path — not the API's `photoUrl`, which nothing renders (§4) |
| | `mp-popup-back` **(new)** | present **only** when the profile was opened from the party sheet — it returns there (2.14). Icon-only, like `picker-back` |
| | `mp-party` (with `data-party-id`), `mp-bloc`, `mp-committee`, `mp-party-history` | `mp-committee` is one pill per committee |
| Calculator | `calc-total`, `calc-verdict` | |
| | `badge-threshold-51`, `-61`, `-68`, `-81` | each carries `data-met="true\|false"` |
| | `calc-party-row-<id>` | carries `data-selected="true\|false"` |
| | `preset-coalition`, `preset-opposition`, `preset-reset` | |
| | `calc-add-mps`, `calc-exclude-mps` | |
| | `modal-add-mps`, `modal-exclude-mps` | replaces Tier 1's one structural selector |
| | `modal-add-mps-close`, `modal-exclude-mps-close`, `picker-back` | picker chrome |
| | `picker-party` (with `data-party-id`), `picker-mp` (with `data-mp-uuid`) | the two picker steps |
| | `adjust-chip-add`, `adjust-chip-exclude` | one per individual adjustment, each carrying `data-mp-uuid`. **Behaviour change:** undo now lives on a dedicated child `adjust-undo` button rather than the whole chip being clickable (§9) |
| | `adjust-undo` **(new)** | one per adjustment row; carries `data-mp-uuid` |
| | `calc-fill` **(new)** | carries `data-seats` and `data-total` for 4.17 |
| Every overlay | `data-overlay` | in addition to its own testid — party sheet, MP popup, both pickers |

Two rules that go with the table, both load-bearing for the tests above:

- **An overlay is removed from the DOM when closed**, never merely hidden. That
  is what makes "the sheet closed" checkable, and it keeps exactly one `×`
  reachable at a time.
- **Icons are `aria-hidden`, and chrome buttons carry no text.** A decorative
  glyph that leaked into a button's accessible name would change what Tier 1's
  text selectors see; the picker's back arrow deliberately has an `aria-label`
  and no text content for the same reason.

---

## 4. The PWA specs: from `fixme` to enforced

Phase 2 wrote `tests/pwa/offline.spec.js` in full and marked every test
`test.fixme` — a bug report the runner would start enforcing the day the bug was
fixed, rather than a gap pretended away:

> `service-worker.js` precaches `/riigikogu-dashboard/…` while the site is
> served from `/riigikogu-mobile/`. Registration fails outright. The Phase-0
> capture recorded the console error:
> `SW failed: TypeError: Cannot read properties of undefined (reading 'scope')`,
> alongside a 404 for the service worker itself.
>
> — `BEHAVIOR_SNAPSHOT.md` §9 defect 1; `ARCHITECTURE_PLAN.md` finding 6

**Phase 6 fixed it and removed the markers. All five pass for real.** The worker
now precaches the Phase-4 layout — shell, every ES module, and the five
`data/*.json` files the app reads — with **relative** entries that resolve
against the worker's own URL, so one list is correct at `/riigikogu-mobile/` in
production and at `/` under the test server. Install is no longer allowed to
swallow a failed `addAll()`.

The specs were proven to have teeth the way Phase 2's were: reinstating the
`/riigikogu-dashboard/` paths turns 4 of the 5 red, including registration and
both offline tests.

**MP portraits work offline as of Aug 2026**, and are no longer the exception
this section used to record. They were `api.riigikogu.ee`'s — cross-origin,
which the worker leaves alone — until the hotlinking turned out not to work
online either: those URLs are keyed by a file record the CMS re-mints on every
re-publish, and on 2026-08-25, 66 of the 101 committed thirteen days earlier
answered `404`. The origin also rate-limits, answering `429` to the burst a
hundred-avatar roster paints, and sends no `Cache-Control` on the ones that
succeed.

So the portraits are the app's own files now: `scripts/fetch_mp_photos.mjs`
fetches each member's photo once, writes `assets/mps/<uuid>.webp` — keyed by the
member, whose uuid does not rotate — and adds it to the precache list. Same
origin, cached with everything else, ~600 KB for all 101. The initials remain
the fallback, for a member the API publishes no portrait for.

**Phase 3 PR C changed how 5.4 and 5.5 are enforced, and not what they say.**
They went offline with `context.setOffline(true)`, which a restarted service
worker does not inherit — so after the reload each of them does, the app was
quietly back on the network and the assertions would have held against an empty
precache list. They now run against a throwaway server the test closes
(`tests/helpers/pwa.js`). The list itself also grew: it covers the desktop
surface as of that PR, and `CACHE_NAME` is `riigikogu-mobile-v5`. See §10.11.

---

## 5. Running it

```bash
npm ci
npx playwright install chromium     # skip in this sandbox — Chromium 1194 is pre-installed
npm test                            # whole suite; starts its own static server
npm run test:tier1                  # behaviour core only
npm run test:report                 # open the HTML report after a run
```

The config starts `python3 -m http.server 8099` from the repo root itself and
waits for it — there is no build step and nothing to compile. Locally it points
Chromium at the sandbox's pre-installed `/opt/pw-browsers/chromium`; on CI it
uses the build `npx playwright install` fetches. Override with
`PLAYWRIGHT_CHROMIUM_EXECUTABLE`.

---

## 6. Proof that the suite has teeth

A test suite that cannot fail is worse than no suite, because it manufactures
confidence. Phase 2's acceptance criterion is therefore a deliberate sabotage
run, not just a green one.

The sabotage: a one-character-class change to the minified bundle's calculator,
turning the selection size into an off-by-one —

```js
u=s.size,c=u>=51            →   u=Math.max(0,s.size-1),c=u>=51
```

Results, all three runs on the same commit:

| Run | Command | Exit | Result |
|---|---|---|---|
| 1 — baseline | `npm run test:tier1` | 0 | **30 passed** |
| 2 — sabotaged calculator | `npm run test:tier1` | **1** | **10 failed**, 20 passed |
| 3 — restored | `npm run test:tier1` | 0 | **30 passed** |

The ten failures were exactly the calculator's arithmetic promises — 4.3–4.8,
4.9, 4.11 and 4.12 — including both threshold-boundary tests:

```
✘ the 51 (simple majority) badge flips exactly at the threshold
      Expected: 51   Received: 50
✘ the 68 (constitutional majority) badge flips exactly at the threshold
      Expected: 68   Received: 67
✘ Coalition and Opposition presets together cover every seat
      Expected: 101  Received: 99
```

The shell, members and parliament specs stayed green throughout, so the red
pointed at what actually broke instead of turning the whole board red.

Two calculator tests survived the sabotage, and it is worth being precise about
why rather than claiming total coverage: 4.1 (empty state) passes because
`Math.max(0, -1)` is still `0`, and 4.10 (adding one MP adds one seat) passes
because a constant offset cancels out of a delta. Both are caught by the tests
above; neither is a gap that lets a broken calculator ship.

After run 3 the bundle hashes to `ba061d24…cd1c` — the value
`BEHAVIOR_SNAPSHOT.md` records for production — confirming the sabotage left
nothing behind. Full output is in the Phase 2 pull request.

### Re-proved against the Phase-4 rebuild

A suite that had teeth against the old bundle has to be shown to still have them
against its replacement — otherwise "green" after a full rewrite means only that
the tests found nothing to hold on to. Two sabotages, one per tier, each
targeting the failure mode that tier exists to catch.

**Sabotage A — the same off-by-one, now in `src/lib/calculator.js`:**

```js
return selectedMpUuids(selection, roster).length;
  →   return Math.max(0, selectedMpUuids(selection, roster).length - 1);
```

`npm run test:tier1` → **10 failed, 20 passed** — the identical ten tests the
bundle's sabotage broke, including both threshold boundaries. Restored: 30
passed.

**Sabotage B — registered counts leaking into a voting-bloc display**, the
specific error `ARCHITECTURE_PLAN.md` §2 names as the biggest correctness risk
in the app. One line in `src/data.js`:

```js
votingBlocPartyId: canonical.get(mp.uuid)?.votingBlocPartyId ?? …
  →   votingBlocPartyId: mp.registeredPartyId,
```

Tier 1 stays **green** — every number is still self-consistent, the app is just
answering the wrong question. Tier 2 goes **7 failed, 12 passed**:

```
✘ every party chip shows its voting-bloc seat count, not the registered one
✘ the registered counts are NOT what the headline chips display
✘ tapping a party chip lists exactly that party voting bloc
✘ defectors show the party they vote with, and their party history
✘ each party row offers exactly its voting-bloc seat count
✘ the Coalition preset selects exactly the coalition bloc from alignment.json
✘ unaligned MPs belong to no preset
```

That split is the point of having two tiers. Tier 1 cannot catch B — a
consistently wrong app is still consistent — and Tier 2 is what stands between
this dashboard and quietly publishing Reform 36 as though it were the number
that decides a vote.

---

## 7. What to do when this suite goes red

1. **Do not merge.** Nothing about the change matters more than this.
2. Read which promise broke — the table in §1 maps every test to the user-facing
   behaviour it protects.
3. Fix the app. Changing the test is the right move only when the *contract*
   changed, which is a decision the repo owner makes, and it comes with an edit
   to §1 in the same PR.
4. A newly-added feature adds a row to §1 and a test in the same commit.

---

## 8. Contract changes, and why

Changing a test is only legitimate when the *promise* changed, not when the app
stopped keeping it (§7.3). Phase 4 changed two, both for the same reason: **the
parliament now has three buckets, not two.**

| # | Was | Is | Why |
|---|---|---|---|
| 2.2 | coalition + opposition == 101 | *every* bloc section sums to 101 | The nine MPs who left a group and joined no party have their own section. The promise — no seat invented or lost — is unchanged; only the assumption that there are exactly two blocs is gone. |
| 4.6 | Coalition preset + Opposition preset == 101 | == 101 − unaligned | No preset may claim an MP who has no whip. The bundle's Opposition preset did, silently crediting the opposition with nine votes (`BEHAVIOR_SNAPSHOT.md` §8.4). |

**Aug 2026 changed two more, both because the MP portraits stopped being someone
else's files.** They were hotlinked from `api.riigikogu.ee` at a URL keyed by a
file record the CMS re-mints on every re-publish: on 2026-08-25, 66 of the 101
committed on the 12th answered `404`, and the origin rate-limited the rest.
`scripts/fetch_mp_photos.mjs` now commits them as `assets/mps/<uuid>.webp` and
the app loads its own copies (§4).

| # | Was | Is | Why |
|---|---|---|---|
| 3.7 | the popup's photo `src` is `mps.json`'s `photoUrl` | it is the `photo` file, resolved against the app's base path | The promise is unchanged — a row shows *that MP's* portrait from the data, not a placeholder or the neighbour's. What changed is which field the data answers with; `photoUrl` stays as the record of where the file came from. |
| 3.9 | photo *or* initials, either legal for any row | the first screen's rows must reach the portrait; further down, either | The fallback existed because the photo often could not arrive. Now it can, and a first screen full of initials is a regression rather than a slow network. |

Both tests still read their numbers off the app rather than hardcoding today's
roster, so neither needs revisiting when the next defection lands. Nothing else
in §1 changed: every other promise the bundle kept, the rebuild keeps.

---

## 9. The 2026-08 redesign amendment

Source: a high-fidelity, three-tab redesign handoff written against this
codebase, shipped in Aug 2026. It reused the data model unchanged, so **no
promise about data, arithmetic or blocs moves here.** What follows is the
complete set of changes; anything not on this list is unchanged and must stay
green as it is.

> **This section is the record.** The handoff bundle it came from was deleted
> once the redesign shipped — it lives in git history and nowhere else, which is
> the point: a prototype kept alongside the app is a second source of truth, and
> its `data/*.json` copies were a 12 Aug snapshot that could be mistaken for the
> live `data/`. Read §9 for what the redesign decided; read the app for what it
> does.

The rule from §8 still governs: a test may change only because the *promise*
changed. Each row below states which.

### 9.1 Changed promises

| # | Was | Is | Why it is legitimate |
|---|---|---|---|
| 2.5 | Party members open in a **bottom sheet** | …in a **full-screen overlay** | Presentation only. The promise — tapping a party reveals its members, and the count matches the chip — is untouched. The `party-sheet*` testids keep their names so the change costs no test churn. |
| 3.5 | Filters are All / USA friendship / Chairs | …plus **Coalition, Opposition, Unaligned** segments | The filter set grew. The promise — every filter yields exactly the count its label claims — is unchanged and now covers six filters instead of three. |
| `adjust-chip-*` | The whole chip is the undo target | Undo is a dedicated **`adjust-undo`** button inside the row | The design replaces compact chips with named rows carrying an explicit control. The promise — one adjustment, reversible in one tap — is unchanged; only what you tap moves. |

### 9.2 Added promises

New surface, so new coverage. None of these relaxes anything.

| # | Promise |
|---|---|
| 2.11 | The seat chart's segments are proportional and sum to 101 |
| 2.12 | Its majority marker is positioned from `meta.simpleMajority` |
| 2.13 | Its legend agrees with the bloc headings |
| 3.9 | Every member row has an avatar — the member's portrait, or initials when they have none |
| 3.10 | Filtering is single-select, always exactly one active |
| 4.15 | Every individual adjustment is named and individually undoable |
| 4.16 | The picker offers only eligible MPs, and an adjusted MP leaves the pool |
| 4.17 | The calculator's fill is proportional and its verdict states the shortfall |

### 9.3 Explicitly declined

Recorded so a later session reading the design bundle does not "correct" the app
towards it:

| Design proposed | Decision | Consequence |
|---|---|---|
| Parliament tab renamed **Standing**; calculator tab id `majority` | **Declined** | 1.2 unchanged; `tab-parliament` / `tab-members` / `tab-calculator` keep their ids |
| **Initials only** in member rows, photos on the profile | **Altered** — photo first, initials as fallback | 3.9 as written. The fallback covered a gap that has since closed: portraits are the app's own files and work offline (§4), so what falls back is a member with no portrait |
| Header kicker `UPDATED 12 AUG 2026` | **Declined as a literal** | 2.10 already forbids it; the label renders from `meta.updatedAt` |
| The bundle's `data/*.json` copies (a 12 Aug snapshot) | **Not used** | The repo's live `data/` is authoritative; the monthly job has since moved it |

### 9.4 Out of scope for the redesign

Unchanged and not to be touched: `data/`, `src/data.js`, `src/lib/`, the seat
arithmetic, the three-bloc model, and every §1 promise not listed in 9.1–9.2.
No seat count, threshold or date may be hardcoded in a view — all of them come
from `data/*.json`, which is what 2.8, 2.10, 4.14 and 4.17 exist to enforce.

### 9.5 What shipped kept from the app, and what holds it there

Written when the redesign landed. 9.3 records what the *owner* declined; this
records where the **contract** declined, which is §7.3 working as intended: the
design bundle calls its copy final, and for each line below a promise in §1 was
older and won. Every one of them is load-bearing — change the copy and the named
test goes red, which is the signal, not the obstacle.

| Design bundle | Shipped | Held by |
|---|---|---|
| Placeholder `Search 101 members` | `Search MPs...` | 1.3, 3.3 |
| Preset `Clear` | `Reset` | 4.12 |
| Opener `Add individual MPs` | `Add Individual MPs` | 4.10, 4.16 |
| Hero shows the seat total alone | `0 / 101`, denominator set small | 4.1 |
| Verdict `Passes ordinary legislation` / `<n> short of 51` | `✓ Majority · passes ordinary legislation` / `✗ No majority · <n> short of 51` — one line carrying both | 4.1 states the verdict, 4.17 the shortfall |
| Calculator cards `0 of 38` | `0/38` | 4.3, 4.11 |
| One sorted party list on Standing | the same cards, under the three bloc headings | 2.1, 2.2, 2.3 |
| Section headings `Parties by voting bloc`, `Tap a party in or out` | `Parliament Floor`, `Select Parties` | 1.3, 2.1 |
| Member badge `Unaligned` for the non-affiliated | `Independent`, the `parties.json` short — the bloc chip beside it says Unaligned | 3.1–3.5 |
| Party card in `card` white, the figure in `text` | the seat count on a **party-colour** badge, first in reading order and last in the layout | 2.4, 2.7 |
| Overlay chrome: a chevron labelled `Back` | icon-only back arrow, and `×` to dismiss | §3 ("chrome buttons carry no text"), 2.5, 3.6 |
| `XV RIIGIKOGU · UPDATED 12 AUG 2026` inside the Standing view | the app header, styled as that kicker, rendering `meta.updatedAt` | 1.1, 2.10 — and `src/app.js` is not a file a design change may touch |
| New tab glyphs (hemicycle, two figures) | the existing glyphs at the design's size and stroke | the paths live in `src/dom.js`, outside the redesign layer |

Two additions the design does not draw, both there to keep a promise checkable:
the threshold marks carry a pill behind the label, because 4.7 and 4.8 compare a
met badge against an unmet one; and the seat chart states
`Majority threshold: 51 seats` below its legend, because 2.1 asks the screen to
say it in words.

---

## 10. The 2026 desktop surface

> **Contract first, same reason as §9.** A second view layer — a desktop
> surface reading the same `data/*.json` this contract already governs — has an
> approved Phase 1 design (Claude Design canvas, 1920×1080, light + dark) built
> on the mobile redesign's tokens. This section fixes its promises and
> `data-testid` table **before** Phase 3 writes a line of `src/views-desktop/`,
> exactly as PR #30 fixed the mobile redesign's contract before implementation.
>
> Handoff: `docs/desktop-2026/` — the six approved mockups, a clickable
> prototype (`prototype/riigikogu-desktop-standalone.html`, no server needed),
> `DESIGN_NOTES.md`, `INTERACTIONS.md`, the retiring `riigikogu-desktop` app's
> `BEHAVIOR_SNAPSHOT.md`, and `DESIGN_AND_MERGE_PLAN.md`, which governs all of
> it. That directory is deleted once the desktop surface ships — git history
> keeps it, same as the mobile handoff (§9's note).
>
> **Status: enforced, and the design has shipped.** Phase 3 PR A built the
> *behaviour* and the tests that hold it, over a scaffold stylesheet nobody was
> meant to mistake for a design; PR B replaced that scaffold with the approved
> artboards; PR C made it an installable app that works offline and taught the
> monthly job to ask for a seat. `desktop/index.html`, `src/views-desktop/` and
> `desktop.css` are the surface, and every "Enforced by" cell below names a test
> file that runs in `npm test` — the rows are protections now, not promises.
> §10.10 records what the design changed and the one spec it moved; §10.11 and
> §10.12 are PR C's own promises.
> Nothing in §1–§9 changed: the desktop surface is a new view over the unchanged
> DATA and LOGIC layers (10.5), and every existing mobile promise stays exactly
> as it is.
>
> The suite also depends on hooks the tables below do not name — a promise like
> D3.9 is about what two chips say and names neither of them. **§10.9 lists all
> of them**, and they bind exactly as the tables do: a redesign may move them,
> rename nothing.

### 10.1 Global — left rail

| # | Must always be true | Enforced by |
|---|---|---|
| D1.1 | Four destinations exist and are reachable: Parliament, Directory, Calculator, Polls | `tier1/desktop/shell.spec.js` |
| D1.2 | The active destination is the only one shown; switching away closes any open seat popup | `tier1/desktop/shell.spec.js` |
| D1.3 | Loading the app and visiting every destination raises no uncaught JavaScript error | `tier1/desktop/shell.spec.js` |

| Area | `data-testid` | Notes |
|---|---|---|
| Rail | `nav-parliament`, `nav-directory`, `nav-calculator`, `nav-polls` | |

### 10.2 Parliament view

| # | Must always be true | Enforced by |
|---|---|---|
| D2.1 | The 101-seat floor renders `data/seating.json` joined to the roster; every occupied seat resolves to a real MP and no seat is invented or lost | `tier2/desktop/seating-data.spec.js` |
| D2.2 | A seat is filled with the party the member **votes with**, never the party they are registered under (10.5) | `tier2/desktop/seating-data.spec.js` |
| D2.3 | A member whose registration differs from their voting bloc carries a defector marker in their *registered* party's colour; members with no such difference carry none | `tier2/desktop/seating-data.spec.js` |
| D2.4 | Hovering a seat shows that seat's tooltip only, from one shared tooltip node | `tier1/desktop/parliament.spec.js` |
| D2.5 | Clicking a seat opens that member's profile popup; the popup's close control dismisses it and the overlay is removed from the DOM, not merely hidden (§3's overlay rule) | `tier1/desktop/parliament.spec.js` |
| D2.6 | "Open full profile" navigates to the Directory with that member selected, and clears any active search, filter or party highlight | `tier1/desktop/parliament.spec.js` |
| D2.7 | Toggling a party (row or legend chip) highlights that party's seats on the floor; toggling is additive across parties and the two controls share one highlight state | `tier1/desktop/parliament.spec.js` |
| D2.8 | Clear removes every highlight, always occupies its space, and never reflows the party list when it appears or disappears | `tier1/desktop/parliament.spec.js` |
| D2.9 | Highlight state and the calculator's selection state are independent — neither view's state carries into the other | `tier1/desktop/parliament.spec.js` |
| D2.10 | The Board of the Riigikogu shows three officers, each navigating to that member's Directory profile | `tier1/desktop/parliament.spec.js` |

| Area | `data-testid` | Notes |
|---|---|---|
| Parliament | `seat-<mpUuid>` | one per occupied cell |
| | `seat-tooltip` | one shared node for the whole grid |
| | `seat-popup-close`, `seat-popup-open-profile` | |
| | `party-row-<partyId>`, `party-chip-<partyId>` | both toggle the same highlight state |
| | `party-highlight-clear` | |
| | `board-row-<mpUuid>` | ×3 |

### 10.3 MP directory

| # | Must always be true | Enforced by |
|---|---|---|
| D3.1 | All 101 MPs are listed and the result count agrees with the row count | `tier1/desktop/directory.spec.js` |
| D3.2 | Search filters by name, case-insensitive, and composes with the active bloc filter | `tier1/desktop/directory.spec.js` |
| D3.3 | A search with no matches shows the empty state quoting the query, without breaking the app | `tier1/desktop/directory.spec.js` |
| D3.4 | The bloc segmented control (All / Coalition / Opposition / Unaligned) is mutually exclusive | `tier1/desktop/directory.spec.js` |
| D3.5 | Chairs & officers and the USA friendship group filters each **replace** the bloc filter rather than composing with it | `tier1/desktop/directory.spec.js` |
| D3.6 | Selecting a member fills the profile pane and marks the row selected | `tier1/desktop/directory.spec.js` |
| D3.7 | "Open riigikogu.ee profile" is an external link, opens a new tab, and carries `rel="noopener"` | `tier1/desktop/directory.spec.js` |
| D3.8 | A note card appears for defectors (from `alignment.json`'s note) and for unaligned members who left a faction (from `leftFaction` / `leftFactionDate`), and is absent otherwise | `tier2/desktop/roster-data.spec.js` |
| D3.9 | An unaligned member's party chip reads **Non-affiliated**, never their former party; the bloc chip is coloured by bloc | `tier2/desktop/roster-data.spec.js` |
| D3.10 | The seat locator marks the selected member's own cell on a mini floor grid | `tier1/desktop/directory.spec.js` |

| Area | `data-testid` | Notes |
|---|---|---|
| Directory | `mp-search` | |
| | `filter-bloc-all`, `-coalition`, `-opposition`, `-unaligned` | |
| | `filter-chairs`, `filter-usa` | replace, not compose, with the bloc filter |
| | `mp-result-count` | |
| | `mp-row-<mpUuid>` | |
| | `mp-empty` | |
| | `mp-external-profile` | |
| | `mp-note` | present only per D3.8 |
| | `mp-seat-locator` | |

### 10.4 Coalition calculator

| # | Must always be true | Enforced by |
|---|---|---|
| D4.1 | Empty state totals 0 of 101 with no threshold met | `tier1/desktop/calculator.spec.js` |
| D4.2 | Selecting a party card adds exactly that party's member count as the base; deselecting removes exactly what it added | `tier1/desktop/calculator.spec.js` |
| D4.3 | Clicking a seat adds it to the count, or holds it out if its party is already selected | `tier1/desktop/calculator.spec.js` |
| D4.4 | The selection model is parties plus named adjustments, not 101 independent booleans — deselecting a party clears **only its own** adjustments | `tier1/desktop/calculator.spec.js` |
| D4.5 | The Coalition and Opposition presets each select every party in that bloc and reset all adjustments | `tier1/desktop/calculator.spec.js` |
| D4.6 | Clear empties the selection and every adjustment | `tier1/desktop/calculator.spec.js` |
| D4.7 | Each of the four threshold chips (51, 61, 68, 81) is inactive below its number and active at or above it | `tier1/desktop/calculator.spec.js` |
| D4.8 | The verdict line and the hint line track the current total: which threshold is next unmet, and the gap to it | `tier1/desktop/calculator.spec.js` |
| D4.9 | Every individual add or hold-out appears as a named adjustment row with a ±1 badge, and its Undo control reverses exactly that one adjustment | `tier1/desktop/calculator.spec.js` |
| D4.10 | The calculator uses voting-bloc counts; no unaligned MP belongs to either preset (10.5) | `tier2/desktop/roster-data.spec.js` |
| D4.11 | The four threshold values are read from `meta.json`, never hardcoded | `tier2/desktop/roster-data.spec.js` |

| Area | `data-testid` | Notes |
|---|---|---|
| Calculator | `calc-seat-<mpUuid>` | |
| | `calc-party-<partyId>` | |
| | `calc-preset-coalition`, `calc-preset-opposition`, `calc-clear` | |
| | `calc-total`, `calc-verdict`, `calc-hint` | |
| | `calc-threshold-51`, `-61`, `-68`, `-81` | each carries `data-met="true\|false"` |
| | `calc-adjustment-<mpUuid>`, `calc-adjustment-undo-<mpUuid>` | |
| | `calc-adjustments-empty` | |

### 10.5 Shared with the mobile contract, restated for clarity, not changed

The desktop surface reads the same `data/*.json` and reuses `src/lib/calculator.js`
and `src/lib/factions.js` untouched (Phase 3 scope, `DESIGN_AND_MERGE_PLAN.md`).
No promise about seat arithmetic is introduced here; these already govern both
surfaces and continue to:

- Headline and calculator numbers are **voting-bloc** counts, never registered
  counts (2.8, 4.13).
- Unaligned MPs are a visible third bucket, never folded into a bloc (2.9, D4.10).
- Party colours are the canonical ones in `data/parties.json`, and each party's
  `textColor` is content, identical in both themes — never a theme token (2.7).
- No seat count, threshold or date is hardcoded in a view; all of it comes from
  `data/*.json` (2.10, 4.14, D4.11).

### 10.6 New in the data layer

`data/seating.json`, keyed by MP uuid, is the one dataset the desktop surface
needs that mobile's `data/` does not already have — the 10×12 grid position of
each of the 101 seats, harvested from the retiring `riigikogu-desktop` app
(`BEHAVIOR_SNAPSHOT.md` §"Desktop-only features"). Phase 3 PR A added it, with
seat rules in `scripts/validate_data.py`, a "who writes what" entry in
`data/README.md` and `tests/python/test_seating.py` holding those rules to the
four ways the join can break. The copies under `docs/desktop-2026/` are the
Phase 0/1 draft and are not read by anything.

It is the second **curated** file, alongside `alignment.json`: no build script
writes it, because the API publishes no seat. That has one consequence a later
session will meet — a roster change needs a hand here, and the validator fails
on both halves of the join until it gets one. The rules are skipped, with a
warning, when the file is absent, so the monthly job keeps validating a staging
directory that holds only the files it generates. **PR C is that later session:
§10.12** — the job now classifies the gap and asks for the seat in its PR body
rather than failing on a file it may not write.

### 10.7 Explicitly declined or altered from the retiring desktop app

Recorded so a later session reading `riigikogu-desktop`'s `BEHAVIOR_SNAPSHOT.md`
does not "restore" behaviour the redesign deliberately dropped:

| Retiring app had | Desktop surface | Why |
|---|---|---|
| Party filter dims non-matching seats and shows one active filter at a time | Multi-select, additive party highlight (D2.7) | The redesign's highlight model replaces the single-party filter; matches the calculator's own selection treatment |
| No dark mode | Light and dark, sharing mobile's tokens | The desktop surface adopts the mobile redesign's theming (Phase 1 goal 1) |
| Seating grid party colours from a stale, pre-2026-08-09 bundle constant | Seat fill from the live `data/parties.json`, joined by uuid | The stale bundle is the reason this merge exists (`DESIGN_AND_MERGE_PLAN.md`, "Why merge at all") |
| Escape does not close the MP popup | Still no Escape handler: PR B followed the instruction in this row, and the mobile app's overlay convention (`src/dom.js`) is a close control and a backdrop, not a key | Raised here rather than invented, per the Phase 3 kickoff rule. Re-open it in review if you would rather it closed on Escape |

### 10.8 Out of scope for Phase 2

Unaffected by this amendment: `data/` (until Phase 3 PR A adds `seating.json`),
`src/`, `styles.css`, `service-worker.js`, and every §1–§9 promise. This section
records a design and a contract; it ships no code.

### 10.9 Hooks beyond the tables, and the attributes that carry state

The tables in 10.1–10.4 name the testids the *promises* are written in terms of.
Implementing them needed more, because several promises are about something the
table never names — D2.5 is about a popup opening and being gone, D3.9 is about
what two chips say. Everything below is asserted on by
`tests/tier1/desktop/` or `tests/tier2/desktop/` and is therefore as binding as
the tables: PR B may restyle all of it and must rename none of it.

| `data-testid` | Where | Why the suite needs it |
|---|---|---|
| `data-updated` | header | the provenance line is computed from `meta.updatedAt`, never typed (10.5) |
| `coalition-total`, `bloc-bar`, `bloc-segment-<bloc>`, `bloc-total-<bloc>`, `majority-marker` | Parliament header | the composition figures, and the marker positioned from `meta.simpleMajority` |
| `floor-grid` | both floor plans | the grid itself, so counting its children counts cells |
| `floor-caption` | Parliament | the highlighted total (D2.7) |
| `seat-defector-<mpUuid>` | both floor plans | the defector marker (D2.3) |
| `seat-popup`, `seat-popup-name` | Parliament | the popup, and whose it is (D2.5, D2.6) |
| `mp-name` | each Directory row | the member a row is for (D3.2, D3.6) |
| `mp-profile-name` | Directory | the profile follows the selection (D3.6) |
| `mp-profile-party`, `mp-profile-bloc` | Directory | what the two chips say (D3.9) |
| `mp-fact-<label>` | Directory | the fact grid, `Votes with` in particular (D3.9) |
| `calc-party-count-<partyId>` | Calculator | how many of a party are in the count (D4.10) |

State is carried in **attributes, not classes**, for the same reason: a class is
the stylesheet's, and PR B rewrites the stylesheet.

| Attribute | On | Values |
|---|---|---|
| `data-seat-state` | every seat | `default`, `highlighted`, `dimmed`, `counted`, `held` |
| `data-active` | rail items, party rows and chips, filters, party cards | `true` / `false` |
| `data-selected` | Directory rows | `true` / `false` |
| `data-visible` | `party-highlight-clear` | `true` / `false` — visibility only, so the list never reflows (D2.8) |
| `data-met` | threshold chips, the verdict | `true` / `false` |
| `data-seats`, `data-total`, `data-threshold` | the hero, the chips, the marker | the numbers, from `meta.json` |
| `data-mp-uuid`, `data-party-id`, `data-bloc` | seats, rows, chips, popups | who and which party |
| `data-view` | `#view` | which destination is rendered |
| `data-overlay` | the seat popup | §3's overlay marker, so "closed" means *removed* |

### 10.10 What PR B changed, and the one spec that moved

PR B is the design: `desktop.css` rewritten from the scaffold to the six
approved artboards, and `src/views-desktop/` reshaped to the markup they need.
**No testid was renamed, no attribute in 10.9 changed meaning, and no promise in
10.1–10.7 was altered.** The suite is the same 47 specs, and it stayed green
through the rewrite — which is the whole reason PR A wrote it first.

Three structural changes are worth knowing about, because a later session
reading the diff will meet them:

- **A seat is a cell containing a tile**, not a tile alone. The defector marker
  is a *sibling* of the button rather than a child, because a dimmed seat
  carries `opacity` and a child cannot escape it. `floor-grid` still has one
  child per cell, all 120 of them (D2.1).
- **Avatars carry the member's portrait** over CSS-painted initials, the same
  mechanism `src/views/mps.js` uses and for the same reasons: the letters are
  decoration beside a name, and they are what a member with no portrait shows.
  Both surfaces read `photo` from `mps.json` through one resolver, `photoSrc` in
  `src/data.js`, which is what makes the same relative path correct at
  `/riigikogu-mobile/` and at `/riigikogu-mobile/desktop/` (§4).
- **Party cards carry `data-counting` alongside `data-active`.** `data-active`
  is 10.9's and unchanged — the party is *selected*. `data-counting` says some
  of its members are *in the count*, which is a different sentence: an
  individually added member puts their party into the count without selecting
  it, which is the state the artboards' Unaligned card is drawn in. The card
  lights on **either**, because the artboards never draw the other corner —
  selected with every member held out — and lighting on `data-counting` alone
  would leave that card looking untouched while a click on it discarded the
  hold-outs. `data-counting` is presentational and **not** part of the
  contract; nothing in the suite reads it.

**The one spec that moved.** The artboards give `filter-chairs` and
`filter-usa` a plain label; PR A's implementation printed a count beside each,
and its D3.5 spec read the number it compares against out of that label. The
promise is unchanged — a tag filter replaces the bloc filter rather than
composing with it — so the spec now derives both counts from `data/mps.json`
instead. That is the stronger source: a filter that agreed with its own caption
and with nothing else used to pass, and now does not. Nothing in 10.3 or 10.9
named the counts, which is why this is a spec edit and not a contract change.

### 10.11 The desktop surface as an installed app

> **Phase 3 PR C.** What PR A and PR B built is now installable and works with
> the network off — and it does both through **the mobile app's service
> worker**, not one of its own. Nothing in §1–§9 changed: 5.1–5.5 still say
> exactly what they said, over a worker that grew a second app to serve.

| # | Must always be true | Enforced by |
|---|---|---|
| D5.1 | The desktop shell registers the service worker without a console error, and the worker's scope contains the desktop path | `pwa/desktop-offline.spec.js` |
| D5.2 | Both surfaces share **one** registration and **one** cache: visiting them in turn creates no second worker and no second copy of `data/*.json` | `pwa/desktop-offline.spec.js` |
| D5.3 | The precache list names every file the desktop surface ships — its shell, its manifest, `desktop.css`, every `src/views-desktop/` module and `data/seating.json` | `pwa/desktop-offline.spec.js` |
| D5.4 | Every same-origin URL the desktop surface requests is in that list — the 101 MP portraits included, since Aug 2026 (§4). There is no documented exception left; the worker still leaves other origins alone, and the app no longer asks any | `pwa/desktop-offline.spec.js` |
| D5.5 | `desktop/manifest.json` is a second app — `scope` and `start_url` are `/riigikogu-mobile/desktop/`, nested inside the mobile scope and not equal to it, icons relative and in both installable sizes | `pwa/desktop-offline.spec.js` |
| D5.6 | With the server gone, the desktop app opens for a visitor who has only ever loaded the mobile one, renders all 101 seats and still counts a coalition | `pwa/desktop-offline.spec.js` |

**No new `data-testid`.** These promises are about a worker, a manifest and a
cache; where they need the app they read hooks §10.1–§10.9 already named
(`nav-parliament`, `floor-grid`, `calc-total`, `calc-preset-coalition`). PR C
adds nothing to the tables above and renames nothing in them.

**One worker, not two.** A worker's scope is capped by the directory its script
is served from, so the repository root's `service-worker.js` already covers
`desktop/`; the desktop shell registers *that* file rather than a
`desktop/service-worker.js` of its own. A nested worker would win inside the
nested directory and keep its own copy of `data/*.json` — which is a way to be
offline with two different rosters, on a repository whose whole reason to exist
is that two copies of this data disagreed (`DESIGN_AND_MERGE_PLAN.md`, "Why
merge at all"). `CACHE_NAME` moved to `riigikogu-mobile-v5` with the list, per
`CLAUDE.md`'s rule 5.

**Two manifests, one deployment.** The mobile app keeps `/riigikogu-mobile/`
and the desktop one takes `/riigikogu-mobile/desktop/`, so the two install as
two apps with two start URLs and two icons' worth of identity. The desktop
manifest is the only one that changed hands: mobile's is byte-identical, because
its `start_url` **is** its identity and every installed copy is keyed on it.

> **Two icons, since the Crown icon (Aug 2026).** For the surfaces' first year
> that sentence was half true — both manifests pointed at the same `icons/`
> files, so the two installed apps were indistinguishable in a dock. They now
> carry separate marks from separate masters: the mobile app the cropped Pikk
> Hermann silhouette, the desktop app the same crown with the Riigikogu palace
> beside it. `start_url` is still what makes them two apps; the icons are what
> makes them two apps a person can tell apart.

> **A question for review, raised rather than invented** (the Phase 3 kickoff
> rule). The desktop scope is *nested inside* the mobile one, which is what the
> plan asks for and what keeps one deployment. The consequence is browser
> behaviour no headless suite can assert: with the mobile app installed,
> navigating to `/riigikogu-mobile/desktop/` is a navigation inside the mobile
> app's scope, and Chrome and Edge may open it in that app's window rather than
> offering the desktop app for install. Phase 4 step 1 is where a human tries
> both. If it reads wrong there, the fix is a scope split — moving the desktop
> app to a path the mobile scope does not contain — and that is a URL decision,
> not a code one.

**Offline now means the server is gone.** `context.setOffline(true)` emulates
the network condition on the browser context, and a service worker restarted
afterwards — which is what a reload or a navigation does — comes back without
it. Probed on this sandbox's Chromium: offline, a page fetch of an uncached file
returns the worker's 503 fallback; after one `page.reload()` the same fetch
returns 200 from the network. Every offline assertion made after a navigation
was therefore an assertion about a worker that could still reach the server, and
would have passed against an empty precache list. `tests/helpers/pwa.js` serves
the repository from a throwaway origin and closes it instead, so nothing but the
cache can answer. **5.4 and 5.5 were rewritten onto that mechanism and their
wording is unchanged** — a spec edit that makes an existing promise true, not a
contract change (§8's rule). Sabotage proof, run on the way in: deleting one
entry from the precache list turns D5.3, D5.4 and D5.6 red, and D5.6 fails by
the app never painting.

### 10.12 The monthly job and the second curated file

> The pipeline half of PR C. `data/seating.json` is curated by hand and the
> monthly job may not write it (§10.6), so a roster change arrives with a member
> who has nowhere to sit and a chair nobody is in — the seating twin of a
> defection arriving unclassified. The job now says so instead of failing.

| # | Must always be true | Enforced by |
|---|---|---|
| D6.1 | A roster change the floor plan has not caught up with is classified in both directions — a member with no seat, a seat held by someone who is no longer an MP — and the PR body names the member, the file and the edit | `python/test_resolvers.py` |
| D6.2 | The monthly job never writes `data/seating.json`, exactly as it never writes `data/alignment.json` | `python/test_resolvers.py` |
| D6.3 | `--allow-pending-seating` downgrades those two join rules to warnings and **nothing else**; every other seating rule still fails the run | `python/test_seating.py` |

**The gate has two halves, and both had to move.** The flag is one; the other is
`tests/python/test_seating.py`, which the job runs in-process and which reads the
committed `data/` on the assumption that its floor plan is complete — true on
`main` and in any human's PR, false in the job's tree between the fetch and the
reviewer's edit. Left alone it would fail there on exactly the state the flag
exists to let through, and the job would abort with no PR to fix it in. The
workflow therefore sets `PENDING_SEATING=true` for that step, from its own
compare output and nowhere else, and the module stands down with a reason
naming the flagged validator as that run's gate. The reviewer's own push — a
human's, so the Usability Contract workflow does trigger — runs it in full
against the fixed data.

The bargain is `--allow-pending-alignment`'s, for the same reason: a job that
cannot fix a file must not fail on it, or the reviewer is left with no PR to fix
it in. What it publishes meanwhile is honest — the floor plan is one member
short, and no arithmetic moves, because every count is read from `mps.json` and
none of it from the seating plan. The PR opens as a **draft** while either file
is pending, and `generate_pr_body.py` renders a 🪑 CAUTION block that names the
arriving member, the freed cell and the line to paste. Where **one** member
arrives and **one** chair is freed it offers that chair, because the Riigikogu
seats by parliamentary group and a substitute usually inherits it
(`data/README.md`) — offered, never assumed: the file stays the reviewer's. Where
two arrive it offers none of them, and says why: nothing in the report says which
arrival took which chair, and a member in the wrong seat is the one mistake the
validator cannot catch, because every rule it has still passes on the wrong cell.

A month with no API change at all is the one path where a 🪑 could go quiet —
there is nothing to commit, so there is no PR to carry it. The job writes it to
the run summary instead, so a seat merged unresolved is still said out loud
every month until someone fixes it.

### 10.13 The monthly job and an overlay that is out of date

> Sep 2026. Two runs of the monthly job died with no PR, both on
> `alignment.json`, the file the job may not write. On **16 Sep** a cabinet
> reshuffle returned two ministers registered as non-affiliated: the validator
> let the pending 🔴 through, as §10.12 promises, and then five unit tests that
> assume a fully classified overlay failed in-job. On **30 Sep** the API put the
> same two back in Reform's group, so their `defectors` entries went stale (♻️),
> and the stale rule — fatal even in the job — aborted the fetch before the
> change report existed.

| # | Must always be true | Enforced by |
|---|---|---|
| D7.1 | The overlay applies to non-affiliated MPs and to announced switches while an MP is still registered with the original group recorded in the entry. A stale entry moves no seat, in the app exactly as in `meta.json` | `unit/factions.test.mjs` |
| D7.2 | `--allow-stale-alignment` downgrades the stale-entry rules to warnings and **nothing else**; a malformed entry stays fatal, and `--allow-pending-alignment` does not cover it | `python/test_seating.py` |

The fix is §10.12's bargain applied to the other curated file, in both halves.
The job passes `--allow-stale-alignment` when its compare step finds ♻️ work,
and sets `PENDING_ALIGNMENT=true` for its two test steps when it finds 🔴 or ♻️
work. Under that variable the unit tests that assume a complete, current overlay
— and the calculator scenarios pinned to today's blocs — stand down with a
reason; the arithmetic tests stay on, and `test_seating.py` validates with the
job's own alignment flags so every seating rule is still exercised. Nothing sets
the variable outside that job, and the reviewer's push runs everything in full.


## 11. Polls

| Must always be true | Enforced by |
|---|---|
| Both surfaces open Party support through their fourth navigation item. Polling data starts loading on demand. | `tier1/polls.spec.js`, `tier1/desktop/shell.spec.js` |
| Four-week results are the default, chosen with a two-button series switch. Weekly selection uses its own observations and comparison, sourced fieldwork dates and samples. Other is always last and expandable. | `tier1/polls.spec.js`, `unit/polls.test.mjs`, `python/test_polls.py` |
| The snapshot summarises fieldwork, sample and the largest 95% margin of error, and states up to three key movements derived from the data: the lead, the biggest change and the party nearest the threshold. | `tier1/polls-redesign.spec.js`, `unit/poll-insights.test.mjs` |
| Each party's bar shows its 95% margin of error, the 5% threshold and a 12-month mini-chart. Changes compare with the previous result, four weeks earlier or one year earlier, and are emphasised only when larger than the change's 95% margin. Parties under 5% are grouped separately, with Other last. | `tier1/polls-redesign.spec.js`, `unit/poll-insights.test.mjs` |
| Trends default to six months and three parties, and offer range buttons, party chips, exact pointer and keyboard readings, and a results table. Lines carry their own labels, which never overlap. The 5% threshold and the elections inside the range are marked. Missing values remain unavailable and break the line. | `tier1/polls.spec.js`, `tier1/polls-redesign.spec.js`, `unit/polls.test.mjs` |
| The selected wave is translated into seats with the modified d'Hondt rule (divisors k^0.9, 5% national threshold, Other excluded): counts sum to 101, each carries a 95% range and a chance of passing the threshold drawn from the wave's effective sample, and a coalition picker states the seat total, the distance to 51 and the chance of 51 or more. The panel says it is not a forecast. | `unit/seats.test.mjs`, `tier1/polls-seats.spec.js` |
| Seats at the poll are shown beside today's seats, and today's are the voting-bloc counts from `data/meta.json`, with unaligned members as their own bucket. Every minimal majority — each party needed — is listed with its chance of 51 or more. | `tier1/polls-redesign.spec.js`, `unit/poll-insights.test.mjs` |
| A party opens its detail: weekly polls as dots against the four-week line and its 95% band, its high and low this term (fieldwork after 5 March 2023) and its rank month by month. | `tier1/polls-redesign.spec.js`, `unit/poll-insights.test.mjs` |
| Desktop adds four headline figures (leader, biggest four-week mover, the governing parties' combined support from `alignment.json`, fieldwork) and a 24-month heatmap of share or monthly change whose cells pin on click. Mobile shows neither. | `tier1/polls-redesign.spec.js` |
| The desktop view shows rankings and trends side by side where space permits, under the headline figures, with seats, history, party detail and methodology below. The mobile view stacks rankings, trends, seats, party detail and methodology. Both accommodate narrow screens and light/dark preferences. | `tier1/polls-layout.spec.js` |
| Loading, empty, errors and overdue states are readable. Polling failures do not block Parliament, Members/Directory or Calculator. | `tier1/polls.spec.js` |
| The shared installed apps reuse the last validated snapshot, label offline results and handle first-time offline use. A malformed refresh cannot replace saved results. | `pwa/polls-offline.spec.js` |

Polls panels and controls are shared by the two surface-specific views.
`polls-series`, `polls-summary`, `polls-movements`, `polls-compare`,
`polls-rankings`, `polls-range`, `polls-chart`, `polls-observation`,
`polls-table`, `polls-seats`, `polls-hemicycle-today`, `polls-hemicycle-poll`,
`polls-coalition`, `polls-majorities`, `polls-party-detail`,
`polls-detail-party`, `polls-detail-chart`, `polls-detail-stats`,
`polls-rank-strip`, `polls-headline`, `polls-heatmap`, `polls-heatmap-mode`,
`polls-heatmap-readout`, `polls-methodology` and `polls-status` identify the
stable controls and outputs. See the [polling update guide](docs/polls.md) and
the [Polls interface guide](docs/POLLS_UI_UPDATE_GUIDE.md).
