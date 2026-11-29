/**
 * Connect to a channel's live chat and print what happens in it.
 *
 *   pnpm example:chat @LofiGirl          # until the stream ends or Ctrl+C
 *   pnpm example:chat @LofiGirl 30       # for 30 seconds
 */
import { ChatEvent, ControlEvent, getMessageText, YouTubeLiveConnection } from '../src';

const channel = process.argv[2] || '@LofiGirl';
const seconds = parseInt(process.argv[3] || '0');

const connection = new YouTubeLiveConnection(channel);

connection.on(ControlEvent.CONNECTED, (state) => {
    console.log(`Connected to "${state.liveInfo?.title}" by ${state.liveInfo?.channelName} (video ${state.videoId})`);
});

connection.on(ControlEvent.DISCONNECTED, ({ reason, error }) => {
    console.log(`Disconnected: ${reason}${error ? ` (${error.message})` : ''}`);
});

connection.on(ControlEvent.ERROR, ({ info, exception }) => {
    console.error(`Error: ${info}: ${exception.message}`);
});

connection.on(ChatEvent.CHAT, (message) => {
    console.log(`${message.authorName?.simpleText}: ${getMessageText(message.message)}`);
});

connection.on(ChatEvent.SUPER_CHAT, (message) => {
    console.log(`[SUPER CHAT ${message.purchaseAmountText?.simpleText}] ${message.authorName?.simpleText}: ${getMessageText(message.message)}`);
});

connection.on(ChatEvent.SUPER_STICKER, (message) => {
    console.log(`[SUPER STICKER ${message.purchaseAmountText?.simpleText}] ${message.authorName?.simpleText}`);
});

connection.on(ChatEvent.MEMBERSHIP, (message) => {
    console.log(`[MEMBER] ${message.authorName?.simpleText}: ${getMessageText(message.headerPrimaryText) || getMessageText(message.headerSubtext)}`);
});

connection.on(ChatEvent.MEMBERSHIP_GIFT, (message) => {
    const header = message.header?.liveChatSponsorshipsHeaderRenderer;
    console.log(`[GIFT] ${header?.authorName?.simpleText}: ${getMessageText(header?.primaryText)}`);
});

connection.on(ChatEvent.REACTION, (update) => {
    const total = (update.reactionBuckets ?? []).reduce((sum, bucket) => sum + (bucket.totalReactions ?? 0), 0);
    console.log(`[REACTIONS] ${total}`);
});

connection.on(ChatEvent.STREAM_END, () => {
    console.log('The stream ended.');
});

await connection.connect();

if (seconds > 0) {
    setTimeout(() => void connection.disconnect(), seconds * 1000);
}

process.on('SIGINT', () => void connection.disconnect());
