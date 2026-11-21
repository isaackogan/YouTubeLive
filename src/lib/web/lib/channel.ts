import { ChannelTarget } from '@/types/client';
import { InvalidChannelError } from '@/types/errors';

const CHANNEL_ID_PATTERN = /^UC[\w-]{22}$/;
const VIDEO_ID_PATTERN = /^[\w-]{11}$/;
const YOUTUBE_HOST_PATTERN = /(^|\.)(youtube\.com|youtu\.be)$/;

/**
 * Whether a string is a YouTube video ID (11 characters of letters, digits, `-` and `_`)
 */
export function isVideoId(value: string): boolean {
    return VIDEO_ID_PATTERN.test(value);
}

/**
 * Work out what a channel argument points at. Accepted forms:
 *
 * - a handle, with or without the leading `@`: `@LofiGirl`, `LofiGirl`
 * - a channel ID: `UCSJ4gkVC6NrvII8umztf0Ow`
 * - a channel URL: `https://www.youtube.com/@LofiGirl/live`, `/channel/UC…`, `/c/name`, `/user/name`
 * - a video URL: `https://www.youtube.com/watch?v=…`, `https://www.youtube.com/live/…`, `https://youtu.be/…`
 *
 * A bare video ID is not accepted here, because it cannot be told apart from a handle; pass a
 * video URL, or give the ID to `connect()`.
 *
 * @param input The handle, channel ID or URL
 */
export function validateAndNormalizeChannel(input: string): ChannelTarget {

    if (typeof input !== 'string' || !input.trim()) {
        throw new InvalidChannelError('A channel handle, channel ID or YouTube URL is required.');
    }

    const value = input.trim();

    if (/^https?:\/\//i.test(value) || /^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(value)) {
        return normalizeChannelUrl(value);
    }

    if (CHANNEL_ID_PATTERN.test(value)) {
        return { kind: 'channel', value };
    }

    const handle = value.replace(/^@/, '');

    if (!handle || /[\s/?#]/.test(handle)) {
        throw new InvalidChannelError(`"${input}" is not a channel handle, channel ID or YouTube URL.`);
    }

    return { kind: 'handle', value: handle };
}

function normalizeChannelUrl(input: string): ChannelTarget {
    let url: URL;

    try {
        url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
    } catch {
        throw new InvalidChannelError(`"${input}" is not a valid URL.`);
    }

    if (!YOUTUBE_HOST_PATTERN.test(url.hostname)) {
        throw new InvalidChannelError(`"${input}" is not a YouTube URL.`);
    }

    const segments = url.pathname.split('/').filter(Boolean).map((segment) => decodeURIComponent(segment));
    const [first, second] = segments;

    if (url.hostname.endsWith('youtu.be') && first && isVideoId(first)) {
        return { kind: 'video', value: first };
    }

    const watchId = url.searchParams.get('v');
    if (first === 'watch' && watchId && isVideoId(watchId)) {
        return { kind: 'video', value: watchId };
    }

    if ((first === 'live' || first === 'embed' || first === 'shorts') && second && isVideoId(second)) {
        return { kind: 'video', value: second };
    }

    if (first?.startsWith('@') && first.length > 1) {
        return { kind: 'handle', value: first.slice(1) };
    }

    if (first === 'channel' && second && CHANNEL_ID_PATTERN.test(second)) {
        return { kind: 'channel', value: second };
    }

    if (first === 'c' && second) {
        return { kind: 'custom', value: second };
    }

    if (first === 'user' && second) {
        return { kind: 'user', value: second };
    }

    throw new InvalidChannelError(`"${input}" does not point at a YouTube channel or video.`);
}

/**
 * The path of the page that shows a channel's current stream, without a leading slash
 *
 * @param target A channel target; a video target has no such page
 */
export function getLivePagePath(target: ChannelTarget): string {
    const value = encodeURIComponent(target.value);

    switch (target.kind) {
        case 'handle':
            return `@${value}/live`;
        case 'channel':
            return `channel/${value}/live`;
        case 'custom':
            return `c/${value}/live`;
        case 'user':
            return `user/${value}/live`;
        case 'video':
            throw new InvalidChannelError('A video has no channel live page; fetch its watch page instead.');
    }
}
