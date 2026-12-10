# Polls interface update — guide

This guide covers the Polls redesign for the mobile and desktop apps, delivered
as one pull request. It explains:

- what changed;
- why the change cannot destabilise the rest of the app;
- how to review it, release it and roll it back;
- what needs maintenance afterwards.

It assumes no programming background beyond running the commands shown.

---

## 1. What the update delivers

### Mobile (`/riigikogu-mobile/`)

| # | Panel | What the user gets |
|---|---|---|
| 1 | **Latest ratings** (snapshot) | **Series switch:** a two-button "Four-week / Weekly" switch replaces the dropdown. **Summary box:** fieldwork dates, sample size and the largest 95% margin of error. **Key movements:** three generated lines covering who leads and whether the lead is beyond error, the biggest change, and the party nearest 5%. **Party bars:** each bar shows its margin-of-error whisker, a 5% tick and a 12-month mini-chart. **Comparison:** against the previous result, 4 weeks or 1 year. A change is dark only when it is larger than sampling error. **Grouping:** parties under 5% are listed separately, with Other last. Tapping a party name opens its detail. |
| 2 | **Support over time** | Range buttons (3 mo, 6 mo, 1 yr, Since 2019) and party chips to show or hide lines. Each line is labelled at its end instead of a legend, and the labels never overlap. The 5% threshold is dashed. The 2019 and 2023 general elections and the 2021 and 2025 local elections are marked when in range. The existing drag/keyboard reading and the results table are kept. |
| 3 | **Seats at this poll** | Two parliament diagrams: today's seats by voting bloc, and the projected seats at this poll. The table gains a "Today" column and an unaligned row. A list shows **every combination that just reaches 51**, with each one's chance. The first five are shown, the rest behind "Show N more". The coalition checker from the previous release is unchanged. |
| 4 | **Party in detail** | Weekly polls as dots against the four-week line and its 95% band, covering 12 months. It also shows the party's high and low this term, its current place and its rank month by month. |

### Desktop (`/riigikogu-mobile/desktop/`)

| # | Panel | What the user gets |
|---|---|---|
| 1 | **Headline figures** | Four cards: the leader and their lead, the biggest four-week mover (and whether it is beyond sampling error), the governing parties' combined support and seats, and the fieldwork. |
| 1 | **Dashboard body** | Rankings beside the large trend chart. Seats today versus at this poll, with the possible majorities, sit underneath. These are the same panels as mobile, at desktop density. |
| 2 | **History by month** | A 24-month heatmap of every party, showing either share or monthly change. Hovering reads a cell. Clicking pins it, and clicking again unpins. |
| — | **Party in detail** | As on mobile. |

### Where the numbers come from

**All polling figures are computed from `data/polls.json`.** That file is the
same one the weekly polling job already updates, and no new data source was
added.

**Seats today and the governing parties are read from the app's existing
parliament data**, never typed in:
- today's seats come from `data/meta.json` (`votingBloc`);
- the governing parties come from `data/alignment.json` (`blocs`).

When the monthly MP job or a coalition change updates those files, the Polls
screens follow automatically.

---

## 2. Why the app's stability is not affected

The update follows the repository's four-layer architecture (see `CLAUDE.md`)
and touches only the layers a design change may touch, plus one new logic file.

| Layer | Files | Change |
|---|---|---|
| DATA | `data/*.json` | **None.** No file format changed. The polling importer and the monthly MP job are untouched. |
| LOGIC | `src/lib/poll-insights.js` (new) | Pure functions with no page access, no network and no storage: margins of error, comparisons, key movements, monthly history, term high/low, rank, minimal majorities, hemicycle geometry and label spacing. `tests/unit/purity.test.mjs` enforces the purity. |
| VIEW | `src/polls/*.js`, `src/views/polls.js`, `src/views-desktop/polls.js`, `polls.css` | Each panel has its own file: `controls.js` (shared switches/chips), `rankings.js`, `trends.js`, `seats.js`, `detail.js`, `headline.js` and `heatmap.js`. Polls styles stay in `polls.css`; `styles.css` and `desktop.css` are not touched. |
| CONTRACT | `USABILITY.md` §11, `tests/` | New promises are written down with their tests. Existing tests were changed only where a dropdown became buttons (see §5). |
| PWA | `service-worker.js` | `CACHE_NAME` is bumped to `v15`, and the five new modules are added to the offline list. `tests/pwa/` stays green. |

Specific safeguards:

- **Failure isolation is unchanged.**
  - Polls still loads only when its tab is opened.
  - A polling failure still cannot block Parliament, Members or Calculator (`tests/tier1/polls.spec.js`).
  - If parliament data were somehow missing, the Polls screen still renders. The "Today" diagram and the governing-parties card are simply omitted.
- **The majority rule is respected.** Today's seats use voting-bloc counts. Unaligned members are their own grey bucket and never join a party.
- **The heavy work is bounded.**
  - The 2,000-draw seat simulation already ran in the previous release (about 20–30 ms).
  - The new work is small arithmetic over at most 400 waves.
  - The heatmap is built only on desktop, and only once per data load.
- **No new dependencies.** There is still no build step: the source is what ships.
- **Accessibility is preserved.**
  - Switches and chips are native radio buttons and checkboxes, so keyboard and screen-reader use is unchanged.
  - Every chart is backed by text: the readout, the tables and the labelled heatmap cells.
- **Every screen size is tested.**
  - Phone widths of 320 px and 390 px, and desktop widths of 1,440 px and 1,920 px.
  - Light and dark mode.
  - No page-level sideways scrolling (`tests/tier1/polls-layout.spec.js`).

### Test results at hand-off

| Suite | Result |
|---|---|
| Unit (`npm run test:unit`) | 109 / 109 pass, 11 of them new |
| Python resolvers | 64 / 64 pass |
| Browser (Playwright, both apps) | 139 / 139 pass, 6 of them new |

---

## 3. How to review before release

`main` is production: **merging the pull request publishes it.** Review on the
branch first.

### Option A — look at it locally (recommended)

```bash
git fetch origin claude/affectionate-ritchie-18if9a
```

```bash
git checkout claude/affectionate-ritchie-18if9a
```

```bash
npm ci
```

```bash
npm run serve
```

Then open:

- Mobile: <http://localhost:8099/> → **Polls** tab. Use your browser's phone emulation, or open the address on a phone on the same network.
- Desktop: <http://localhost:8099/desktop/> → **Polls**.

### Option B — run the full proof

```bash
npm test
```

Green means every promise in `USABILITY.md` holds, old and new. This is the same
check GitHub runs on the pull request ("Usability Contract (full suite)").

### What to look at (10-minute checklist)

1. **Mobile snapshot:**
   - Switch Four-week ↔ Weekly.
   - Change "Compare with" to 1 year: some changes turn dark, and the key-movements line names the biggest one.
   - Check that the under-5% parties sit in their own group.
2. **Party detail:** tap a party name. The page scrolls to its detail; change the party in the dropdown.
3. **Trends:**
   - Tap chips on and off, and check that the labels at the line ends move apart.
   - Choose "Since 2019" and check that four election markers appear.
4. **Seats:**
   - Compare the "Today" diagram with the Parliament tab. The colours and counts must agree.
   - Expand "Show N more".
5. **Desktop:**
   - Check the four headline cards.
   - In the heatmap, click a cell to pin it, switch to "Monthly change", then click again to unpin.
6. **Dark mode and a small phone (320 px wide):** nothing should overflow sideways.

---

## 4. How to release

1. Open the pull request on GitHub and confirm the **Usability Contract** check is green.
2. Click **Ready for review**, then **Merge**.
3. GitHub Pages publishes `main` within a few minutes.
4. **Returning visitors and installed apps:**
   - The service worker sees the new `CACHE_NAME` (`v15`), downloads the new files in the background and switches on the next visit.
   - A visitor who has the app open sees the update after closing and reopening it.
   - Nobody needs to reinstall.
5. **Verify on the live site.** Spend two minutes on the checklist above at <https://igorljapin.github.io/riigikogu-mobile/> and `/desktop/`.

---

## 5. Changes to existing behaviour (deliberate)

| Before | After | Why the tests changed |
|---|---|---|
| Series chosen from a dropdown | Two-button switch | `polls.spec.js` and `polls-seats.spec.js` now click the "Weekly" button instead of choosing from the dropdown. |
| Date range chosen from a dropdown | Range buttons | `polls.spec.js` checks "6 mo" is selected and chooses "Since …". |
| "Compare parties" hidden in an expander | Always-visible chips | Same checkboxes; tests unchanged apart from the above. |
| Methodology counts were the only sample figures on screen | The summary also shows the sample | The methodology checks now look inside the Methodology panel, so the same number in two places is not ambiguous. |
| Mobile order: rankings, seats, trends | Rankings, trends, seats, party detail | Matches the design. `USABILITY.md` §11 records the new order. |

---

## 6. How to roll back

Rolling back is one click, and nothing else is affected.

1. On GitHub, open the merged pull request and click **Revert**. This creates a new pull request that undoes it.
2. Wait for its check to go green, then merge it.
3. The previous Polls screens return on the next visit. The service worker moves to the reverted file list automatically.

No data needs restoring, because the update changed no data file.

---

## 7. Maintenance after release

| When | What to do | Where |
|---|---|---|
| **After the 7 March 2027 Riigikogu election** | Add the election to `ELECTIONS`. Set `TERM_START` to `'2027-03-07'` so "this term" means the XVI Riigikogu. | `src/lib/poll-insights.js` (logic change: run `npm test`). |
| A coalition changes | Nothing in Polls. Update `blocs` in `data/alignment.json` as usual, and the "Governing parties" card follows. | `data/alignment.json` |
| MPs move between blocs | Nothing in Polls. The monthly MP job updates `data/meta.json`, and the "Today" diagram follows. | — |
| A new party is polled | Nothing in Polls once the polling importer lists it in `data/poll-parties.json`. Every panel reads the party list from the data. | — |
| A visual tweak | Edit `polls.css` or `src/polls/*.js` only. Keep every `data-testid` listed in `USABILITY.md` §11. Run `npm test`. | View layer |
| A change to how a number is computed | Edit `src/lib/poll-insights.js` or `src/lib/seats.js`, and add or adjust a unit test in `tests/unit/`. | Logic layer |

### The frozen test snapshot

`tests/fixtures/polls/history-2026-12.json` is a frozen copy of the 9 December
2026 polling snapshot. Because it never changes, the new tests can check exact
figures (e.g. "Center 25.6%") without breaking every week when the live data
updates. Do not refresh it unless you also update the expected figures in
`tests/tier1/polls-redesign.spec.js` and `tests/unit/poll-insights.test.mjs`.

---

## 8. How to read the new figures (for briefings)

- **Margin of error (±):**
  - The 95% sampling margin for one party's share, computed from the poll's *effective* sample, which allows for weighting.
  - It answers "how far could this figure be off from sampling alone?"
  - It does not cover pollster bias or late swing.
- **Dark versus grey change:**
  - Dark means the change is larger than the 95% margin for the difference between the two polls, so it is unlikely to be noise.
  - The test treats the two polls as independent samples. Adjacent four-week aggregates share most of their fieldwork, which makes the real error smaller, so the test errs on the side of *not* highlighting.
- **"Lead larger than the margin of error":**
  - The gap between first and second place exceeds the 95% margin for a lead within one poll.
  - Otherwise the order is not certain.
- **Every combination that just reaches 51:**
  - Pure arithmetic: sets of parties where every member is needed.
  - It is not a judgement of who would govern together.
- **Seats today versus at this poll:**
  - "Today" is the current voting-bloc arithmetic in the Riigikogu.
  - "At this poll" is a nationwide modified d'Hondt projection, as explained in the panel's "How seats are calculated".
  - Neither is a forecast.
