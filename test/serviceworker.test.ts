type Stored = { [key: string]: unknown };

/** loads the service worker with the given synced settings and returns the settings after the event was handled */
async function settingsAfter(details: { reason: string, previousVersion?: string }, initial: Stored): Promise<Stored> {
    const stored: Stored = { ...initial };
    let onInstalled: ((details: object) => Promise<void>) | undefined;
    (globalThis as any).chrome = {
        runtime: { onInstalled: { addListener: (listener: typeof onInstalled) => { onInstalled = listener; } } },
        storage: {
            sync: {
                get: async (keys: string[]) => Object.fromEntries(keys.filter((key) => key in stored).map((key) => [key, stored[key]])),
                set: async (values: Stored) => { Object.assign(stored, values); },
                remove: async (key: string) => { delete stored[key]; },
            }
        }
    };
    jest.resetModules();
    require("../src/serviceworker");
    await onInstalled!(details);
    return stored;
}

afterEach(() => {
    delete (globalThis as any).chrome;
});

test.each(["0.3.1", "1.0.0", "2.0.0", "2.2.3"])("migrates disabled skip setting when updating from %p", async (previousVersion) => {
    const settings = await settingsAfter({ reason: "update", previousVersion }, { skipIntroAndRecap: false, autoClickNextEpisode: false });
    expect(settings).toEqual({ skipIntro: false, skipRecap: false, autoClickNextEpisode: false });
});

test("does not overwrite new settings with the old one", async () => {
    const settings = await settingsAfter({ reason: "update", previousVersion: "2.2.3" }, { skipIntroAndRecap: false, skipIntro: true });
    expect(settings).toEqual({ skipIntro: true, skipRecap: false });
});

test("keeps settings that another device already migrated", async () => {
    const migrated = { skipIntro: false, skipRecap: true, autoClickNextEpisode: false, autoClickContinueWatching: true };
    expect(await settingsAfter({ reason: "update", previousVersion: "2.0.0" }, migrated)).toEqual(migrated);
});

test("keeps synced settings when installed on another device", async () => {
    const synced = { skipIntro: false, skipRecap: false, autoClickNextEpisode: true, autoClickContinueWatching: false };
    expect(await settingsAfter({ reason: "install" }, synced)).toEqual(synced);
});

test("removes an invalid old setting", async () => {
    expect(await settingsAfter({ reason: "update", previousVersion: "2.0.0" }, { skipIntroAndRecap: "yes" })).toEqual({});
});
