import { Configuration, DEFAULT_CONFIG } from "../src/config";

type FakeButton = { dataset: { uia: string }, click: jest.Mock };

let buttons: FakeButton[];
let config: Configuration;
let querySelectorAll: jest.Mock;
let mutate: () => void;
let video: { currentSrc: string };

function show(uia: string): FakeButton {
    const button: FakeButton = { dataset: { uia }, click: jest.fn() };
    buttons.push(button);
    return button;
}

function startContentScript(): void {
    jest.isolateModules(() => {
        jest.doMock("../src/storage", () => ({ config }));
        require("../src/content");
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    buttons = [];
    config = { ...DEFAULT_CONFIG };
    querySelectorAll = jest.fn((selector: string) => buttons.filter((button) => selector.includes(`[data-uia='${button.dataset.uia}']`)));
    video = { currentSrc: "blob:1" };
    (globalThis as any).document = { body: {}, querySelectorAll, querySelector: () => video };
    (globalThis as any).location = { pathname: "/watch/1" };
    (globalThis as any).MutationObserver = class {
        constructor(callback: () => void) { mutate = callback; }
        observe(): void { }
    };
});

afterEach(() => {
    jest.useRealTimers();
    delete (globalThis as any).document;
    delete (globalThis as any).location;
    delete (globalThis as any).MutationObserver;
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
    buttons = [];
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
    querySelectorAll.mockClear();
    for (let i = 0; i < 100; i++) {
        mutate();
        jest.advanceTimersByTime(1);
    }
    expect(querySelectorAll.mock.calls.length).toBeLessThanOrEqual(2);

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
        buttons = [];
        const second = show("next-episode-seamless-button-draining");
        mutate();
        jest.advanceTimersByTime(60_000);
        expect(first.click).toHaveBeenCalledTimes(1);
        expect(second.click).not.toHaveBeenCalled();
    });

    test("is not clicked when the old button is still there after the next episode started", () => {
        show(NEXT);
        mutate();
        (globalThis as any).location.pathname = "/watch/2";
        video.currentSrc = "blob:2";
        buttons = [];
        const leftover = show(NEXT);
        mutate();
        jest.advanceTimersByTime(8000);
        buttons = [];
        mutate();
        jest.advanceTimersByTime(60_000);
        expect(leftover.click).not.toHaveBeenCalled();
    });

    test.each([
        ["address", () => { (globalThis as any).location.pathname = "/watch/2"; }],
        ["video", () => { video.currentSrc = "blob:2"; }],
    ])("is clicked again in the next episode, recognized by its %s", (_name, startNextEpisode) => {
        show(NEXT);
        mutate();
        buttons = [];
        startNextEpisode();
        mutate();
        jest.advanceTimersByTime(20_000);
        const next = show(NEXT);
        mutate();
        expect(next.click).toHaveBeenCalledTimes(1);
    });
});
