import { isConfigKey, configValueOrDefault, DEFAULT_CONFIG } from "../src/config"

test.each(["skipIntro", "skipRecap", "autoClickNextEpisode", "autoClickContinueWatching"])("accepts existing config key %p", (value) => {
    expect(isConfigKey(value)).toBeTruthy();
});

test.each(["toString", "constructor"])("rejects inherited key %p", (value) => {
    expect(isConfigKey(value)).toBeFalsy();
});

test("does not accept old key", () => {
    expect(isConfigKey("skipIntroAndRecap")).toBeFalsy();
});

test("does not accept empty key", () => {
    expect(isConfigKey("")).toBeFalsy();
});

test("is case sensitive", () => {
    expect(isConfigKey("SkipIntro")).toBeFalsy();
});

test.each([true, false])("configValueOrDefault returns boolean %p", (value) => {
    expect(configValueOrDefault("skipIntro", value)).toBe(value);
});

test.each([undefined, "yes", 0, "", null, "false"])("configValueOrDefault falls back to default on invalid value %p", (value) => {
    expect(configValueOrDefault("skipIntro", value)).toBe(DEFAULT_CONFIG.skipIntro);
});
