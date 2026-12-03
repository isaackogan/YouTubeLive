import { describe, expect, it } from 'vitest';
import { getLivePagePath, validateAndNormalizeChannel } from '@/lib/web/lib/channel';
import { InvalidChannelError } from '@/types/errors';
import { TEST_CHANNEL_ID, TEST_VIDEO_ID } from '../lib';

describe('validateAndNormalizeChannel', () => {
    it.each([
        ['@LofiGirl', { kind: 'handle', value: 'LofiGirl' }],
        ['LofiGirl', { kind: 'handle', value: 'LofiGirl' }],
        ['  @LofiGirl  ', { kind: 'handle', value: 'LofiGirl' }],
        [TEST_CHANNEL_ID, { kind: 'channel', value: TEST_CHANNEL_ID }],
        ['https://www.youtube.com/@LofiGirl', { kind: 'handle', value: 'LofiGirl' }],
        ['https://www.youtube.com/@LofiGirl/live', { kind: 'handle', value: 'LofiGirl' }],
        ['youtube.com/@LofiGirl/streams', { kind: 'handle', value: 'LofiGirl' }],
        ['https://m.youtube.com/@LofiGirl', { kind: 'handle', value: 'LofiGirl' }],
        [`https://www.youtube.com/channel/${TEST_CHANNEL_ID}/live`, { kind: 'channel', value: TEST_CHANNEL_ID }],
        ['https://www.youtube.com/c/LofiGirl', { kind: 'custom', value: 'LofiGirl' }],
        ['https://www.youtube.com/user/LofiGirl', { kind: 'user', value: 'LofiGirl' }],
        [`https://www.youtube.com/watch?v=${TEST_VIDEO_ID}`, { kind: 'video', value: TEST_VIDEO_ID }],
        [`https://www.youtube.com/watch?v=${TEST_VIDEO_ID}&t=10s`, { kind: 'video', value: TEST_VIDEO_ID }],
        [`https://www.youtube.com/live/${TEST_VIDEO_ID}`, { kind: 'video', value: TEST_VIDEO_ID }],
        [`https://youtu.be/${TEST_VIDEO_ID}`, { kind: 'video', value: TEST_VIDEO_ID }]
    ])('reads %s', (input, expected) => {
        expect(validateAndNormalizeChannel(input)).toEqual(expected);
    });

    it('keeps a handle written in another script', () => {
        expect(validateAndNormalizeChannel('https://www.youtube.com/@%E3%83%86%E3%82%B9%E3%83%88/live')).toEqual({ kind: 'handle', value: 'テスト' });
    });

    it('reads an 11-character word as a handle, not as a video', () => {
        expect(validateAndNormalizeChannel(TEST_VIDEO_ID)).toEqual({ kind: 'handle', value: TEST_VIDEO_ID });
    });

    it.each([
        '',
        '   ',
        '@',
        'two words',
        'https://www.tiktok.com/@someone/live',
        'https://www.youtube.com/',
        'https://www.youtube.com/feed/subscriptions',
        'https://www.youtube.com/watch?v=short'
    ])('rejects %j', (input) => {
        expect(() => validateAndNormalizeChannel(input)).toThrow(InvalidChannelError);
    });

    it('rejects a value that is not a string', () => {
        expect(() => validateAndNormalizeChannel(undefined as unknown as string)).toThrow(InvalidChannelError);
    });
});

describe('getLivePagePath', () => {
    it.each([
        [{ kind: 'handle', value: 'LofiGirl' }, '@LofiGirl/live'],
        [{ kind: 'channel', value: TEST_CHANNEL_ID }, `channel/${TEST_CHANNEL_ID}/live`],
        [{ kind: 'custom', value: 'LofiGirl' }, 'c/LofiGirl/live'],
        [{ kind: 'user', value: 'LofiGirl' }, 'user/LofiGirl/live'],
        [{ kind: 'handle', value: 'テスト' }, '@%E3%83%86%E3%82%B9%E3%83%88/live']
    ] as const)('builds the path for %j', (target, expected) => {
        expect(getLivePagePath(target)).toBe(expected);
    });

    it('has no live page for a video', () => {
        expect(() => getLivePagePath({ kind: 'video', value: TEST_VIDEO_ID })).toThrow(InvalidChannelError);
    });
});
