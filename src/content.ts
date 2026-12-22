import { Detection, FoundButton, describeButtons, findButtons, isPlayerPage } from "./buttons";
import { ConfigKey } from "./config";
import { PAGE_INFO_REQUEST, PageInfo } from "./report";
import { config } from "./storage";

// Netflix changes the page many times per second, so search it at most once per interval
const CHECK_INTERVAL_MS: number = 100;

// a button stays on the page for a moment after it was clicked, only click again if it is still there after this time
const CLICK_COOLDOWN_MS: number = 1000;

// the button of the previous episode can still be there when the next one has already started
const NEXT_EPISODE_COOLDOWN_MS: number = 10_000;

// a "Next Episode" button that was only found by the fallback is not trusted before the end of the episode
const END_OF_EPISODE_S: number = 60;

const END_OF_EPISODE_CHECK_MS: number = 1000;

const lastClicks: Map<ConfigKey, number> = new Map<ConfigKey, number>();
const lastDetections: Map<ConfigKey, Detection> = new Map<ConfigKey, Detection>();
let finishedEpisode: string | undefined;
let lastCheck: number = -Infinity;
let scheduledCheck: ReturnType<typeof setTimeout> | undefined;

function clickButtons(): void {
    clearTimeout(scheduledCheck);
    scheduledCheck = undefined;

    const now: number = performance.now();
    lastCheck = now;

    let nextCheckDelay: number = Infinity;
    findButtons((key: ConfigKey) => config[key]).forEach(({ key, element, detection }: FoundButton) => {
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
        if (isNextEpisode && detection === "fallback" && !isEndOfEpisode()) {
            nextCheckDelay = Math.min(nextCheckDelay, END_OF_EPISODE_CHECK_MS);
            return;
        }
        if (isNextEpisode) {
            finishedEpisode = currentEpisode();
        }
        lastClicks.set(key, now);
        lastDetections.set(key, detection);
        element.click();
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

function isEndOfEpisode(): boolean {
    const video: HTMLVideoElement | null = document.querySelector("video");
    // the duration is NaN until the video is loaded, which makes this comparison false
    return video !== null && video.duration - video.currentTime <= END_OF_EPISODE_S;
}

function onMutation(): void {
    const elapsed: number = performance.now() - lastCheck;
    if (elapsed >= CHECK_INTERVAL_MS) {
        clickButtons();
    } else {
        scheduledCheck ??= setTimeout(clickButtons, CHECK_INTERVAL_MS - elapsed);
    }
}

// the popup asks for this when the user reports a problem
chrome.runtime.onMessage.addListener((message: unknown, _sender: chrome.runtime.MessageSender, sendResponse: (response: PageInfo) => void) => {
    if (message === PAGE_INFO_REQUEST) {
        sendResponse({ isPlayerPage: isPlayerPage(), buttons: describeButtons(), clicks: Object.fromEntries(lastDetections) });
    }
});

const observer: MutationObserver = new MutationObserver(onMutation);
observer.observe(document.body, { childList: true, subtree: true });

// a button may already be on the page before the observer was started
clickButtons();
