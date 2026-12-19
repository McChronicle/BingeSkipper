import { Configuration, DEFAULT_CONFIG, configValueOrDefault, isConfigKey } from "./config";

export const config: Configuration = await loadConfig();

export async function loadConfig(): Promise<Configuration> {
    const localConfig: Configuration = { ...DEFAULT_CONFIG };
    for (const key of Object.keys(DEFAULT_CONFIG)) {
        if (isConfigKey(key)) {
            const storageEntry: {[key: string]: unknown} = await chrome.storage.sync.get(key);
            const configValue: boolean = configValueOrDefault(key, storageEntry[key]);
            localConfig[key] = configValue;
        }
    }
    return localConfig;
};

chrome.storage.sync.onChanged.addListener((changes) => {
    for (const key in changes) {
        if (isConfigKey(key)) {
            const change: chrome.storage.StorageChange = changes[key];
            config[key] = configValueOrDefault(key, change.newValue);
        }
    }
});
