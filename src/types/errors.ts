class ConnectError extends Error {
    constructor(message: string) {
        super(message);
        this.name = this.constructor.name;
    }
}

type RouteErrorConfig = {
    routeId: string;
    requestErr?: Error
}

/**
 * The channel, handle or video given to the connection could not be understood.
 */
export class InvalidChannelError extends Error {
    constructor(message: string) {
        super(message);
        this.name = this.constructor.name;
    }
}

/**
 * YouTube answered, but not with what the route needs: a missing data blob, a consent wall, a
 * response without a continuation.
 */
export class InvalidResponseError extends Error {
    constructor(
        public readonly config: RouteErrorConfig,
        ...args: string[]
    ) {
        super(`[${config.routeId}] ${args.join(' ')}`);
        this.name = this.constructor.name;
    }
}

/**
 * The channel does not exist (YouTube answered 404 for its page).
 */
export class UserNotFoundError extends Error {
    constructor(
        public readonly config: RouteErrorConfig,
        ...args: string[]
    ) {
        super(`[${config.routeId}] ${args.join(' ')}`);
        this.name = this.constructor.name;
    }
}

/**
 * The video does not exist, is private, or cannot be played.
 */
export class VideoUnavailableError extends Error {
    constructor(
        public readonly config: RouteErrorConfig & { status?: string },
        ...args: string[]
    ) {
        super(`[${config.routeId}] ${args.join(' ')}`);
        this.name = this.constructor.name;
    }
}

export class AlreadyConnectingError extends ConnectError {
}

export class AlreadyConnectedError extends ConnectError {
}

/**
 * The channel exists but is not live right now.
 */
export class UserOfflineError extends ConnectError {
}

/**
 * The stream is live but has no chat to read (chat turned off, or a members-only chat).
 */
export class ChatUnavailableError extends ConnectError {
}
