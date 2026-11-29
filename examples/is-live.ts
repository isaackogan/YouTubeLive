/**
 * Check whether channels are live.
 *
 *   pnpm example:is-live @LofiGirl @MrBeast
 */
import { UserNotFoundError, YouTubeLiveConnection } from '../src';

const channels = process.argv.slice(2);

if (channels.length === 0) {
    channels.push('@LofiGirl');
}

for (const channel of channels) {
    const connection = new YouTubeLiveConnection(channel);

    try {
        const liveInfo = await connection.fetchLiveInfo();

        if (liveInfo.isLive) {
            console.log(`${channel}: LIVE, "${liveInfo.title}" (video ${liveInfo.videoId}, ${liveInfo.concurrentViewers ?? '?'} watching)`);
        } else if (liveInfo.isUpcoming) {
            console.log(`${channel}: offline, next stream scheduled: "${liveInfo.title}" (video ${liveInfo.videoId})`);
        } else {
            console.log(`${channel}: offline (${liveInfo.channelName})`);
        }
    } catch (err) {
        if (err instanceof UserNotFoundError) {
            console.log(`${channel}: no such channel`);
        } else {
            throw err;
        }
    }
}
