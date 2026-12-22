import { Configuration } from "./config";
import { Detection } from "./buttons";

// the answers go to the Google account of the owner of the form
const FORM_URL: string = "https://docs.google.com/forms/d/e/1FAIpQLSf7XKehWK5UH1TkWN7ZOXaybMZRvS0L-FBkpxIcIQjNQwMojg/viewform";
// field "Technical details"
const DETAILS_FIELD: string = "entry.258485558";

// addresses that are too long get rejected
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
 * Creates the address of a prefilled Google form. Nothing is sent until the user submits the form there.
 */
export function createReportUrl(details: ReportDetails): string {
    const text: string = [
        `Version: ${details.version}`,
        `Browser: ${details.browser}`,
        `Language: ${details.language}`,
        `Settings: ${formatEntries(details.config)}`,
        ...describePage(details.page),
    ].join("\n");
    return `${FORM_URL}?${new URLSearchParams({ usp: "pp_url", [DETAILS_FIELD]: text })}`;
}

function describePage(page: PageInfo | undefined): string[] {
    if (page === undefined) {
        return ["Page: not a Netflix page, or the page was not reloaded after an update"];
    }
    return [
        `Page: ${page.isPlayerPage ? "player" : "other Netflix page"}`,
        `Clicked so far: ${formatEntries(page.clicks) || "nothing"}`,
        "Buttons on the page:",
        page.buttons.join("\n").slice(0, MAX_BUTTONS_LENGTH),
    ];
}

function formatEntries(entries: { [key: string]: unknown }): string {
    return Object.entries(entries).map(([key, value]: [string, unknown]) => `${key}=${value}`).join(", ");
}
