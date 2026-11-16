/**
 * Shapes of YouTube's live chat payloads, as the web client receives them. Only the fields this
 * library reads, or that are commonly wanted, are spelled out; every object keeps whatever else
 * YouTube sends.
 */

export type Thumbnail = {
    url: string;
    width?: number;
    height?: number;
};

export type ThumbnailList = {
    thumbnails: Thumbnail[];
    accessibility?: { accessibilityData?: { label?: string } };
};

export type SimpleText = {
    simpleText: string;
};

export type ChatEmoji = Record<string, any> & {
    emojiId?: string;
    shortcuts?: string[];
    searchTerms?: string[];
    image?: ThumbnailList;
    isCustomEmoji?: boolean;
};

export type MessageRun = Record<string, any> & {
    text?: string;
    emoji?: ChatEmoji;
    bold?: boolean;
    italics?: boolean;
    navigationEndpoint?: Record<string, any>;
};

export type MessageRuns = {
    runs?: MessageRun[];
    simpleText?: string;
};

export type AuthorBadge = {
    liveChatAuthorBadgeRenderer: Record<string, any> & {
        /** Set for member badges. */
        customThumbnail?: ThumbnailList;
        /** Set for built-in badges; `icon.iconType` is `OWNER`, `MODERATOR` or `VERIFIED`. */
        icon?: { iconType: string };
        tooltip?: string;
    }
};

/**
 * Fields every chat item from a viewer carries.
 */
export type ChatItemBase = Record<string, any> & {
    id: string;
    timestampUsec?: string;
    authorName?: SimpleText;
    authorPhoto?: ThumbnailList;
    authorExternalChannelId?: string;
    authorBadges?: AuthorBadge[];
};

/** A regular chat message. */
export type ChatMessage = ChatItemBase & {
    message?: MessageRuns;
};

/** A Super Chat: a paid, highlighted message. */
export type SuperChatMessage = ChatItemBase & {
    message?: MessageRuns;
    /** The amount as shown to viewers, currency included (for example `$5.00`). */
    purchaseAmountText?: SimpleText;
    headerBackgroundColor?: number;
    bodyBackgroundColor?: number;
};

/** A Super Sticker: a paid sticker. */
export type SuperStickerMessage = ChatItemBase & {
    sticker?: ThumbnailList;
    purchaseAmountText?: SimpleText;
};

/** A new membership, or a member's milestone message. */
export type MembershipMessage = ChatItemBase & {
    /** "Member for 6 months", present on milestone messages. */
    headerPrimaryText?: MessageRuns;
    /** "New member" or the membership level name. */
    headerSubtext?: MessageRuns;
    /** The member's own text, present on milestone messages. */
    message?: MessageRuns;
};

/** Someone bought gift memberships for other viewers. */
export type MembershipGiftMessage = Record<string, any> & {
    id: string;
    timestampUsec?: string;
    authorExternalChannelId?: string;
    header?: {
        liveChatSponsorshipsHeaderRenderer?: Record<string, any> & {
            authorName?: SimpleText;
            authorPhoto?: ThumbnailList;
            primaryText?: MessageRuns;
            authorBadges?: AuthorBadge[];
        }
    };
};

/** A viewer received one of the gifted memberships. */
export type MembershipGiftRedemptionMessage = ChatItemBase & {
    message?: MessageRuns;
};

/** A message from YouTube itself, such as the chat welcome notice. */
export type EngagementMessage = Record<string, any> & {
    id: string;
    timestampUsec?: string;
    icon?: { iconType: string };
    message?: MessageRuns;
};

/** The chat's mode changed (slow mode, members-only, subscribers-only). */
export type ModeChangeMessage = Record<string, any> & {
    id: string;
    timestampUsec?: string;
    icon?: { iconType: string };
    text?: MessageRuns;
    subtext?: MessageRuns;
};

/** Text in YouTube's newer "view model" form, which gifts use instead of runs. */
export type ViewModelText = Record<string, any> & {
    content: string;
};

/** A gift (a paid animation, bought with Jewels) sent to the streamer. */
export type GiftMessage = Record<string, any> & {
    id: string;
    /** What happened, for example `sent Samosa`. */
    text?: ViewModelText;
    authorName?: ViewModelText;
    /** The whole event in one sentence, for example `@viewer sent a gift, Samosa`. */
    giftImageA11yLabel?: string;
};

/** A running poll's choices and vote shares changed. */
export type PollUpdate = Record<string, any> & {
    pollToUpdate?: {
        pollRenderer?: Record<string, any> & {
            liveChatPollId?: string;
            header?: { pollHeaderRenderer?: Record<string, any> & { pollQuestion?: MessageRuns } };
            choices?: (Record<string, any> & {
                text?: MessageRuns;
                voteRatio?: number;
                votePercentage?: SimpleText;
            })[];
        }
    };
};

/** A single message was removed. */
export type MessageDeleted = Record<string, any> & {
    targetItemId: string;
};

/** Every message of one author was removed (a ban or a timeout). */
export type AuthorMessagesDeleted = Record<string, any> & {
    externalChannelId: string;
};

export type ReactionBucket = Record<string, any> & {
    totalReactions?: number;
    duration?: { seconds: string };
    intensityScore?: number;
    reactionsData?: { unicodeEmojiId: string, reactionCount: number }[];
};

/** The emoji reactions sent since the previous update, in buckets of a second or so. */
export type ReactionUpdate = Record<string, any> & {
    key: string;
    reactionBuckets?: ReactionBucket[];
    updateTimeUsec?: string;
};

export type ChatItem = Record<string, any> & {
    liveChatTextMessageRenderer?: ChatMessage;
    liveChatPaidMessageRenderer?: SuperChatMessage;
    liveChatPaidStickerRenderer?: SuperStickerMessage;
    liveChatMembershipItemRenderer?: MembershipMessage;
    liveChatSponsorshipsGiftPurchaseAnnouncementRenderer?: MembershipGiftMessage;
    liveChatSponsorshipsGiftRedemptionAnnouncementRenderer?: MembershipGiftRedemptionMessage;
    liveChatViewerEngagementMessageRenderer?: EngagementMessage;
    liveChatModeChangeMessageRenderer?: ModeChangeMessage;
    giftMessageViewModel?: GiftMessage;
};

/**
 * One entry of a live chat response's `actions` list. Exactly one of the action keys is set.
 */
export type ChatAction = Record<string, any> & {
    addChatItemAction?: { item: ChatItem, clientId?: string };
    removeChatItemAction?: MessageDeleted;
    markChatItemAsDeletedAction?: MessageDeleted;
    removeChatItemByAuthorAction?: AuthorMessagesDeleted;
    markChatItemsByAuthorAsDeletedAction?: AuthorMessagesDeleted;
    addBannerToLiveChatCommand?: Record<string, any>;
    addLiveChatTickerItemAction?: Record<string, any>;
    updateLiveChatPollAction?: PollUpdate;
};

export type ChatContinuationKind =
    'invalidationContinuationData'
    | 'timedContinuationData'
    | 'reloadContinuationData'
    | 'liveChatReplayContinuationData';

export type ChatContinuation = {
    kind: ChatContinuationKind | string;
    token: string;
    /** How long YouTube's own client would wait before asking again. */
    timeoutMs: number | null;
};

/**
 * Which of the two chat feeds to read.
 *
 * - `live`: every message ("Live chat" in YouTube's menu).
 * - `top`: YouTube's filtered feed ("Top chat"), which hides some messages such as likely spam.
 */
export type ChatMode = 'live' | 'top';

export type ChatFeeds = Record<ChatMode, string | null>;

/**
 * The untouched body of `youtubei/v1/live_chat/get_live_chat`.
 */
export type LiveChatRawResponse = Record<string, any> & {
    responseContext?: Record<string, any>;
    continuationContents?: {
        liveChatContinuation?: Record<string, any> & {
            continuations?: Record<string, any>[];
            actions?: ChatAction[];
        }
    };
    frameworkUpdates?: {
        entityBatchUpdate?: {
            mutations?: (Record<string, any> & { entityKey?: string, payload?: Record<string, any> })[]
        }
    };
};

/**
 * A live chat response, with the parts the client needs pulled out.
 */
export type LiveChatResponse = {
    /** The token for the next request, or `null` when the chat has nothing more to give (the stream ended). */
    continuation: ChatContinuation | null;
    /**
     * Tokens that reopen the chat on each of its two feeds. Only a response to a token that opens
     * the chat (the one from the page, or one of these) carries them; `null` otherwise.
     */
    feeds: ChatFeeds | null;
    actions: ChatAction[];
    reactions: ReactionUpdate[];
    raw: LiveChatRawResponse;
};
