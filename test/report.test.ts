import { DEFAULT_CONFIG } from "../src/config";
import { PageInfo, ReportDetails, createReportUrl } from "../src/report";

const page: PageInfo = { isPlayerPage: true, buttons: ["control-next", "player-skip-intro"], clicks: { skipIntro: "fallback" } };
const details: ReportDetails = { version: "1.2.3", browser: "Test & Browser #1", language: "de", config: DEFAULT_CONFIG, page };

function bodyOf(url: string): string {
    return [...new URL(url).searchParams].find(([name]) => name.startsWith("entry."))?.[1] ?? "";
}

test("opens the form", () => {
    expect(createReportUrl(details)).toMatch(/^https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform\?/);
});

test("contains all details", () => {
    const body = bodyOf(createReportUrl(details));
    for (const text of ["1.2.3", "Test & Browser #1", "Language: de", "skipRecap=true", "Page: player", "skipIntro=fallback", "control-next\nplayer-skip-intro"]) {
        expect(body).toContain(text);
    }
});

test("works without a Netflix page", () => {
    expect(bodyOf(createReportUrl({ ...details, page: undefined }))).toContain("not a Netflix page");
});

test("stays short enough for an address", () => {
    const buttons = Array.from({ length: 1000 }, (_, i) => `button-${i} .watch-video--button`);
    expect(createReportUrl({ ...details, page: { ...page, buttons } }).length).toBeLessThan(8000);
});
