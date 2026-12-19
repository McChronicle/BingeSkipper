

export const DEFAULT_CONFIG: Configuration = { autoClickContinueWatching: true, autoClickNextEpisode: true, skipIntro: true, skipRecap: true }

export type Configuration = {
    skipIntro: boolean,
    skipRecap: boolean,
    autoClickNextEpisode: boolean,
    autoClickContinueWatching: boolean,
}

export type ConfigKey = keyof typeof DEFAULT_CONFIG;

export function isConfigKey(value: string): value is ConfigKey {
    return Object.keys(DEFAULT_CONFIG).includes(value);
}

export function configValueOrDefault(key: ConfigKey, value: unknown): boolean {
    if (typeof value === "boolean") {
        return value;
    }
    return DEFAULT_CONFIG[key];
}
