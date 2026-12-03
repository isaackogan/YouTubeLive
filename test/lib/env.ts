export const LIVE_TESTS_ENV = 'YOUTUBE_LIVE_TESTS';
export const LIVE_CHANNEL_ENV = 'YOUTUBE_LIVE_CHANNEL';
export const OFFLINE_CHANNEL_ENV = 'YOUTUBE_OFFLINE_CHANNEL';

/**
 * The tests under test/live call YouTube for real. They only run when asked for.
 */
export function liveTestsEnabled(): boolean {
    return Boolean(process.env[LIVE_TESTS_ENV]?.trim());
}

/**
 * A channel that is on air around the clock, so a live test has something to connect to
 */
export function getLiveChannel(): string {
    return process.env[LIVE_CHANNEL_ENV]?.trim() || '@LofiGirl';
}

/**
 * A channel that exists and is not broadcasting. No channel is offline for certain, so a test that
 * relies on this one says so when it turns out to be live.
 */
export function getOfflineChannel(): string {
    return process.env[OFFLINE_CHANNEL_ENV]?.trim() || '@MrBeast';
}
