import { Configuration, isConfigKey } from "./config";

export const config: Configuration = await loadConfig();

export async function loadConfig(): Promise<Configuration> {
    const res: Configuration = await chrome.storage.sync.get(["autoClickContinueWatching", "autoClickNextEpisode", "skipIntro", "skipRecap"]);
    return res;
};

chrome.storage.sync.onChanged.addListener((changes) => {
    for (const key in changes) {
        if (isConfigKey(key)) {
            const change: chrome.storage.StorageChange = changes[key];
            config[key] = change.newValue;
        }
    }
});
