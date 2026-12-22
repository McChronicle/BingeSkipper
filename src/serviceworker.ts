import { ConfigKey } from "./config";

// setting used before 2.2.0, which was split into skipIntro and skipRecap
const LEGACY_SKIP_KEY: string = "skipIntroAndRecap";
const SPLIT_SKIP_KEYS: ConfigKey[] = ["skipIntro", "skipRecap"];

/**
 * Default values are not stored here, they are used automatically for missing values. Storing them would
 * overwrite the synced settings of the user when the extension gets installed on another device.
 */
chrome.runtime.onInstalled.addListener(async ({ reason }: chrome.runtime.InstalledDetails) => {
    if (reason === "install" || reason === "update") {
        await migrateLegacySkipSetting();
    }
});

/**
 * Checks for the old setting itself instead of the previous version number, because settings are synced:
 * another device may already have migrated them, or may still be using an old version.
 */
async function migrateLegacySkipSetting(): Promise<void> {
    const stored: { [key: string]: unknown } = await chrome.storage.sync.get([LEGACY_SKIP_KEY, ...SPLIT_SKIP_KEYS]);
    const legacyValue: unknown = stored[LEGACY_SKIP_KEY];
    if (legacyValue === undefined) {
        return;
    }
    if (typeof legacyValue === "boolean") {
        const migrated: { [key: string]: boolean } = {};
        for (const key of SPLIT_SKIP_KEYS) {
            if (typeof stored[key] !== "boolean") {
                migrated[key] = legacyValue;
            }
        }
        await chrome.storage.sync.set(migrated);
    }
    await chrome.storage.sync.remove(LEGACY_SKIP_KEY);
}
