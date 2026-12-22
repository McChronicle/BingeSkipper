
/**
 * [data-uia="player-skip-intro"] is the attribute for the "Skip Intro" button
 * [data-uia="player-skip-recap"] is the attribute for the "Skip Recap" button
 * [data-uia="next-episode-seamless-button"] is the attribute for the "Next Episode" button (not draining)
 * [data-uia="next-episode-seamless-button-draining"] is the attribute for the "Next Episode" button (draining)
 * [data-uia="interrupt-autoplay-continue"] is the attribute for the "Continue Watching" button
 */

import { ConfigKey } from "./config";
import { config } from "./storage";

const BUTTONS: ReadonlyMap<string, ConfigKey> = new Map<string, ConfigKey>([
    ["player-skip-intro", "skipIntro"],
    ["player-skip-recap", "skipRecap"],
    ["next-episode-seamless-button", "autoClickNextEpisode"],
    ["next-episode-seamless-button-draining", "autoClickNextEpisode"],
    ["interrupt-autoplay-continue", "autoClickContinueWatching"],
]);

// a single selector for all buttons, so that the page is only searched once per check
const BUTTON_SELECTOR: string = [...BUTTONS.keys()].map((uia: string) => `[data-uia='${uia}']`).join(", ");

// Netflix changes the page many times per second, so search it at most once per interval
const CHECK_INTERVAL_MS: number = 100;

// a button stays on the page for a moment after it was clicked, only click again if it is still there after this time
const CLICK_COOLDOWN_MS: number = 1000;

// the button of the previous episode can still be there when the next one has already started
const NEXT_EPISODE_COOLDOWN_MS: number = 10_000;

const lastClicks: Map<ConfigKey, number> = new Map<ConfigKey, number>();
let finishedEpisode: string | undefined;
let lastCheck: number = -Infinity;
let scheduledCheck: ReturnType<typeof setTimeout> | undefined;

function clickButtons(): void {
    clearTimeout(scheduledCheck);
    scheduledCheck = undefined;

    const now: number = performance.now();
    lastCheck = now;

    let nextCheckDelay: number = Infinity;
    document.querySelectorAll<HTMLElement>(BUTTON_SELECTOR).forEach((button: HTMLElement) => {
        const key: ConfigKey | undefined = BUTTONS.get(button.dataset["uia"] ?? "");
        if (key === undefined || !config[key]) {
            return;
        }
        const isNextEpisode: boolean = key === "autoClickNextEpisode";
        // a second click could skip a whole episode, so there is no second attempt
        if (isNextEpisode && finishedEpisode === currentEpisode()) {
            return;
        }
        const cooldown: number = isNextEpisode ? NEXT_EPISODE_COOLDOWN_MS : CLICK_COOLDOWN_MS;
        const remainingCooldown: number = (lastClicks.get(key) ?? -Infinity) + cooldown - now;
        if (remainingCooldown > 0) {
            nextCheckDelay = Math.min(nextCheckDelay, remainingCooldown);
            return;
        }
        if (isNextEpisode) {
            finishedEpisode = currentEpisode();
        }
        lastClicks.set(key, now);
        button.click();
    });

    if (nextCheckDelay !== Infinity) {
        scheduledCheck = setTimeout(clickButtons, nextCheckDelay);
    }
}

/**
 * The address contains the id of the episode. The video source is included as well, so that the next episode is
 * also recognized if Netflix should stop updating the address.
 */
function currentEpisode(): string {
    return `${location.pathname} ${document.querySelector("video")?.currentSrc ?? ""}`;
}

function onMutation(): void {
    const elapsed: number = performance.now() - lastCheck;
    if (elapsed >= CHECK_INTERVAL_MS) {
        clickButtons();
    } else {
        scheduledCheck ??= setTimeout(clickButtons, CHECK_INTERVAL_MS - elapsed);
    }
}

const observer: MutationObserver = new MutationObserver(onMutation);
observer.observe(document.body, { childList: true, subtree: true });

// a button may already be on the page before the observer was started
clickButtons();
