/**
 * Application wide constants.
 *
 * Keep generic, reusable values here.
 * Feature specific constants should live alongside their respective modules.
 */

// =============================================================================
// Immutable Defaults
// =============================================================================

/**
 * Shared empty values.
 *
 * Useful as default props, function arguments, and initial values.
 */
export const EMPTY_OBJECT = Object.freeze({});
export const EMPTY_ARRAY = Object.freeze([]);

/**
 * No-operation callback.
 *
 * Useful for optional callbacks that don't require conditional invocation.
 */
export const NOOP = () => { };

/**
 * Default boolean values.
 */
export const DEFAULT_ENABLED = true;
export const DEFAULT_DISABLED = false;

// =============================================================================
// Pagination
// =============================================================================

/**
 * Pagination defaults.
 *
 * Page numbering is zero-based to align with Spring Data pagination.
 */
export const DEFAULT_PAGE = 0;
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;
export const MIN_PAGE_SIZE = 1;

/**
 * Standard pagination configuration.
 */
export const DEFAULT_PAGINATION = Object.freeze({
    page: DEFAULT_PAGE,
    pageSize: DEFAULT_PAGE_SIZE,
});

// =============================================================================
// API / HTTP
// =============================================================================

/**
 * Common HTTP status codes.
 */
export const HTTP_STATUS = Object.freeze({
    OK: 200,
    CREATED: 201,
    ACCEPTED: 202,
    NO_CONTENT: 204,

    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    METHOD_NOT_ALLOWED: 405,
    CONFLICT: 409,
    UNPROCESSABLE_ENTITY: 422,
    TOO_MANY_REQUESTS: 429,

    INTERNAL_SERVER_ERROR: 500,
    NOT_IMPLEMENTED: 501,
    BAD_GATEWAY: 502,
    SERVICE_UNAVAILABLE: 503,
    GATEWAY_TIMEOUT: 504,
});

/**
 * Common HTTP methods.
 */
export const HTTP_METHOD = Object.freeze({
    GET: "GET",
    POST: "POST",
    PUT: "PUT",
    PATCH: "PATCH",
    DELETE: "DELETE",
});

/**
 * Common content types.
 */
export const CONTENT_TYPE = Object.freeze({
    JSON: "application/json",
    TEXT: "text/plain",
    FORM_URL_ENCODED: "application/x-www-form-urlencoded",
    MULTIPART: "multipart/form-data",
});

/**
 * Default API request headers.
 */
export const DEFAULT_API_HEADERS = Object.freeze({
    Accept: CONTENT_TYPE.JSON,
    "Content-Type": CONTENT_TYPE.JSON,
});

// =============================================================================
// Time / Date
// =============================================================================

export const TIME = Object.freeze({
    SECOND: 1000,
    MINUTE: 60 * 1000,
    HOUR: 60 * 60 * 1000,
    DAY: 24 * 60 * 60 * 1000,
});

/**
 * Common date/time format identifiers.
 *
 * These are identifiers, not format strings for a particular date library.
 */
export const DATE_FORMAT = Object.freeze({
    ISO: "iso",
    DATE: "date",
    TIME: "time",
    DATETIME: "datetime",
});

// =============================================================================
// Common Limits
// =============================================================================

export const LIMITS = Object.freeze({
    DEFAULT_SEARCH_LENGTH: 2,
    MAX_SEARCH_LENGTH: 255,
    DEFAULT_TIMEOUT_MS: 30 * TIME.SECOND,
    MAX_RETRIES: 3,
});

// =============================================================================
// Common Application Values
// =============================================================================

export const UNKNOWN = "Unknown";
export const ALL = "ALL";
export const NONE = "NONE";
