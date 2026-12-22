import { Configuration, ConfigKey, DEFAULT_CONFIG, configValueOrDefault, isConfigKey } from "./config";

export const config: Configuration = { ...DEFAULT_CONFIG };

// registered before the config is loaded, so that no change is missed in between
chrome.storage.sync.onChanged.addListener((changes) => {
    for (const key in changes) {
        if (isConfigKey(key)) {
            const change: chrome.storage.StorageChange = changes[key];
            config[key] = configValueOrDefault(key, change.newValue);
        }
    }
});

Object.assign(config, await loadConfig());

export async function loadConfig(): Promise<Configuration> {
    const keys: ConfigKey[] = Object.keys(DEFAULT_CONFIG).filter(isConfigKey);
    const storedValues: { [key: string]: unknown } = await chrome.storage.sync.get(keys);
    const localConfig: Configuration = { ...DEFAULT_CONFIG };
    for (const key of keys) {
        localConfig[key] = configValueOrDefault(key, storedValues[key]);
    }
    return localConfig;
};
