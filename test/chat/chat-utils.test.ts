import { describe, expect, it } from 'vitest';
import { getAuthorRoles, getMessageText, getTimestampDate } from '@/lib/chat/lib/chat-utils';
import { getChatInitialRawFixture } from '../lib';

describe('getMessageText', () => {
    it('joins text runs', () => {
        expect(getMessageText({ runs: [{ text: 'hello ' }, { text: 'world' }] })).toBe('hello world');
    });

    it('writes a standard emoji as its character and a custom one as its shortcut', () => {
        expect(getMessageText({
            runs: [
                { text: 'hi ' },
                { emoji: { emojiId: '🎄', shortcuts: [':christmas_tree:'] } },
                { text: ' ' },
                { emoji: { emojiId: 'UCabc/xyz', shortcuts: [':channel-wave:'], isCustomEmoji: true } }
            ]
        })).toBe('hi 🎄 :channel-wave:');
    });

    it('reads simpleText', () => {
        expect(getMessageText({ simpleText: '$5.00' })).toBe('$5.00');
    });

    it('reads a message from a real response', () => {
        const action = getChatInitialRawFixture().continuationContents!.liveChatContinuation!.actions![0];
        expect(getMessageText(action.addChatItemAction!.item.liveChatTextMessageRenderer!.message)).toMatch(/^fixture message \d+ 🎄$/);
    });

    it.each([undefined, null, {}, { runs: [] }, { runs: [{}] }])('is empty for %j', (message) => {
        expect(getMessageText(message)).toBe('');
    });
});

describe('getAuthorRoles', () => {
    it('reads owner, moderator, verified and member badges', () => {
        expect(getAuthorRoles([
            { liveChatAuthorBadgeRenderer: { icon: { iconType: 'MODERATOR' }, tooltip: 'Moderator' } },
            { liveChatAuthorBadgeRenderer: { customThumbnail: { thumbnails: [] }, tooltip: 'New member' } }
        ])).toEqual({ isOwner: false, isModerator: true, isVerified: false, isMember: true });

        expect(getAuthorRoles([
            { liveChatAuthorBadgeRenderer: { icon: { iconType: 'OWNER' } } },
            { liveChatAuthorBadgeRenderer: { icon: { iconType: 'VERIFIED' } } }
        ])).toEqual({ isOwner: true, isModerator: false, isVerified: true, isMember: false });
    });

    it('gives a viewer without badges no roles', () => {
        expect(getAuthorRoles(undefined)).toEqual({ isOwner: false, isModerator: false, isVerified: false, isMember: false });
    });
});

describe('getTimestampDate', () => {
    it('converts microseconds to a date', () => {
        expect(getTimestampDate('1796865103151587')?.getTime()).toBe(1796865103151);
    });

    it.each([undefined, null, '', 'abc'])('is null for %j', (value) => {
        expect(getTimestampDate(value)).toBeNull();
    });
});
