import TypedEventEmitter from 'typed-emitter';
import type {
    AuthorMessagesDeleted,
    ChatAction,
    ChatItem,
    ChatMessage,
    EngagementMessage,
    GiftMessage,
    LiveChatResponse,
    PollUpdate,
    MembershipGiftMessage,
    MembershipGiftRedemptionMessage,
    MembershipMessage,
    MessageDeleted,
    ModeChangeMessage,
    ReactionUpdate,
    SuperChatMessage,
    SuperStickerMessage
} from '@/types/chat';
import type { LiveInfo } from '@/types/client';

export enum ConnectState {
    DISCONNECTED = 'DISCONNECTED',
    CONNECTING = 'CONNECTING',
    CONNECTED = 'CONNECTED'
}

export enum ControlEvent {
    CONNECTED = 'connected',
    DISCONNECTED = 'disconnected',
    ERROR = 'error',
    /** Every chat response, as received. */
    RAW_DATA = 'rawData',
    /** Every chat action, before it is sorted into a {@link ChatEvent}. Fires for actions without an event of their own too. */
    CHAT_ACTION = 'chatAction'
}

export enum ChatEvent {
    CHAT = 'chat',
    SUPER_CHAT = 'superChat',
    SUPER_STICKER = 'superSticker',
    MEMBERSHIP = 'membership',
    MEMBERSHIP_GIFT = 'membershipGift',
    MEMBERSHIP_GIFT_REDEMPTION = 'membershipGiftRedemption',
    GIFT = 'gift',
    POLL_UPDATE = 'pollUpdate',
    ENGAGEMENT = 'engagement',
    MODE_CHANGE = 'modeChange',
    MESSAGE_DELETED = 'messageDeleted',
    AUTHOR_MESSAGES_DELETED = 'authorMessagesDeleted',
    BANNER = 'banner',
    TICKER = 'ticker',
    REACTION = 'reaction',
    STREAM_END = 'streamEnd'
}

/**
 * The event each kind of chat item is emitted as. Keys are the renderer names YouTube uses inside
 * `addChatItemAction.item`.
 */
export const ChatItemEventMap = {
    liveChatTextMessageRenderer: ChatEvent.CHAT,
    liveChatPaidMessageRenderer: ChatEvent.SUPER_CHAT,
    liveChatPaidStickerRenderer: ChatEvent.SUPER_STICKER,
    liveChatMembershipItemRenderer: ChatEvent.MEMBERSHIP,
    liveChatSponsorshipsGiftPurchaseAnnouncementRenderer: ChatEvent.MEMBERSHIP_GIFT,
    liveChatSponsorshipsGiftRedemptionAnnouncementRenderer: ChatEvent.MEMBERSHIP_GIFT_REDEMPTION,
    liveChatViewerEngagementMessageRenderer: ChatEvent.ENGAGEMENT,
    liveChatModeChangeMessageRenderer: ChatEvent.MODE_CHANGE,
    giftMessageViewModel: ChatEvent.GIFT
} as const satisfies { [K in keyof ChatItem]?: ChatEvent };

/**
 * The event each kind of chat action is emitted as, for the actions that are not a new chat item.
 */
export const ChatActionEventMap = {
    removeChatItemAction: ChatEvent.MESSAGE_DELETED,
    markChatItemAsDeletedAction: ChatEvent.MESSAGE_DELETED,
    removeChatItemByAuthorAction: ChatEvent.AUTHOR_MESSAGES_DELETED,
    markChatItemsByAuthorAsDeletedAction: ChatEvent.AUTHOR_MESSAGES_DELETED,
    addBannerToLiveChatCommand: ChatEvent.BANNER,
    addLiveChatTickerItemAction: ChatEvent.TICKER,
    updateLiveChatPollAction: ChatEvent.POLL_UPDATE
} as const satisfies { [K in keyof ChatAction]?: ChatEvent };

export type YouTubeLiveConnectionState = {
    isConnected: boolean,
    isConnecting: boolean,
    videoId: string | null,
    liveInfo: LiveInfo | null
};

export type DisconnectReason = 'disconnected' | 'streamEnded' | 'failed';

export type ClientEventMap = {

    // Control events
    [ControlEvent.CONNECTED]: (state: YouTubeLiveConnectionState) => void;
    [ControlEvent.DISCONNECTED]: (event: { reason: DisconnectReason, error?: Error }) => void;
    [ControlEvent.ERROR]: (event: { info: string, exception: Error }) => void;
    [ControlEvent.RAW_DATA]: (response: LiveChatResponse) => void;
    [ControlEvent.CHAT_ACTION]: (action: ChatAction) => void;

    // Chat events
    [ChatEvent.CHAT]: (message: ChatMessage) => void;
    [ChatEvent.SUPER_CHAT]: (message: SuperChatMessage) => void;
    [ChatEvent.SUPER_STICKER]: (message: SuperStickerMessage) => void;
    [ChatEvent.MEMBERSHIP]: (message: MembershipMessage) => void;
    [ChatEvent.MEMBERSHIP_GIFT]: (message: MembershipGiftMessage) => void;
    [ChatEvent.MEMBERSHIP_GIFT_REDEMPTION]: (message: MembershipGiftRedemptionMessage) => void;
    [ChatEvent.GIFT]: (message: GiftMessage) => void;
    [ChatEvent.POLL_UPDATE]: (update: PollUpdate) => void;
    [ChatEvent.ENGAGEMENT]: (message: EngagementMessage) => void;
    [ChatEvent.MODE_CHANGE]: (message: ModeChangeMessage) => void;
    [ChatEvent.MESSAGE_DELETED]: (event: MessageDeleted) => void;
    [ChatEvent.AUTHOR_MESSAGES_DELETED]: (event: AuthorMessagesDeleted) => void;
    [ChatEvent.BANNER]: (banner: Record<string, any>) => void;
    [ChatEvent.TICKER]: (ticker: Record<string, any>) => void;
    [ChatEvent.REACTION]: (update: ReactionUpdate) => void;
    [ChatEvent.STREAM_END]: () => void;
};

export type YouTubeTypedClient = new () => TypedEventEmitter<ClientEventMap>;

export type LiveChatPollerCloseEvent = { reason: DisconnectReason, error?: Error };

export type LiveChatPollerEventMap = {
    chatResponse: (response: LiveChatResponse) => void;
    pollError: (error: Error) => void;
    close: (event: LiveChatPollerCloseEvent) => void;
};

export type LiveChatTypedPoller = new () => TypedEventEmitter<LiveChatPollerEventMap>;
