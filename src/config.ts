

export const DEFAULT_CONFIG: Configuration = { autoClickContinueWatching: true, autoClickNextEpisode: true, skipIntro: true, skipRecap: true }

export type Configuration = {
    skipIntro: boolean,
    skipRecap: boolean,
    autoClickNextEpisode: boolean,
    autoClickContinueWatching: boolean,
}

export type ConfigValue = keyof typeof DEFAULT_CONFIG;

export function isConfigKey(value: string): value is ConfigValue {
    return Object.keys(DEFAULT_CONFIG).includes(value);
}
