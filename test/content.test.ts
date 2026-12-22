/**
 * @jest-environment jsdom
 * @jest-environment-options {"url": "https://www.netflix.com/"}
 */
import { Configuration, DEFAULT_CONFIG } from "../src/config";

type ShownButton = { element: HTMLElement, click: jest.Mock };

const FALLBACK_SEARCH = "button, [role='button']";

let config: Configuration;
let mutate: () => void;
let requestPageInfo: () => unknown;
let video: { currentTime: number, duration: number, currentSrc: string };

function show(uia: string | undefined, { label = "", ariaLabel = "", className = "", tag = "button" } = {}): ShownButton {
    const element = document.createElement(tag);
    if (uia !== undefined) {
        element.dataset["uia"] = uia;
    }
    if (ariaLabel !== "") {
        element.setAttribute("aria-label", ariaLabel);
    }
    element.className = className;
    element.textContent = label;
    const click = jest.fn();
    element.addEventListener("click", click);
    document.body.append(element);
    return { element, click };
}

function hideAll(): void {
    document.querySelectorAll("button").forEach((button) => button.remove());
}

function startContentScript(): void {
    jest.isolateModules(() => {
        jest.doMock("../src/storage", () => ({ config }));
        require("../src/content");
    });
}

function goTo(path: string): void {
    history.pushState(null, "", path);
}

beforeEach(() => {
    jest.useFakeTimers();
    config = { ...DEFAULT_CONFIG };
    goTo("/watch/1");
    document.body.innerHTML = "<video></video>";
    video = { currentTime: 1000, duration: 3000, currentSrc: "blob:1" };
    for (const property of ["currentTime", "duration", "currentSrc"] as const) {
        Object.defineProperty(document.querySelector("video"), property, { get: () => video[property] });
    }
    // jsdom has no layout, so every element would count as invisible
    Element.prototype.getClientRects = function () { return (this.classList.contains("hidden") ? [] : [{}]) as any; };
    (globalThis as any).MutationObserver = class {
        constructor(callback: () => void) { mutate = callback; }
        observe(): void { }
    };
    (globalThis as any).chrome = {
        runtime: {
            onMessage: {
                addListener: (listener: any) => {
                    requestPageInfo = () => {
                        const sendResponse = jest.fn();
                        listener("getPageInfo", {}, sendResponse);
                        return sendResponse.mock.calls[0][0];
                    };
                }
            }
        }
    };
});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
});

const allButtons: [string, keyof Configuration][] = [
    ["player-skip-intro", "skipIntro"],
    ["player-skip-recap", "skipRecap"],
    ["next-episode-seamless-button", "autoClickNextEpisode"],
    ["next-episode-seamless-button-draining", "autoClickNextEpisode"],
    ["interrupt-autoplay-continue", "autoClickContinueWatching"],
];

test.each(allButtons)("clicks %p", (uia) => {
    startContentScript();
    jest.advanceTimersByTime(5000);
    const button = show(uia);
    mutate();
    expect(button.click).toHaveBeenCalledTimes(1);
});

test.each(allButtons)("does not click %p when %p is disabled", (uia, key) => {
    config[key] = false;
    startContentScript();
    const button = show(uia);
    mutate();
    jest.advanceTimersByTime(5000);
    expect(button.click).not.toHaveBeenCalled();
});

test("clicks a button that is already on the page at start", () => {
    const button = show("player-skip-intro");
    startContentScript();
    expect(button.click).toHaveBeenCalledTimes(1);
});

test("clicks only once while the button is being removed", () => {
    startContentScript();
    jest.advanceTimersByTime(5000);
    const button = show("next-episode-seamless-button");
    for (let i = 0; i < 50; i++) {
        mutate();
        jest.advanceTimersByTime(10);
    }
    hideAll();
    jest.advanceTimersByTime(5000);
    expect(button.click).toHaveBeenCalledTimes(1);
});

test("does not click both variants of the next episode button", () => {
    startContentScript();
    jest.advanceTimersByTime(5000);
    const first = show("next-episode-seamless-button");
    const second = show("next-episode-seamless-button-draining");
    mutate();
    expect(first.click).toHaveBeenCalledTimes(1);
    expect(second.click).not.toHaveBeenCalled();
});

test("clicks again when the first click had no effect", () => {
    startContentScript();
    jest.advanceTimersByTime(5000);
    const button = show("player-skip-intro");
    mutate();
    jest.advanceTimersByTime(500);
    mutate();
    jest.advanceTimersByTime(500);
    expect(button.click).toHaveBeenCalledTimes(2);
});

test("searches the page at most once per interval and does not miss the last change", () => {
    startContentScript();
    jest.advanceTimersByTime(5000);
    const querySelectorAll = jest.spyOn(document, "querySelectorAll");
    for (let i = 0; i < 100; i++) {
        mutate();
        jest.advanceTimersByTime(1);
    }
    expect(querySelectorAll.mock.calls.filter(([selector]) => selector === FALLBACK_SEARCH).length).toBeLessThanOrEqual(2);
    expect(querySelectorAll.mock.calls.length).toBeLessThanOrEqual(4);

    mutate();
    const button = show("player-skip-intro");
    mutate();
    jest.advanceTimersByTime(100);
    expect(button.click).toHaveBeenCalledTimes(1);
});

describe("next episode", () => {
    const NEXT = "next-episode-seamless-button";

    beforeEach(() => {
        startContentScript();
        jest.advanceTimersByTime(20_000);
    });

    test("is clicked only once per episode, even if the click had no effect", () => {
        const first = show(NEXT);
        mutate();
        jest.advanceTimersByTime(60_000);
        hideAll();
        const second = show("next-episode-seamless-button-draining");
        mutate();
        jest.advanceTimersByTime(60_000);
        expect(first.click).toHaveBeenCalledTimes(1);
        expect(second.click).not.toHaveBeenCalled();
    });

    test("is not clicked when the old button is still there after the next episode started", () => {
        show(NEXT);
        mutate();
        goTo("/watch/2");
        video.currentSrc = "blob:2";
        hideAll();
        const leftover = show(NEXT);
        mutate();
        jest.advanceTimersByTime(8000);
        hideAll();
        mutate();
        jest.advanceTimersByTime(60_000);
        expect(leftover.click).not.toHaveBeenCalled();
    });

    test.each([
        ["address", () => goTo("/watch/2")],
        ["video", () => { video.currentSrc = "blob:2"; }],
    ])("is clicked again in the next episode, recognized by its %s", (_name, startNextEpisode) => {
        show(NEXT);
        mutate();
        hideAll();
        startNextEpisode();
        mutate();
        jest.advanceTimersByTime(20_000);
        const next = show(NEXT);
        mutate();
        expect(next.click).toHaveBeenCalledTimes(1);
    });
});

describe("fallback for buttons without a known data-uia", () => {
    const fallbackButtons: [string, keyof Configuration, string | undefined, object][] = [
        ["renamed intro button", "skipIntro", "player-skip-intro-v2", {}],
        ["renamed recap button", "skipRecap", "skip-recap", {}],
        ["renamed next episode button", "autoClickNextEpisode", "next-episode-button", {}],
        ["renamed continue button", "autoClickContinueWatching", "interrupt-continue", {}],
        ["English intro label", "skipIntro", undefined, { label: "Skip Intro" }],
        ["German intro label", "skipIntro", undefined, { label: " Intro  überspringen " }],
        ["French intro label", "skipIntro", undefined, { label: "Passer l’intro" }],
        ["invisible recap label", "skipRecap", undefined, { ariaLabel: "Rückblick überspringen" }],
        ["next episode label", "autoClickNextEpisode", undefined, { label: "Nächste Folge" }],
        ["continue label", "autoClickContinueWatching", "abc", { label: "Continue Watching" }],
        ["class in an unknown language", "skipIntro", undefined, { label: "???", className: "watch-video--skip-content-button" }],
    ];

    beforeEach(() => {
        video.currentTime = 2950;
        startContentScript();
        jest.advanceTimersByTime(20_000);
    });

    test.each(fallbackButtons)("clicks %s", (_name, _key, uia, options) => {
        const button = show(uia, options);
        mutate();
        expect(button.click).toHaveBeenCalledTimes(1);
    });

    test.each(fallbackButtons)("does not click %s when %p is disabled", (_name, key, uia, options) => {
        config[key] = false;
        const button = show(uia, options);
        mutate();
        jest.advanceTimersByTime(5000);
        expect(button.click).not.toHaveBeenCalled();
    });

    test("does not guess by class when only one of intro and recap is wanted", () => {
        config.skipRecap = false;
        const button = show(undefined, { className: "watch-video--skip-content-button" });
        mutate();
        expect(button.click).not.toHaveBeenCalled();
    });

    test("does not treat a disabled recap button as intro", () => {
        config.skipRecap = false;
        const button = show("player-skip-recap", { label: "Skip Intro", className: "watch-video--skip-content-button" });
        mutate();
        expect(button.click).not.toHaveBeenCalled();
    });

    test("prefers the button with the known data-uia", () => {
        const other = show(undefined, { label: "Skip Intro" });
        const known = show("player-skip-intro");
        mutate();
        expect(known.click).toHaveBeenCalledTimes(1);
        expect(other.click).not.toHaveBeenCalled();
    });

    test.each([
        ["next episode button in the control bar", "control-next", { ariaLabel: "Next Episode", label: "Next Episode" }],
        ["next episode button with only an icon", undefined, { ariaLabel: "Next Episode" }],
        ["watch credits button", "watch-credits-seamless-button", { label: "Watch Credits" }],
        ["longer text that contains a label", undefined, { label: "Skip Intro of all episodes" }],
        ["hidden button", undefined, { label: "Skip Intro", className: "hidden" }],
        ["text that is not a button", undefined, { label: "Skip Intro", tag: "div" }],
    ])("does not click %s", (_name, uia, options) => {
        const button = show(uia, options);
        mutate();
        jest.advanceTimersByTime(5000);
        expect(button.click).not.toHaveBeenCalled();
    });

    test("does not click outside of the player", () => {
        goTo("/browse");
        const button = show(undefined, { label: "Continue Watching" });
        mutate();
        expect(button.click).not.toHaveBeenCalled();
    });

    test("waits for the end of the episode before clicking next episode", () => {
        video.currentTime = 1500;
        const button = show(undefined, { label: "Next Episode" });
        mutate();
        jest.advanceTimersByTime(5000);
        expect(button.click).not.toHaveBeenCalled();
        video.currentTime = 2941;
        jest.advanceTimersByTime(1000);
        expect(button.click).toHaveBeenCalledTimes(1);
    });

    test("does not click next episode while the duration is unknown", () => {
        video.duration = NaN;
        const button = show(undefined, { label: "Next Episode" });
        mutate();
        jest.advanceTimersByTime(5000);
        expect(button.click).not.toHaveBeenCalled();
    });
});

test("describes the page for a problem report without labels", () => {
    startContentScript();
    jest.advanceTimersByTime(5000);
    show("player-skip-intro", { label: "Skip Intro", className: "abc watch-video--skip-content-button" });
    show(undefined, { label: "Secret Title" });
    mutate();
    expect(requestPageInfo()).toEqual({
        isPlayerPage: true,
        buttons: ["player-skip-intro .watch-video--skip-content-button", "(no data-uia)"],
        clicks: { skipIntro: "id" },
    });
});
