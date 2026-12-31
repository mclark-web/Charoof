import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import DisclaimerPage from "@/app/disclaimer/page";
import HubPage from "@/app/page";
import SportsPage from "@/app/sports/page";
import { CapperPacks } from "./capper-packs";
import { SectorBoard } from "./sector-board";
import { SiteFooter } from "./site-footer";
import { fintwitWeekLabel, latestVerifiedGameDate, sectorBook, shortMonthDate, type BoardRow } from "@/lib/books";
import { formatFillTenths } from "@/lib/grade";
import { LIVE_BOARDS, sectorByKey } from "@/lib/sectors";
import { ANALYSTS_URL, BOT_URL, FINTWIT_URL, SPORTS_URL, sitePath } from "@/lib/site-urls";

const PLACEHOLDER = /TODO|TBD|placeholder|pending formation|\[.*LLC.*\]|@\w+\.\w+/;

describe("sports row chrome", () => {
  it("keeps the game date on one line and matches WIN/LOSS pill weight", () => {
    const html = renderToStaticMarkup(
      <SectorBoard
        book={{
          sector: sectorByKey("sports"),
          hero: { kind: "count", value: "1", hint: "hint", card: "card" },
          liveHref: null,
          liveLabel: null,
          sections: [
            {
              id: "open",
              label: "Open picks",
              note: "The pill says Not graded yet.",
              rows: [
                {
                  id: "open-1",
                  lane: "Verified",
                  title: "Atlanta Falcons +2.5",
                  detail: "NFL · Atlanta Falcons @ Tampa Bay Buccaneers · game October 5, 2026 · Not graded yet",
                  fill: null,
                  sample: "Open",
                  result: "PENDING",
                },
                {
                  id: "push-1",
                  lane: "Verified",
                  title: "Push card",
                  detail: "NFL · sample",
                  fill: null,
                  sample: "Push",
                  result: "PUSH",
                },
                {
                  id: "void-1",
                  lane: "Verified",
                  title: "Void card",
                  detail: "NFL · sample",
                  fill: null,
                  sample: "Void",
                  result: "VOID",
                },
              ],
            },
          ],
        }}
      />,
    );
    assert.match(html, /<span class="game-date">game October 5, 2026<\/span>/);
    assert.match(html, /result-pill pending">Not graded yet</);
    assert.match(html, /result-pill push">Push</);
    assert.match(html, /result-pill void">Void</);
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    assert.match(css, /\.game-date \{ white-space: nowrap; \}/);
    assert.match(css, /\.result-pill\.void,\s*\.result-pill\.push,\s*\.result-pill\.pending \{[^}]*font-weight: 650;/);
    assert.match(
      css,
      /\.result-pill\.void,\s*\.result-pill\.push,\s*\.result-pill\.pending \{\s*text-transform: none;\s*\}/,
    );
  });
});

describe("hub copy", () => {
  it("keeps GradedCalls in the tab title and drops the unused lockup", () => {
    const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
    const page = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    const brand = readFileSync(new URL("../BRAND.md", import.meta.url), "utf8");
    const errorPage = readFileSync(new URL("../app/global-error.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(layout, /chad|chud|charoof/i);
    assert.doesNotMatch(page, /chad|chud|charoof/i);
    assert.match(layout, /default: "GradedCalls"/);
    assert.match(readme, /WIN, LOSS, PUSH, VOID, or Not graded yet/);
    assert.match(brand, /Name: GradedCalls/);
    assert.doesNotMatch(readme, /charoof|chad|chud/i);
    assert.match(errorPage, /<title>This board failed to load · GradedCalls<\/title>/);
    assert.match(errorPage, /href=\{HUB_URL\}/);
    assert.match(errorPage, /title="Hub"/);
    assert.match(errorPage, />\s*Hub\s*</);
    assert.equal(existsSync(new URL("../public/gradedcalls-lockup.png", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/opengraph-image.png", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/opengraph-image.alt.txt", import.meta.url)), false);
    assert.equal(existsSync(new URL("../public/opengraph-image.png", import.meta.url)), true);
  });

  it("folds GC Scale into Method and drops the retired preview copy", () => {
    const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    const method = readFileSync(new URL("../app/method/page.tsx", import.meta.url), "utf8").replace(/\s+/g, " ");
    const disclaimer = readFileSync(new URL("../app/disclaimer/page.tsx", import.meta.url), "utf8").replace(/\s+/g, " ");
    const header = readFileSync(new URL("./site-header.tsx", import.meta.url), "utf8");
    const sitemap = readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
    const config = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
    assert.match(home, /GradePill grade="strong" name="STRONG"/);
    assert.match(home, /is \{GRADE_BANDS\.strongAt\}% and above\./);
    assert.match(home, /GradePill grade="provisional" name="PROVISIONAL"/);
    assert.match(home, /is from \{GRADE_BANDS\.weakAt\}% up to/);
    assert.match(home, /GradePill grade="weak" name="WEAK"/);
    assert.match(home, /is under \{GRADE_BANDS\.weakAt\}%\./);
    assert.match(home, /GradePill grade="exit" name="EXIT LIQUIDITY"/);
    assert.match(home, /label="GC Scale"/);
    assert.doesNotMatch(home, /How a call becomes a grade/);
    assert.doesNotMatch(home, /How the four grades work/);
    assert.equal((home.match(/Example: 72%/g) || []).length, 1);
    assert.doesNotMatch(home, /vertical vial|href="\/gc-scale"|href="\/analysts"|href="\/fintwit"|href="\/gcbot"|--gc-fill/);
    assert.match(method, /id="gc-scale"/);
    assert.match(method, /GC Scale is Grade Calibration: how much of the stated direction held\./);
    assert.match(method, /GC Scale grades how closely a call’s outcome matched its stated direction\./);
    assert.match(method, /\{GRADE_BANDS\.strongAt\}% and above/);
    assert.match(method, /\{GRADE_BANDS\.weakAt\}% up to \{GRADE_BANDS\.strongAt\}%/);
    assert.match(method, /under \{GRADE_BANDS\.weakAt\}%/);
    assert.match(method, /graded 0% =/);
    assert.match(method, /EXIT LIQUIDITY/);
    assert.match(method, /with empty glass/);
    assert.match(method, /An ungraded result reads Not graded yet\./);
    assert.match(method, /WIN, LOSS, PUSH, VOID, or Not graded yet\./);
    assert.doesNotMatch(method, /or Pending/);
    assert.doesNotMatch(method, /pending/i);
    assert.match(method, /Scores are rounded only for display; 69\.5% stays PROVISIONAL\./);
    assert.match(method, /A sample of 10 or more graded picks uses the same cutoffs\./);
    assert.match(method, /id="sports-score"/);
    const board = readFileSync(new URL("./board-table.tsx", import.meta.url), "utf8");
    assert.match(board, /sitePath\("\/method#sports-score"\)/);
    const packs = readFileSync(new URL("./capper-packs.tsx", import.meta.url), "utf8");
    assert.match(packs, /sitePath\("\/method#sports-score"\)/);
    assert.match(board, /How capper scores are built/);
    assert.match(method, /weighted 40 \/ 30 \/ 20 \/ 10/);
    assert.match(method, /\{PROVISIONAL_SAMPLE_NOTE\}/);
    const recency = readFileSync(new URL("../lib/recency.ts", import.meta.url), "utf8");
    assert.match(
      recency,
      /Cappers show PROVISIONAL until they have 10 graded picks in the last 90 days; this overrides every band: STRONG, WEAK, and EXIT LIQUIDITY\./,
    );
    assert.doesNotMatch(method, /vertical vial|horizontal tube|--gc-fill/);
    assert.match(disclaimer, /the home cards link to the live ledgers/);
    assert.match(disclaimer, /Demo rows are fiction, labeled Demo\./);
    assert.match(disclaimer, /Hub card counts are a dated snapshot of each live board\u2019s own ledger/);
    assert.match(disclaimer, /Sports is as of \{sportsAsOf\}/);
    assert.match(disclaimer, /Analysts is as of \{analystsDate\}/);
    assert.match(disclaimer, /The FinTwit home card is the week of \{fintwitWeek\}/);
    assert.match(disclaimer, /GCBot is as of \{gcbotDate\}/);
    assert.match(disclaimer, /the home cards link to the live ledgers/);
    assert.doesNotMatch(disclaimer, /live ledger counts/);
    assert.equal((disclaimer.match(/\[text-wrap:pretty\]/g) ?? []).length, 3);
    assert.match(disclaimer, /Analyst calls are sourced from public analyst rating tables and news reports/);
    assert.match(disclaimer, /GradedCalls is not affiliated with any analyst or firm/);
    assert.equal((disclaimer.match(/paid odds API/g) ?? []).length, 1);
    assert.doesNotMatch(disclaimer, /each page links to the live ledger/);
    assert.doesNotMatch(disclaimer, /seeded roster|fictional sample desks|synthetic corpus|fixture book/);
    assert.doesNotMatch(header, /Sign in|\/sign-in|\/gc-scale/);
    assert.doesNotMatch(header, /href: "\/analysts"|href: "\/fintwit"|href: "\/gcbot"/);
    assert.match(header, /href: HUB_URL, label: "Hub"/);
    assert.match(header, /href: SPORTS_URL, label: "Sports"/);
    assert.match(header, /LIVE_BOARDS/);
    assert.match(header, /sitePath\("\/method"\), label: "Method"/);
    const nav = header.slice(header.indexOf("const NAV"));
    assert.ok(nav.indexOf('label: "Hub"') < nav.indexOf('label: "Sports"'));
    assert.ok(nav.indexOf('label: "Sports"') < nav.indexOf("LIVE_BOARDS"));
    assert.ok(nav.indexOf("LIVE_BOARDS") < nav.indexOf('label: "Method"'));
    assert.deepEqual(
      LIVE_BOARDS.map((board) => board.label),
      ["Analysts", "FinTwit", "GCBot"],
    );
    assert.deepEqual(
      LIVE_BOARDS.map((board) => board.href),
      [ANALYSTS_URL, FINTWIT_URL, BOT_URL],
    );
    const footerHtml = renderToStaticMarkup(<SiteFooter />);
    assert.ok(footerHtml.includes(`href="${ANALYSTS_URL}"`));
    assert.ok(footerHtml.includes(`href="${FINTWIT_URL}"`));
    assert.ok(footerHtml.includes(`href="${BOT_URL}"`));
    assert.ok(footerHtml.includes(`href="${sitePath("/disclaimer")}"`));
    assert.doesNotMatch(footerHtml, /vercel\.app/i);
    assert.doesNotMatch(footerHtml, /href="\/analysts"|href="\/fintwit"|href="\/gcbot"/);
    assert.ok(footerHtml.indexOf("Analysts") < footerHtml.indexOf("FinTwit"));
    assert.ok(footerHtml.indexOf("FinTwit") < footerHtml.indexOf("GCBot"));
    assert.ok(footerHtml.indexOf("GCBot") < footerHtml.indexOf("Method"));
    assert.match(sitemap, /"\/sports"/);
    assert.doesNotMatch(sitemap, /\/analysts|\/fintwit|\/gcbot|\/gc-scale|\/sign-in/);
    assert.doesNotMatch(home, /SectorBoard/);
    assert.match(home, /SectorCard/);
    assert.match(home, /book\.sector\.key === "sports"/);
    assert.doesNotMatch(config, /source: "\/sports"/);
    assert.match(config, /source: "\/analysts"/);
    assert.match(config, /source: "\/fintwit"/);
    assert.match(config, /source: "\/gcbot"/);
    const sportsPage = readFileSync(new URL("../app/sports/page.tsx", import.meta.url), "utf8");
    const rootLayout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
    assert.match(sportsPage, /SectorBoard/);
    assert.match(sportsPage, /canonical: SPORTS_URL/);
    assert.match(rootLayout, /metadataBase: new URL\(SITE_URL\)/);
    assert.equal(existsSync(new URL("../app/sports/page.tsx", import.meta.url)), true);
    assert.equal(existsSync(new URL("../components/gc-scale-view.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/gc-scale/page.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/analysts/page.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/fintwit/page.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/gcbot/page.tsx", import.meta.url)), false);
    assert.equal(existsSync(new URL("../app/sign-in/page.tsx", import.meta.url)), false);
  });

  it("keeps the disclaimer in the site footer and off the attorney-review note", () => {
    const disclaimer = readFileSync(new URL("../app/disclaimer/page.tsx", import.meta.url), "utf8").replace(/\s+/g, " ");
    const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
    const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    const footerHtml = renderToStaticMarkup(<SiteFooter />);
    assert.match(layout, /<SiteFooter \/>/);
    assert.ok(footerHtml.includes(`href="${sitePath("/disclaimer")}"`));
    assert.match(footerHtml, />Disclaimer</);
    assert.match(home, /DisclaimerNotice/);
    assert.match(disclaimer, /is not a registered investment adviser/);
    assert.match(disclaimer, /does not create a fiduciary/);
    assert.match(disclaimer, /Past performance does not guarantee future results/);
    assert.match(disclaimer, /1-800-GAMBLER/);
    assert.match(disclaimer, /A dedicated dispute channel is coming/);
    assert.match(disclaimer, /Each call links to its original source so you can verify it/);
    assert.doesNotMatch(disclaimer, /href="\/contact"/);
    assert.match(disclaimer, /the GradedCalls team/);
    assert.match(disclaimer, /week of \{fintwitWeek\} graded calls/);
    assert.match(disclaimer, /records page views, the page URL, the referrer, approximate geolocation/);
    assert.match(disclaimer, /device, operating system, and browser/);
    assert.match(disclaimer, /It does not set cookies/);
    assert.doesNotMatch(disclaimer, /does not include an analytics package/);
    const rendered = renderToStaticMarkup(<DisclaimerPage />);
    assert.match(rendered, new RegExp(`Sports is as of ${shortMonthDate(latestVerifiedGameDate())}`));
    assert.match(rendered, new RegExp(`week of ${fintwitWeekLabel()}`));
    assert.match(rendered, /GCBot is as of Dec 6, 2026/);
    assert.match(rendered, /Last updated December 30, 2026/);
    assert.match(rendered, /records page views, the page URL, the referrer, approximate geolocation/);
    assert.match(rendered, /It does not set cookies/);
    assert.doesNotMatch(rendered, /Oct 20, 2026|Oct 19, 2026|week of Nov 16/);
    assert.match(disclaimer, /does not grade calls on this hub/);
    assert.doesNotMatch(disclaimer, /uses the live graded calls/);
    assert.match(disclaimer, /Commonwealth of Pennsylvania/);
    assert.match(disclaimer, /Last updated \{updatedLabel\}/);
    assert.match(disclaimer, /localStorage/);
    assert.match(disclaimer, /as-is/);
    assert.doesNotMatch(disclaimer, /attorney|template|placeholder/i);
    assert.doesNotMatch(disclaimer, /charoof|chad|chud/i);
    assert.doesNotMatch(disclaimer, PLACEHOLDER);
    const notice = readFileSync(new URL("./disclaimer-notice.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    assert.match(layout, /tabIndex=\{-1\}/);
    assert.match(home, /id="sectors" tabIndex=\{-1\}/);
    assert.match(notice, /getElementById\("sectors"\) \?\? document\.getElementById\("content"\)/);
    assert.match(notice, /focusVisible: true/);
    assert.match(css, /#sectors \{ width: fit-content; \}/);
    assert.match(css, /#sectors:focus-visible \{ outline: 2px solid var\(--orange\); outline-offset: 4px; border-radius: 6px; \}/);
  });

  it("rejects placeholder contact copy in the disclaimer output", () => {
    const html = renderToStaticMarkup(<DisclaimerPage />);
    const contact = readFileSync(new URL("../app/contact/page.tsx", import.meta.url), "utf8").replace(/\s+/g, " ");
    assert.doesNotMatch(html, PLACEHOLDER);
    assert.doesNotMatch(visibleText(html), /pending/i);
    assert.match(html, /A dedicated dispute channel is coming/);
    assert.match(html, /Each call links to its original source so you can verify it/);
    assert.doesNotMatch(html, /href="\/contact"/);
    assert.match(html, /Last updated December 30, 2026/);
    assert.match(html, /Vercel Web Analytics/);
    assert.doesNotMatch(html, /does not include an analytics package/);
    assert.match(html, /the GradedCalls team/);
    assert.match(contact, /A dedicated dispute channel is coming/);
    assert.match(contact, /Each call links to its original source so you can verify it/);
    assert.match(contact, /sitePath\("\/method"\)/);
    assert.doesNotMatch(contact, /account desk|href="\/disclaimer"/);
    assert.doesNotMatch(contact, PLACEHOLDER);
  });
});

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function visibleText(markup: string) {
  return markup.replace(/<[^>]*>/g, " ");
}

describe("hub board cards", () => {
  it("links four boards from the hub and keeps the ledger on /sports", () => {
    const home = renderToStaticMarkup(<HubPage />);
    const sports = renderToStaticMarkup(<SportsPage />);
    const analysts = home.indexOf(">Analysts<");
    const fintwit = home.indexOf(">FinTwit<");
    const sportsCard = home.indexOf(">Sports<");
    const gcbot = home.indexOf(">GCBot<");
    assert.ok(analysts > -1 && analysts < fintwit && fintwit < sportsCard && sportsCard < gcbot);
    const sportsHref = `href="${SPORTS_URL}"`;
    const sportsLink = home.slice(home.indexOf(sportsHref), home.indexOf(sportsHref) + 1500);
    assert.match(sportsLink, /<h2>Sports<\/h2>/);
    assert.match(sportsLink, /1102–1017–1 · 2 void · 0 not graded yet/);
    assert.doesNotMatch(home, /Public cappers|Total record|>Open picks</);
    const record = sports.indexOf("2122 public picks · 1102–1017–1 · 2 void · 0 not graded yet");
    const cappers = sports.indexOf(">Best<");
    const open = sports.indexOf("Open picks");
    assert.ok(record > -1 && record < cappers && cappers < open);
    assert.match(sports, />Total record</);
    assert.equal((sports.match(/<h1[ >]/g) ?? []).length, 1);
    assert.match(sports, /<h1 class="section-label" id="sports">Sports<\/h1>/);
    assert.doesNotMatch(home, /Sports picks are the record on this hub/);
    assert.ok(home.includes(`href="${ANALYSTS_URL}"`));
    assert.ok(home.includes(`href="${FINTWIT_URL}"`));
    assert.ok(home.includes(`href="${BOT_URL}"`));
    assert.doesNotMatch(home, /vercel\.app/i);
    const homePlain = home.replace(/\u00a0/g, " ").replace(/\u2011/g, "-");
    assert.match(homePlain, /analysts · 58 banks · 516 calls/);
    assert.match(homePlain, />155</);
    assert.doesNotMatch(homePlain, /37 firms/);
    assert.match(homePlain, /2 graded calls · week of Nov 30, 2026 · 17-account watchlist/);
    assert.match(home, /aria-label="GC Scale 48%, PROVISIONAL"/);
    assert.match(home, /gc-pct">48%</);
    assert.doesNotMatch(homePlain, /week of Nov 16, 2026/);
    assert.doesNotMatch(homePlain, /week of Sep 21, 2026/);
    assert.match(homePlain, />27469</);
    assert.match(homePlain, /posts · 22 narratives · 2939 accounts/);
    assert.doesNotMatch(homePlain, /27469 posts/);
    assert.doesNotMatch(homePlain, />15803</);
    assert.doesNotMatch(homePlain, /fixture posts|synthetic corpus/);
    assert.match(home, /gc-pct">72%</);
    assert.doesNotMatch(home, /gc-pct">78%/);
    assert.doesNotMatch(home, /gc-pct">32%/);
    assert.doesNotMatch(home, /gc-pct">33%/);
    assert.doesNotMatch(home, /gc-pct">9%</);
    assert.match(home, /gc-grade-tag strong">STRONG/);
    assert.match(home, /gc-grade-tag weak">WEAK/);
    assert.doesNotMatch(visibleText(home), /pending/i);
    assert.doesNotMatch(visibleText(sports), /pending/i);
    assert.doesNotMatch(home, /seeded posts|seeded book|54%/);
  });
});

describe("hub sports ledger", () => {
  it("puts the total record and capper cards above the pick rows", () => {
    const book = sectorBook("sports");
    const html = renderToStaticMarkup(<SectorBoard book={book} />);
    const record = html.indexOf("2122 public picks · 1102–1017–1 · 2 void · 0 not graded yet");
    const best = html.indexOf(">Best<");
    const worst = html.indexOf(">Worst<");
    const middle = html.indexOf("Show the middle");
    const less = html.indexOf("Show less");
    const building = html.indexOf("Still building a record");
    const graded = html.indexOf("How this is graded");
    const open = html.indexOf("Open picks");
    const verified = html.indexOf("Verified lane");
    assert.ok(record > -1 && record < best && best < worst && worst < middle && middle < less);
    assert.ok(less < building && building < graded && graded < open && open < verified);
    assert.match(html, />Total record</);
    assert.match(
      html,
      /Best and Worst are the top and bottom 30% of cappers with 10\+ graded picks in the last 90 days\. The pill is the grade: STRONG 70\+, PROVISIONAL 40–69\.9, WEAK under 40\. As of /,
    );
    assert.match(html, /<details class="pack-details">[\s\S]*Show the middle/);
    assert.match(html, /<summary>How this is graded<\/summary>/);
    assert.match(html, /<summary>Still building a record<\/summary>/);
    assert.match(html, /WIN, LOSS, PUSH, VOID, or Not graded yet/);
    assert.doesNotMatch(html, /result-pill pending">Not graded yet</);
    assert.doesNotMatch(html, /result-pill pending">Pending</);
    assert.doesNotMatch(html, /Not final/);
    assert.match(html, /Show \d+ more/);
    const capperRows = book.sections.find((section) => section.id === "public-cappers")?.rows ?? [];
    assert.ok(capperRows.length > 8);
    assert.match(html, new RegExp(escapeRegExp(capperRows[capperRows.length - 1]?.title ?? "missing")));
    const verifiedRows = book.sections.find((section) => section.id === "verified-cards")?.rows ?? [];
    const shown = new Set(verifiedRows.slice(0, 8).map((row) => row.title));
    const hidden = verifiedRows.slice(8).find((row) => !shown.has(row.title));
    assert.ok(hidden);
    const hiddenTitle = escapeRegExp(hidden?.title ?? "missing");
    assert.match(html, new RegExp(escapeRegExp(verifiedRows[0]?.title ?? "missing")));
    const visibleHtml = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
    assert.doesNotMatch(visibleHtml, new RegExp(hiddenTitle));
    assert.match(html, new RegExp(`<noscript>[\\s\\S]*${hiddenTitle}`));
    const jon = capperRows.find((row) => row.title === "Jon Metler");
    const joe = capperRows.find((row) => row.title === "Joe Osborne");
    assert.ok(jon?.fill != null && joe?.fill != null);
    const jonShown = formatFillTenths(jon.fill);
    const joeShown = formatFillTenths(joe.fill);
    assert.match(jonShown, /^\d+\.\d$/);
    assert.match(joeShown, /^\d+\.\d$/);
    assert.match(html, new RegExp(`Jon Metler[\\s\\S]*?gc-pct">${jonShown.replace(".", "\\.")}%</`));
    assert.match(html, new RegExp(`Joe Osborne[\\s\\S]*?gc-pct">${joeShown.replace(".", "\\.")}%</`));
    assert.doesNotMatch(html, new RegExp(`Jon Metler[\\s\\S]*?gc-pct">${Math.round(jon.fill)}%</`));
    assert.doesNotMatch(html, new RegExp(`Joe Osborne[\\s\\S]*?gc-pct">${Math.round(joe.fill)}%</`));
    const hero = html.slice(html.indexOf('class="gc-scale is-hero'), html.indexOf(">Best<"));
    assert.match(hero, /gc-pct">52%</);
    assert.doesNotMatch(hero, /gc-pct">52\.0%</);
  });
});

function capperRow(id: string, title: string, fill: number, graded90: number): BoardRow {
  return {
    id,
    lane: "Verified",
    title,
    detail: "record",
    fill,
    graded90,
    sample: `n = ${graded90}`,
    gradeKey: "provisional",
    gradeName: "PROVISIONAL",
  };
}

describe("capper pack empty state", () => {
  const sector = sectorByKey("sports");
  const emptyCopy = "No capper has 10+ graded picks in the last 90 days yet.";

  function html(rows: BoardRow[]) {
    return renderToStaticMarkup(<CapperPacks rows={rows} note="note" sector={sector} hint="hint" />);
  }

  it("shows the empty line once and hides Worst until two cappers are ranked", () => {
    const none = html([]);
    assert.equal(none.split(emptyCopy).length - 1, 1);
    assert.doesNotMatch(none, />Worst</);
    assert.match(none, />Best</);

    const short = html([capperRow("short", "Short sample", 99, 3)]);
    assert.equal(short.split(emptyCopy).length - 1, 1);
    assert.doesNotMatch(short, />Worst</);
    assert.match(short, /Still building a record/);
    assert.match(short, />Short sample</);

    const only = html([capperRow("only", "Only", 70, 12)]);
    assert.doesNotMatch(only, /No capper has 10\+/);
    assert.doesNotMatch(only, />Worst</);
    assert.match(only, />Only</);

    const pair = html([capperRow("high", "High", 80, 12), capperRow("low", "Low", 20, 12)]);
    assert.match(pair, />Best</);
    assert.match(pair, />Worst</);
    assert.match(pair, />High</);
    assert.match(pair, />Low</);
    assert.doesNotMatch(pair, /No capper has 10\+/);
  });
});
