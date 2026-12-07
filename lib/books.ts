import analystRoster from "@/data/analyst-roster.json";
import fridayArchive from "@/data/friday-archive.json";
import fintwitBook from "@/data/fintwit-book.json";
import gcbotCorpus from "@/data/gcbot-corpus.json";
import verifiedPicks from "@/data/verified-picks.json";
import { compareCappers } from "@/lib/capper-pack";
import { GRADE_BANDS, gradeForFill, type GradeKey } from "@/lib/grade";
import { hitFill, outcomeLabel, recordLabel, resultPill, type Outcome, type ResultPill } from "@/lib/outcome";
import {
  blendWinRate,
  formatNewYorkDate,
  gradedPickCount,
  newYorkToday,
  postedDay,
  presentCapper,
} from "@/lib/recency";
import { sectors, type Fixture, type Sector, type SectorKey } from "@/lib/sectors";
import { ANALYSTS_URL, BOT_URL, FINTWIT_URL } from "@/lib/site-urls";
import { boardPrice } from "@/lib/sports-grade";

export type BoardLane = "Demo" | "Verified" | "Unverified" | "Seeded";

export type BoardRow = {
  id: string;
  lane: BoardLane;
  title: string;
  detail: string;
  fill: number | null;
  /** Decided grades in this score. 0 means nothing is graded yet. */
  graded?: number;
  /** Decided picks in the last 90 days. Under 10, the capper is still building a record. */
  graded90?: number;
  sample: string;
  href?: string;
  /** Plain result on a single pick. This is not a GC grade. */
  result?: ResultPill;
  /** Capper window line, e.g. 1W 3–1 · 2W 5–3 · 1M 11–8 · 3M 30–24 */
  windows?: string;
  /** Display grade. A short sample can force PROVISIONAL without hiding the fill. */
  gradeKey?: GradeKey;
  gradeName?: string;
  sampleNote?: string;
};

export type BoardSection = {
  id: string;
  label: string;
  note: string;
  rows: BoardRow[];
};

export type HeroMeter =
  | { kind: "tube"; fill: number; hint: string; card: string }
  | { kind: "count"; value: string; hint: string; card: string };

export type SectorBook = {
  sector: Sector;
  hero: HeroMeter;
  liveHref: string | null;
  liveLabel: string | null;
  sections: BoardSection[];
};

type VerifiedPick = {
  tipster: string;
  sport: string;
  event: string;
  market: string;
  side: string;
  number: number | null;
  price: string | null;
  posted_at: string;
  /** America/New_York calendar date of the game, YYYY-MM-DD. */
  game_date?: string;
  source_url: string;
  game_final: boolean;
  result: string;
  box_score_url: string;
  final_score: string;
};

type FridayPick = {
  id: string;
  capper: string;
  sport: string;
  event: string;
  selection: string;
  grade: string;
  finalScore: string;
  sourceUrl: string;
  postedAt: string;
};

type FintwitCall = {
  id: string;
  cohort: string;
  cohortTitle: string;
  name: string;
  body: string;
  direction: string;
  primary: string;
  ref: number | null;
  mondayOpen: number | null;
  directionGrade: string;
};

const OUTCOMES = new Set<Outcome>(["win", "loss", "push", "void", "pending"]);

/**
 * Analysts hub card. This object is the only place those three figures are set.
 * Set 2026-11-30 from bank_troof main 1a8f066 (PR #32), which closes through
 * 27 Nov 2026. data/calls/calls.json holds 493 calls across 150 analysts,
 * 56 banks, and 223 tickers. The live home prints 150, 56, and 223. It does
 * not print the call total or a board-wide GC Scale percent, so this card
 * stays a count.
 */
const ANALYSTS_LIVE_BOARD = {
  analysts: 150,
  banks: 56,
  calls: 493,
  /** Ledger close. Checked 2026-11-30 against bank_troof main 1a8f066. */
  asOf: "2026-11-27",
} as const;

/**
 * FinTwit hub card.
 * Checked 2026-11-30 against fintwittruth PR #32 head 76dbcf75
 * (cursor/grade-nov-23-week-82e2), not yet on main. Week of Nov 23 is graded
 * through the Friday early close. The home line is the open week of Nov 30:
 * Monday noon only, Cheddar Flow 44 and TraderJonesy 52, mean 48, shown as
 * 48% PROVISIONAL. Wednesday Dec 2 and Friday Dec 4 are not graded yet.
 * The watchlist file has 14 X handles. Adam Mancini is the 15th X account.
 * Two Substack writers stay on the watchlist.
 */
const FINTWIT_AS_OF = "2026-11-30";

/** "Nov 30, 2026" from a YYYY-MM-DD date. */
export function shortMonthDate(isoDate: string): string {
  return formatNewYorkDate(isoDate).replace(/^([A-Za-z]{3})[a-z]+/, "$1");
}

const FINTWIT_WEEK_LABEL = shortMonthDate(FINTWIT_AS_OF);

/** Week label printed on the FinTwit hub card. The disclaimer reads this, not a second copy. */
export function fintwitWeekLabel(): string {
  return FINTWIT_WEEK_LABEL;
}

export function analystsAsOf(): string {
  return ANALYSTS_LIVE_BOARD.asOf;
}

export function fintwitAsOf(): string {
  return FINTWIT_AS_OF;
}

export function gcbotAsOf(): string {
  return GCBOT_AS_OF;
}

type DatedPick = { game_date?: string; result?: string; game_final?: boolean };

/** Latest game date on a settled sports card. Pending cards stay out. */
export function latestVerifiedGameDate(
  picks: ReadonlyArray<DatedPick> = verifiedPicks as ReadonlyArray<DatedPick>,
): string {
  let latest = "";
  for (const pick of picks) {
    if (pick.result === "pending" || pick.game_final === false) continue;
    const date = pick.game_date ?? "";
    if (date > latest) latest = date;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(latest)) throw new Error("verified picks have no settled game date");
  return latest;
}

/** Latest board snapshot date. The disclaimer revision line uses this. */
export function disclaimerUpdatedDate(): string {
  return [latestVerifiedGameDate(), analystsAsOf(), fintwitAsOf(), gcbotAsOf()].reduce((max, date) =>
    date > max ? date : max,
  );
}
const FINTWIT_MONDAY_NOON_CALLS = [
  { name: "Cheddar Flow", venue: "X", score: 44 },
  { name: "TraderJonesy", venue: "X", score: 52 },
] as ReadonlyArray<{ name: string; venue: string; score: number }>;
const FINTWIT_CALLS_ON_THE_BOARD: number = 2;
const FINTWIT_X_ACCOUNTS = 15;
const FINTWIT_SUBSTACK_WRITERS = 2;
const FINTWIT_MONDAY_NOON_SCORES = FINTWIT_MONDAY_NOON_CALLS.map((call) => call.score);

/** Same rule as fintwittruth formatScore: floor, do not round. 32.5 shows as 32. */
export function fintwitShownFill(mean: number): number {
  if (!Number.isFinite(mean) || mean <= 0) return 0;
  if (mean < 1) return mean;
  return Math.floor(mean);
}

const fintwitBoardMean =
  FINTWIT_MONDAY_NOON_SCORES.length === 0
    ? null
    : FINTWIT_MONDAY_NOON_SCORES.reduce((sum, score) => sum + score, 0) / FINTWIT_MONDAY_NOON_SCORES.length;
const fintwitWatchlist = FINTWIT_X_ACCOUNTS + FINTWIT_SUBSTACK_WRITERS;
const fintwitFill = fintwitBoardMean == null ? null : fintwitShownFill(fintwitBoardMean);

/** Small counts stay words so the hint reads the way the live board is described. */
function fintwitCountWord(count: number, capital: boolean): string {
  const words = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
    "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
  ];
  const word = count < words.length ? words[count] : String(count);
  return capital ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

const fintwitCallPhrase =
  FINTWIT_MONDAY_NOON_CALLS.length === 0
    ? "TraderJonesy on X, bullish SPY and also tagging QQQ, so the call stays off the Monday noon mean"
    : FINTWIT_MONDAY_NOON_CALLS.map((call) => `${call.name} on ${call.venue} scored ${call.score}`).join(", and ");
const fintwitCallNoun = FINTWIT_CALLS_ON_THE_BOARD === 1 ? "call" : "calls";
const fintwitWeekCard = FINTWIT_WEEK_LABEL.replaceAll(" ", "\u00a0");

const FINTWIT_LIVE_BOARD = {
  fill: fintwitFill,
  value: String(FINTWIT_CALLS_ON_THE_BOARD),
  // Non-breaking spaces keep each segment whole and hold the middot at the end of a line;
  // U+2011 keeps "16-account" from splitting at the hyphen.
  card:
    fintwitFill == null
      ? `${FINTWIT_CALLS_ON_THE_BOARD}\u00a0${fintwitCallNoun}\u00a0· week\u00a0of\u00a0${fintwitWeekCard}\u00a0· not\u00a0graded\u00a0· ${fintwitWatchlist}\u2011account\u00a0watchlist`
      : `${FINTWIT_MONDAY_NOON_CALLS.length}\u00a0graded\u00a0${fintwitCallNoun}\u00a0· week\u00a0of\u00a0${fintwitWeekCard}\u00a0· ${fintwitWatchlist}\u2011account\u00a0watchlist`,
  hint:
    fintwitFill == null
      ? `Week of ${FINTWIT_WEEK_LABEL}. ${fintwitCountWord(FINTWIT_CALLS_ON_THE_BOARD, true)} ${fintwitCallNoun} on the live board, not graded yet: ${fintwitCallPhrase}. ${fintwitCountWord(fintwitWatchlist, true)} accounts are on the watchlist: ${FINTWIT_X_ACCOUNTS} X accounts plus ${fintwitCountWord(FINTWIT_SUBSTACK_WRITERS, false)} Substack writers.`
      : `Week of ${FINTWIT_WEEK_LABEL}, Monday noon checkpoint. ${fintwitCountWord(FINTWIT_MONDAY_NOON_CALLS.length, true)} graded ${fintwitCallNoun}: ${fintwitCallPhrase}. The board mean of those Monday noon scores is ${fintwitBoardMean}, shown as ${fintwitFill}% ${gradeForFill(fintwitFill).name}. ${fintwitCountWord(fintwitWatchlist, true)} accounts are on the watchlist: ${FINTWIT_X_ACCOUNTS} X accounts plus ${fintwitCountWord(FINTWIT_SUBSTACK_WRITERS, false)} Substack writers.`,
};

/**
 * GCBot hub card, checked 2026-11-30 against charoofbot main eaf70ae5 (PR #20).
 * lib/real-rules.test.ts locks 21,418 posts, 22 narratives, and a window of
 * Oct 4–Nov 29, 2026. Accounts stay 2,939. The card prints those integers
 * without thousands separators, the same way the live board does.
 */
/** Narrative window ends Nov 29, 2026. Checked 2026-11-30 against charoofbot main eaf70ae5. */
const GCBOT_AS_OF = "2026-11-29";

const GCBOT_LIVE_BOARD = {
  posts: 21418,
  narratives: 22,
  accounts: 2939,
  asOf: GCBOT_AS_OF,
} as const;

function asOutcome(value: string, id: string): Outcome {
  if (OUTCOMES.has(value as Outcome)) return value as Outcome;
  throw new Error(`Unknown grade ${value} on ${id}`);
}

function signedNumber(value: number): string {
  const digits = Number.isInteger(value) ? 0 : 1;
  const absolute = Math.abs(value).toFixed(digits);
  if (value > 0) return `+${absolute}`;
  if (value < 0) return `−${absolute}`;
  return "PK";
}

function verifiedSelection(pick: VerifiedPick): string {
  const market = pick.market;
  if (market === "spread" || market === "run_line" || market.startsWith("spread")) {
    return pick.number == null ? pick.side : `${pick.side} ${signedNumber(pick.number)}`;
  }
  if (market === "total" || market === "total_goals" || market.includes("total")) {
    return pick.number == null ? pick.side : `${pick.side} ${pick.number}`;
  }
  if (market === "moneyline" || market.startsWith("moneyline")) return `${pick.side} moneyline`;
  return pick.side;
}

function outcomeRow(input: {
  id: string;
  lane: BoardLane;
  title: string;
  detail: string;
  outcome: Outcome;
  href?: string;
}): BoardRow {
  return {
    id: input.id,
    lane: input.lane,
    title: input.title,
    detail: input.detail,
    fill: null,
    sample: outcomeLabel(input.outcome),
    href: input.href,
    result: resultPill(input.outcome),
  };
}

function tally(outcomes: Outcome[]) {
  const counts = { win: 0, loss: 0, push: 0, void: 0, pending: 0 };
  for (const outcome of outcomes) counts[outcome] += 1;
  return counts;
}

/** Headline parts a reader can add: wins, losses, pushes, voids, and not graded yet. */
export function publicLedgerLine(counts: ReturnType<typeof tally>): string {
  const total = counts.win + counts.loss + counts.push + counts.void + counts.pending;
  return `${total} public picks · ${recordLabel(counts.win, counts.loss, counts.push)} · ${counts.void} void · ${counts.pending} not graded yet`;
}

function gameDateKey(pick: VerifiedPick): string {
  if (pick.game_date) return pick.game_date;
  const match = /(\d{4}-\d{2}-\d{2})/.exec(pick.posted_at);
  return match?.[1] ?? "";
}

/**
 * Comparable ET wall time. A later "updated" clock wins over the first date in
 * the string, so "~ updated" does not sort by character order.
 */
function postedSortKey(value: string): number {
  const updated = /updated\s+(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}))?/.exec(value);
  const stamp = updated ?? /(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}))?/.exec(value);
  if (!stamp) return 0;
  const [year, month, day] = stamp[1].split("-").map(Number);
  const [hour, minute] = (stamp[2] ?? "0:0").split(":").map(Number);
  return Date.UTC(year, month - 1, day, hour, minute);
}

function byNewestGame(a: VerifiedPick, b: VerifiedPick): number {
  const date = gameDateKey(b).localeCompare(gameDateKey(a));
  if (date !== 0) return date;
  return postedSortKey(b.posted_at) - postedSortKey(a.posted_at);
}

/** A calendar date with no clock time cannot prove the post went up before kickoff. */
export function postTimeUnconfirmed(postedAt: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(postedAt.trim());
}

const UNCONFIRMED_SOURCE_NOTE =
  "Source note: the page only says Published Sunday, September 20, 2026. No article:published_time, archive.org capture, or author social post time was found, so post-before-start is unproven.";

function verifiedBoardRow(pick: VerifiedPick, index: number, unconfirmed: boolean): BoardRow {
  const outcome = asOutcome(pick.result, pick.event);
  const price = pick.price ? ` · price ${pick.price}` : ` · unit price ${boardPrice(pick.price)}`;
  const score = pick.game_final ? `Final ${pick.final_score}` : "Not graded yet";
  const game = pick.game_date ? `game ${formatNewYorkDate(pick.game_date)} · ` : "";
  const row = outcomeRow({
    id: unconfirmed ? `unconfirmed-${index}` : `verified-${index}`,
    lane: unconfirmed ? "Unverified" : "Verified",
    title: `${pick.tipster} · ${verifiedSelection(pick)}`,
    detail: `${pick.sport} · ${pick.event} · ${game}${score}${price} · posted ${pick.posted_at}${
      unconfirmed ? `. ${UNCONFIRMED_SOURCE_NOTE}` : ""
    }`,
    outcome,
    href: pick.source_url,
  });
  if (unconfirmed) row.sampleNote = "Post time unconfirmed";
  return row;
}

function timedPickRows(pending: boolean): BoardRow[] {
  return (verifiedPicks as VerifiedPick[])
    .map((pick, index) => ({ pick, index }))
    .filter(({ pick }) => !postTimeUnconfirmed(pick.posted_at) && (pick.result === "pending") === pending)
    .sort((a, b) => byNewestGame(a.pick, b.pick))
    .map(({ pick, index }) => verifiedBoardRow(pick, index, false));
}

/** Graded timed cards. Pending cards stay in openPickRows. */
export function verifiedPickRows(): BoardRow[] {
  return timedPickRows(false);
}

/** Games that are not final. The pill reads Not graded yet, which is a status, not a grade. */
export function openPickRows(): BoardRow[] {
  return timedPickRows(true);
}

export function unconfirmedPickRows(): BoardRow[] {
  return (verifiedPicks as VerifiedPick[])
    .map((pick, index) => ({ pick, index }))
    .filter(({ pick }) => postTimeUnconfirmed(pick.posted_at))
    .map(({ pick, index }) => verifiedBoardRow(pick, index, true));
}

export function fridayPickRows(): BoardRow[] {
  return (fridayArchive.picks as FridayPick[]).map((pick) => {
    const outcome = asOutcome(pick.grade, pick.id);
    return outcomeRow({
      id: pick.id,
      lane: "Verified",
      title: `${pick.capper} · ${pick.selection}`,
      detail: `${pick.sport} · ${pick.event} · Final ${pick.finalScore} · posted ${pick.postedAt.slice(0, 10)}`,
      outcome,
      href: pick.sourceUrl,
    });
  });
}

type CapperTally = { name: string; picks: { at: number; outcome: Outcome }[] };

/** Drop a single publication tag. A joint byline with a slash stays intact. */
function capperIdentity(name: string): { key: string; label: string } {
  if (name.includes("/")) return { key: name.toLowerCase(), label: name };
  const label = name.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  return { key: label.toLowerCase(), label };
}

export function publicCapperRows(asOfDate = newYorkToday()): BoardRow[] {
  const byName = new Map<string, CapperTally>();
  const add = (name: string, outcome: Outcome, posted: string) => {
    const identity = capperIdentity(name);
    const at = postedDay(posted);
    const current = byName.get(identity.key) ?? { name: identity.label, picks: [] };
    current.picks.push({ at, outcome });
    byName.set(identity.key, current);
  };

  for (const pick of verifiedPicks as VerifiedPick[]) {
    if (postTimeUnconfirmed(pick.posted_at)) continue;
    add(pick.tipster, asOutcome(pick.result, pick.event), pick.posted_at);
  }
  for (const pick of fridayArchive.picks as FridayPick[]) {
    add(pick.capper, asOutcome(pick.grade, pick.id), pick.postedAt);
  }

  const asOf = postedDay(asOfDate);
  return [...byName.values()]
    .map((capper) => {
      const counts = tally(capper.picks.map((pick) => pick.outcome));
      const decisive = counts.win + counts.loss;
      const blended = blendWinRate(capper.picks, asOf);
      const presented = presentCapper(blended);
      return {
        id: `capper-${capper.name}`,
        lane: "Verified" as const,
        title: capper.name,
        detail: `${capper.picks.length} public ${capper.picks.length === 1 ? "pick" : "picks"} · ${recordLabel(counts.win, counts.loss, counts.push)}${counts.void ? ` · ${counts.void} void` : ""}`,
        fill: presented.fill,
        graded: decisive,
        graded90: gradedPickCount(blended),
        sample: decisive ? `n = ${decisive}` : "n = 0",
        windows: blended.label,
        gradeKey: presented.grade.key,
        gradeName: presented.grade.name,
        sampleNote: presented.note ?? undefined,
      };
    })
    .sort((a, b) =>
      compareCappers(
        { title: a.title, fill: a.fill, graded90: a.graded90 ?? 0 },
        { title: b.title, fill: b.fill, graded90: b.graded90 ?? 0 },
      ),
    );
}

export function sportsOutcomes(): Outcome[] {
  return [
    ...(verifiedPicks as VerifiedPick[])
      .filter((pick) => !postTimeUnconfirmed(pick.posted_at))
      .map((pick) => asOutcome(pick.result, pick.event)),
    ...(fridayArchive.picks as FridayPick[]).map((pick) => asOutcome(pick.grade, pick.id)),
  ];
}

function money(value: number | null): string {
  if (value == null) return "—";
  return value.toFixed(2);
}

export function fintwitCallRows(cohort: string): BoardRow[] {
  return (fintwitBook.calls as FintwitCall[])
    .filter((call) => call.cohort === cohort)
    .map((call) => {
      const outcome = asOutcome(call.directionGrade, call.id);
      const tape =
        outcome === "pending"
          ? "no Monday open on the stored tape"
          : `${call.primary} Monday open ${money(call.mondayOpen)} vs Friday close ${money(call.ref)}`;
      return outcomeRow({
        id: call.id,
        lane: "Seeded",
        title: `${call.name} · ${call.direction} ${call.primary}`,
        detail: `${call.body} · ${tape}`,
        outcome,
      });
    });
}

export function fintwitCohortRows(): BoardRow[] {
  return fintwitBook.cohorts.map((cohort) => {
    const calls = (fintwitBook.calls as FintwitCall[]).filter((call) => call.cohort === cohort.slug);
    const counts = tally(calls.map((call) => asOutcome(call.directionGrade, call.id)));
    const graded = counts.win + counts.loss;
    return {
      id: cohort.slug,
      lane: "Seeded" as const,
      title: cohort.title,
      detail: cohort.summary,
      fill: hitFill(counts.win, counts.loss),
      graded,
      sample: graded === 0 ? "Open window" : recordLabel(counts.win, counts.loss),
    };
  });
}

export function fintwitOutcomes(): Outcome[] {
  return (fintwitBook.calls as FintwitCall[]).map((call) => asOutcome(call.directionGrade, call.id));
}

export function analystRows(): BoardRow[] {
  return analystRoster.analysts.map((analyst) => ({
    id: analyst.slug,
    lane: "Seeded" as const,
    title: analyst.name,
    detail: `${analyst.title} · ${analyst.bankName} · ${analyst.sector}`,
    fill: null,
    sample: `since ${analyst.startedYear}`,
  }));
}

export function bankRows(): BoardRow[] {
  return analystRoster.banks.map((bank) => ({
    id: bank.slug,
    lane: "Seeded" as const,
    title: bank.name,
    detail: `${bank.headquarters}. ${bank.description}`,
    fill: null,
    sample: "Seeded desk",
  }));
}

type CorpusPost = {
  id: string;
  account: string;
  text: string;
  postedAt: string;
  narrativeId: string | null;
};

export function gcbotNarrativeRows(): BoardRow[] {
  const posts = gcbotCorpus.posts as CorpusPost[];
  const accounts = new Map(gcbotCorpus.accounts.map((account) => [account.handle, account.name]));
  return gcbotCorpus.narratives
    .map((narrative) => {
      const related = posts
        .filter((post) => post.narrativeId === narrative.id)
        .sort((a, b) => a.postedAt.localeCompare(b.postedAt));
      const first = related[0];
      const speaker = first ? (accounts.get(first.account) ?? first.account) : "No post";
      const excerpt = first ? first.text : narrative.summary;
      return {
        count: related.length,
        row: {
          id: narrative.id,
          lane: "Seeded" as const,
          title: narrative.title,
          detail: `${narrative.topic}. ${narrative.summary} Earliest fixture: ${speaker} — ${excerpt}`,
          fill: null,
          sample: `n = ${related.length}`,
        },
      };
    })
    .sort((a, b) => b.count - a.count || a.row.title.localeCompare(b.row.title))
    .map((item) => item.row);
}

function demoSection(sector: Sector): BoardSection {
  return {
    id: `${sector.key}-demo`,
    label: "Demo fixtures",
    note: "Demo rows are fiction, labeled Demo.",
    rows: sector.fixtures.map(fixtureRow),
  };
}

function fixtureRow(row: Fixture): BoardRow {
  return {
    id: row.id,
    lane: row.lane,
    title: row.title,
    detail: row.detail,
    fill: row.fill,
    sample: row.sample,
  };
}

function sportsBook(sector: Sector): SectorBook {
  const counts = tally(sportsOutcomes());
  const fill = hitFill(counts.win, counts.loss);
  const verified = verifiedPickRows();
  const open = openPickRows();
  const unconfirmed = unconfirmedPickRows();
  const asOfDate = newYorkToday();
  const asOfLabel = formatNewYorkDate(asOfDate);
  return {
    sector,
    hero: {
      kind: "tube",
      fill,
      card: publicLedgerLine(counts),
      hint: `Decisive win rate on the timed public book, including the Fri Sep 18 archive. Voids and picks that are not graded yet stay out of the rate. ${unconfirmed.length} cards with no publish time stay out of this record. Pushes stay out of the rate. A single pick shows WIN, LOSS, PUSH, VOID, or Not graded yet. Capper cards use the recency blend.`,
    },
    liveHref: null,
    liveLabel: null,
    sections: [
      {
        id: "open-picks",
        label: "Open picks",
        note: `${open.length} picks that are not graded yet, newest game date first. Not graded yet is a status, not a grade; open picks stay out of the win rate.`,
        rows: open,
      },
      {
        id: "verified-cards",
        label: "Verified lane",
        note: `${verified.length} graded public free picks with a recorded clock time, newest game date first, recovered from data/verified-picks.json. Each card shows WIN, LOSS, PUSH, or VOID. It does not get a GC grade. Graded on the public finals stored with each card. A card with no American price uses even money (${boardPrice(null)}) for unit math. The result itself is the line. No paid odds API.`,
        rows: verified,
      },
      {
        id: "post-time-unconfirmed",
        label: "Post time unconfirmed",
        note: "These cards only say Published Sunday, September 20, 2026. The ProCappers page has no article:published_time, archive.org has no capture of the article, and no author social post with a clock time was found. Post-before-start is unproven. They stay out of Verified and out of capper GC scores and records. The stored result is unchanged.",
        rows: unconfirmed,
      },
      {
        id: "friday-archive",
        label: "Fri Sep 18 archive",
        note: "Public cards from Covers, Action Network, and ProCappers for Friday, September 18, 2026, graded with the recovered market grader against recorded finals. Two leans with no posted number stay VOID. The card shows that result, not a GC fill.",
        rows: fridayPickRows(),
      },
      {
        id: "public-cappers",
        label: "Public cappers",
        note: `Combined record for each name across the timed verified cards and the Friday archive. Cards with no publish time are excluded from these scores and records. If every window is empty, the card is PROVISIONAL with no score. PROVISIONAL until 10 graded picks in 90 days. STRONG is ${GRADE_BANDS.strongAt}% and above; below ${GRADE_BANDS.weakAt}% is WEAK. The card still shows the percentage. Windows count back from today in America/New_York, as of ${asOfLabel}.`,
        rows: publicCapperRows(asOfDate),
      },
      demoSection(sector),
    ],
  };
}

function analystsBook(sector: Sector): SectorBook {
  return {
    sector,
    hero: {
      kind: "count",
      value: String(ANALYSTS_LIVE_BOARD.analysts),
      card: `analysts\u00a0· ${ANALYSTS_LIVE_BOARD.banks}\u00a0banks\u00a0· ${ANALYSTS_LIVE_BOARD.calls}\u00a0calls`,
      hint: `${ANALYSTS_LIVE_BOARD.analysts} analysts, ${ANALYSTS_LIVE_BOARD.banks} banks, and ${ANALYSTS_LIVE_BOARD.calls} calls on the live ledger, through 27 Nov 2026. Price grades stay on the live ledger, so this hub does not invent a hit rate.`,
    },
    liveHref: ANALYSTS_URL,
    liveLabel: "Open the live Analysts ledger",
    sections: [
      {
        id: "analyst-roster",
        label: "Seeded analyst roster",
        note: "Fictional analysts from the Analysts seed. The live board grades their sample calls against historical split-adjusted closes. This table is the roster, not a regenerated price grade.",
        rows: analystRows(),
      },
      {
        id: "bank-roster",
        label: "Seeded desks",
        note: "Each desk is labeled as a sample franchise in the seed. The description is the seed copy, not a report on the bank.",
        rows: bankRows(),
      },
      demoSection(sector),
    ],
  };
}

function fintwitBookView(sector: Sector): SectorBook {
  const latest = fintwitBook.cohorts.find((cohort) => cohort.isLatest) ?? fintwitBook.cohorts[fintwitBook.cohorts.length - 1];
  return {
    sector,
    hero:
      FINTWIT_LIVE_BOARD.fill == null
        ? {
            kind: "count",
            value: FINTWIT_LIVE_BOARD.value,
            card: FINTWIT_LIVE_BOARD.card,
            hint: FINTWIT_LIVE_BOARD.hint,
          }
        : {
            kind: "tube",
            fill: FINTWIT_LIVE_BOARD.fill,
            card: FINTWIT_LIVE_BOARD.card,
            hint: FINTWIT_LIVE_BOARD.hint,
          },
    liveHref: FINTWIT_URL,
    liveLabel: "Open the live FinTwit ledger",
    sections: [
      {
        id: "fintwit-latest",
        label: `Latest seeded weekend · ${latest.title}`,
        note: latest.summary,
        rows: fintwitCallRows(latest.slug),
      },
      {
        id: "fintwit-cohorts",
        label: "Seeded weekends",
        note: "Five demo cohorts. The tube is the Monday-open hit rate. The September 7 cohort is Labor Day, so that window stays empty rather than copying an earlier print. This board grades Monday-open direction against the prior Friday close. The FinTwit site grades on the Monday 12:00 PM ET print and the Wednesday/Friday 4:00 PM ET closes.",
        rows: fintwitCohortRows(),
      },
      {
        id: "fintwit-accounts",
        label: "Seeded accounts",
        note: "Fictional handles from the FinTwit seed. Bios are the seed copy.",
        rows: fintwitBook.accounts.map((account) => ({
          id: account.handle,
          lane: "Seeded" as const,
          title: account.displayName,
          detail: `@${account.handle} · ${account.bio}`,
          fill: null,
          sample: account.posture,
        })),
      },
      demoSection(sector),
    ],
  };
}

function gcbotBook(sector: Sector): SectorBook {
  return {
    sector,
    hero: {
      kind: "count",
      value: String(GCBOT_LIVE_BOARD.posts),
      card: `posts\u00a0· ${GCBOT_LIVE_BOARD.narratives}\u00a0narratives\u00a0· ${GCBOT_LIVE_BOARD.accounts}\u00a0accounts`,
      hint: `${GCBOT_LIVE_BOARD.posts} real public posts across ${GCBOT_LIVE_BOARD.narratives} narratives and ${GCBOT_LIVE_BOARD.accounts} accounts on the live board, window Oct 4–${shortMonthDate(GCBOT_LIVE_BOARD.asOf)}. Clone speech and amplifier scores stay on the live GCBot board. This hub does not invent those scores.`,
    },
    liveHref: BOT_URL,
    liveLabel: "Open the live GCBot board",
    sections: [
      {
        id: "gcbot-narratives",
        label: "Fixture narratives",
        note: "Synthetic corpus recovered from the GCBot data file. Volume is the post count. A narrative with posts is not given a fake accuracy grade on this hub.",
        rows: gcbotNarrativeRows(),
      },
      demoSection(sector),
    ],
  };
}

export function sectorBook(key: SectorKey): SectorBook {
  const sector = sectors.find((item) => item.key === key);
  if (!sector) throw new Error(`Unknown sector ${key}`);
  if (key === "sports") return sportsBook(sector);
  if (key === "analysts") return analystsBook(sector);
  if (key === "fintwit") return fintwitBookView(sector);
  return gcbotBook(sector);
}

export function sectorBooks(): SectorBook[] {
  return sectors.map((sector) => sectorBook(sector.key));
}

export function hubStats() {
  const sports = tally(sportsOutcomes());
  const fintwit = tally(fintwitOutcomes());
  const sportsCards = sports.win + sports.loss + sports.push + sports.void + sports.pending;
  return {
    sportsCards,
    sportsRecord: recordLabel(sports.win, sports.loss, sports.push),
    sportsVoids: sports.void,
    sportsPending: sports.pending,
    sportsHitFill: hitFill(sports.win, sports.loss),
    analysts: analystRoster.analysts.length,
    banks: analystRoster.banks.length,
    tickers: analystRoster.tickers.length,
    fintwitPosts: fintwitBook.calls.length,
    fintwitRecord: recordLabel(fintwit.win, fintwit.loss, fintwit.push),
    fintwitOpen: fintwit.pending,
    fintwitHitFill: hitFill(fintwit.win, fintwit.loss),
    gcbotPosts: gcbotCorpus.posts.length,
    gcbotNarratives: gcbotCorpus.narratives.length,
    gcbotAccounts: gcbotCorpus.accounts.length,
  };
}
