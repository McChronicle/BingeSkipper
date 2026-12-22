import { ConfigKey } from "./config";

/**
 * Netflix marks its buttons with the attribute data-uia, which does not depend on the language or the design:
 * "player-skip-intro" is the "Skip Intro" button
 * "player-skip-recap" is the "Skip Recap" button
 * "next-episode-seamless-button" is the "Next Episode" button (not draining)
 * "next-episode-seamless-button-draining" is the "Next Episode" button (draining)
 * "interrupt-autoplay-continue" is the "Continue Watching" button
 */
const BUTTONS: ReadonlyMap<string, ConfigKey> = new Map<string, ConfigKey>([
    ["player-skip-intro", "skipIntro"],
    ["player-skip-recap", "skipRecap"],
    ["next-episode-seamless-button", "autoClickNextEpisode"],
    ["next-episode-seamless-button-draining", "autoClickNextEpisode"],
    ["interrupt-autoplay-continue", "autoClickContinueWatching"],
]);

// a single selector for all buttons, so that the page is only searched once per check
const BUTTON_SELECTOR: string = [...BUTTONS.keys()].map((uia: string) => `[data-uia='${uia}']`).join(", ");

const ANY_BUTTON_SELECTOR: string = "button, [role='button']";

// class of both the "Skip Intro" and the "Skip Recap" button
const SKIP_CONTENT_CLASS: string = "watch-video--skip-content-button";

// labels in lower case and with straight apostrophes, see normalizeLabel
const LABELS: ReadonlyMap<string, ConfigKey> = new Map<string, ConfigKey>([
    ...labelsFor("skipIntro", [
        "skip intro", "intro überspringen", "vorspann überspringen", "omitir intro", "saltar intro",
        "passer l'intro", "passer l'introduction", "salta intro", "pular abertura", "pular intro",
    ]),
    ...labelsFor("skipRecap", [
        "skip recap", "rückblick überspringen", "omitir resumen", "saltar resumen",
        "passer le récap", "passer le résumé", "salta riepilogo", "pular resumo",
    ]),
    ...labelsFor("autoClickNextEpisode", [
        "next episode", "nächste folge", "siguiente episodio", "épisode suivant", "prossimo episodio", "episodio successivo", "próximo episódio",
    ]),
    ...labelsFor("autoClickContinueWatching", [
        "continue watching", "continue playing", "weiterschauen", "weiter ansehen", "seguir viendo", "continuar viendo",
        "continuer la lecture", "continua a guardare", "continuar assistindo",
    ]),
]);

export type Detection = "id" | "fallback";

export type FoundButton = { key: ConfigKey, element: HTMLElement, detection: Detection };

/**
 * Finds the buttons for the given settings. The fallback is only used for buttons that are not found by their
 * known data-uia, so it changes nothing as long as Netflix keeps these.
 */
export function findButtons(isEnabled: (key: ConfigKey) => boolean): FoundButton[] {
    const found: FoundButton[] = [];
    document.querySelectorAll<HTMLElement>(BUTTON_SELECTOR).forEach((element: HTMLElement) => {
        const key: ConfigKey | undefined = BUTTONS.get(element.dataset["uia"] ?? "");
        if (key !== undefined && isEnabled(key)) {
            found.push({ key, element, detection: "id" });
        }
    });

    // the labels are also used outside of the player, for example "Continue Watching" on the start page
    if (!isPlayerPage()) {
        return found;
    }
    const foundById: Set<ConfigKey> = new Set<ConfigKey>(found.map((button: FoundButton) => button.key));
    document.querySelectorAll<HTMLElement>(ANY_BUTTON_SELECTOR).forEach((element: HTMLElement) => {
        const key: ConfigKey | undefined = guessKey(element, isEnabled);
        if (key !== undefined && isEnabled(key) && !foundById.has(key) && element.getClientRects().length > 0) {
            found.push({ key, element, detection: "fallback" });
        }
    });
    return found;
}

export function isPlayerPage(): boolean {
    return location.pathname.startsWith("/watch/");
}

/**
 * Describes the buttons on the page for a problem report. Labels are left out on purpose, because they can
 * contain the title of what the user is watching.
 */
export function describeButtons(): string[] {
    const descriptions: Set<string> = new Set<string>();
    document.querySelectorAll<HTMLElement>(ANY_BUTTON_SELECTOR).forEach((element: HTMLElement) => {
        const uia: string = element.dataset["uia"] ?? "(no data-uia)";
        const classes: string = [...element.classList].filter((name: string) => name.startsWith("watch-video")).join(".");
        descriptions.add(classes === "" ? uia : `${uia} .${classes}`);
    });
    return [...descriptions];
}

function guessKey(element: HTMLElement, isEnabled: (key: ConfigKey) => boolean): ConfigKey | undefined {
    const uia: string = element.dataset["uia"] ?? "";
    // the control bar has its own "Next Episode" button, which is there during the whole episode
    if (BUTTONS.has(uia) || uia.startsWith("control")) {
        return undefined;
    }
    return guessKeyFromUia(uia) ?? guessKeyFromLabel(element) ?? guessKeyFromClass(element, isEnabled);
}

function guessKeyFromUia(uia: string): ConfigKey | undefined {
    if (uia.includes("skip") && uia.includes("intro")) {
        return "skipIntro";
    }
    if (uia.includes("skip") && uia.includes("recap")) {
        return "skipRecap";
    }
    if (uia.includes("next-episode")) {
        return "autoClickNextEpisode";
    }
    if (uia.includes("interrupt") && uia.includes("continue")) {
        return "autoClickContinueWatching";
    }
    return undefined;
}

function guessKeyFromLabel(element: HTMLElement): ConfigKey | undefined {
    const key: ConfigKey | undefined = LABELS.get(normalizeLabel(element.textContent));
    if (key !== undefined) {
        return key;
    }
    // the button in the control bar only has an icon, so an invisible label is not enough for the next episode
    const ariaKey: ConfigKey | undefined = LABELS.get(normalizeLabel(element.getAttribute("aria-label")));
    return ariaKey === "autoClickNextEpisode" ? undefined : ariaKey;
}

function guessKeyFromClass(element: HTMLElement, isEnabled: (key: ConfigKey) => boolean): ConfigKey | undefined {
    // the class does not tell intro and recap apart, so it only helps if the user wants to skip both
    if (element.classList.contains(SKIP_CONTENT_CLASS) && isEnabled("skipIntro") && isEnabled("skipRecap")) {
        return "skipIntro";
    }
    return undefined;
}

function normalizeLabel(label: string | null): string {
    return (label ?? "").replace(/\s+/g, " ").replace(/’/g, "'").trim().toLowerCase();
}

function labelsFor(key: ConfigKey, labels: string[]): [string, ConfigKey][] {
    return labels.map((label: string): [string, ConfigKey] => [label, key]);
}
