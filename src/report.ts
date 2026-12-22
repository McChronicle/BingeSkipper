import { Configuration } from "./config";
import { Detection } from "./buttons";

const NEW_ISSUE_URL: string = "https://github.com/McChronicle/BingeSkipper/issues/new";

// GitHub rejects addresses that are too long
const MAX_BUTTONS_LENGTH: number = 3000;

export const PAGE_INFO_REQUEST: string = "getPageInfo";

export type PageInfo = {
    isPlayerPage: boolean,
    buttons: string[],
    clicks: { [key: string]: Detection },
};

export type ReportDetails = {
    version: string,
    browser: string,
    language: string,
    config: Configuration,
    // missing if the current tab is not a Netflix page
    page: PageInfo | undefined,
};

/**
 * Creates the address of a prefilled GitHub issue. Nothing is sent until the user submits the issue there.
 */
export function createReportUrl(details: ReportDetails): string {
    const body: string = [
        "**What went wrong?**",
        "<!-- For example: \"Skip Intro\" was shown, but not clicked -->",
        "",
        "",
        "**Details**",
        "<!-- Filled in automatically, please check before you submit: this report is public -->",
        `- Version: ${details.version}`,
        `- Browser: ${details.browser}`,
        `- Language: ${details.language}`,
        `- Settings: ${formatEntries(details.config)}`,
        ...describePage(details.page),
    ].join("\n");
    return `${NEW_ISSUE_URL}?${new URLSearchParams({ title: "Problem: ", body })}`;
}

function describePage(page: PageInfo | undefined): string[] {
    if (page === undefined) {
        return ["- Page: not a Netflix page, or the page was not reloaded after an update"];
    }
    return [
        `- Page: ${page.isPlayerPage ? "player" : "other Netflix page"}`,
        `- Clicked so far: ${formatEntries(page.clicks) || "nothing"}`,
        "- Buttons on the page:",
        "```",
        page.buttons.join("\n").slice(0, MAX_BUTTONS_LENGTH),
        "```",
    ];
}

function formatEntries(entries: { [key: string]: unknown }): string {
    return Object.entries(entries).map(([key, value]: [string, unknown]) => `${key}=${value}`).join(", ");
}
