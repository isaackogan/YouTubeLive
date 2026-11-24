import { AuthorBadge, MessageRuns } from '@/types/chat';

/**
 * Flatten a message into plain text. Emoji become their character when they have one, and their
 * shortcut (`:name:`) when they are a channel's custom emoji.
 *
 * @param message A chat item's `message`, or any other runs/simpleText object
 */
export function getMessageText(message: MessageRuns | undefined | null): string {
    if (!message) return '';

    if (typeof message.simpleText === 'string') {
        return message.simpleText;
    }

    return (message.runs ?? [])
        .map((run) => {
            if (typeof run.text === 'string') return run.text;
            if (!run.emoji) return '';
            if (!run.emoji.isCustomEmoji && run.emoji.emojiId) return run.emoji.emojiId;
            return run.emoji.shortcuts?.[0] ?? run.emoji.searchTerms?.[0] ?? '';
        })
        .join('');
}

/**
 * What an author's badges say about them
 *
 * @param badges A chat item's `authorBadges`
 */
export function getAuthorRoles(badges: AuthorBadge[] | undefined | null) {
    const roles = { isOwner: false, isModerator: false, isVerified: false, isMember: false };

    for (const badge of badges ?? []) {
        const renderer = badge.liveChatAuthorBadgeRenderer;
        if (!renderer) continue;

        if (renderer.customThumbnail) roles.isMember = true;

        switch (renderer.icon?.iconType) {
            case 'OWNER':
                roles.isOwner = true;
                break;
            case 'MODERATOR':
                roles.isModerator = true;
                break;
            case 'VERIFIED':
                roles.isVerified = true;
                break;
        }
    }

    return roles;
}

/**
 * When a chat item was sent
 *
 * @param timestampUsec A chat item's `timestampUsec` (microseconds since the epoch, as a string)
 */
export function getTimestampDate(timestampUsec: string | undefined | null): Date | null {
    if (!timestampUsec) return null;

    const millis = Math.floor(Number(timestampUsec) / 1000);
    return Number.isFinite(millis) ? new Date(millis) : null;
}
