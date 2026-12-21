import logger from "../../logger";

const PREFIX = "[EventLoggerProvider]";

// =============================================================================
// Transport Factory
// =============================================================================

/**
 * Creates the configured event logger transports.
 *
 * Transports are independent destinations for newly generated events.
 * Multiple transports can be configured simultaneously.
 *
 * Supported transports:
 * - EventStore: Local or otherwise injected event persistence.
 * - API: Remote event submission through the configured API client.
 *
 * A transport failure does not prevent other transports from completing.
 * However, if any transport fails, the returned promise rejects with an
 * AggregateError after all configured transports have settled.
 *
 * @param {Object} config
 * @param {Object} [config.endpoints={}]
 * @param {Object} [config.apiClient]
 * @param {Object|null} [config.eventStore=null]
 *
 * @returns {Function|null} Async transport function, or null if none exist.
 */
export function createEventLoggerTransport({
    endpoints = {},
    apiClient,
    eventStore = null
} = {}) {

    const transports = [];

    // -------------------------------------------------------------------------
    // Local Event Store Transport
    // -------------------------------------------------------------------------

    if (eventStore) {

        if (typeof eventStore.create !== "function") {
            throw new TypeError(
                `${PREFIX} Invalid eventStore: expected a create(payload) method`
            );
        }

        logger.debug(`${PREFIX} Registering event store transport`);

        transports.push({
            name: "eventStore",
            execute: (payload) => eventStore.create(payload)
        });

    }

    // -------------------------------------------------------------------------
    // API Transport
    // -------------------------------------------------------------------------

    if (endpoints.createEvent && apiClient) {

        if (typeof apiClient.post !== "function") {
            throw new TypeError(
                `${PREFIX} Invalid apiClient: expected a post(url, data) method`
            );
        }

        logger.debug(`${PREFIX} Registering API transport`, {
            endpoint: endpoints.createEvent
        });

        transports.push({
            name: "api",
            execute: (payload) => apiClient.post(
                endpoints.createEvent,
                payload
            )
        });

    } else {

        logger.debug(`${PREFIX} API transport unavailable`, {
            hasCreateEndpoint: Boolean(endpoints.createEvent),
            hasApiClient: Boolean(apiClient)
        });

    }

    // -------------------------------------------------------------------------
    // Additional Transports
    // -------------------------------------------------------------------------

    /*
     * Additional transports can be registered here in the future.
     *
     * Example:
     *
     * transports.push({
     *     name: "analytics",
     *     execute: (payload) => analytics.track(payload)
     * });
     */

    // No configured destinations.
    if (transports.length === 0) {

        logger.debug(`${PREFIX} No event transports configured`);

        return null;
    }

    logger.debug(`${PREFIX} Event transports configured`, {
        transports: transports.map(({ name }) => name)
    });

    // -------------------------------------------------------------------------
    // Combined Transport
    // -------------------------------------------------------------------------

    /**
     * Dispatch an event to every configured transport.
     *
     * All transports are allowed to complete before failures are reported.
     *
     * @param {Object} payload
     * @returns {Promise<Array>} Results from successful transports.
     * @throws {AggregateError} If one or more transports fail.
     */
    return async (payload) => {

        logger.debug(`${PREFIX} Dispatching event`, {
            event: payload?.event,
            transportCount: transports.length
        });

        // Promise.resolve().then() also captures synchronous exceptions
        // thrown by individual transport implementations.
        const results = await Promise.allSettled(
            transports.map(({ execute }) =>
                Promise.resolve().then(() => execute(payload))
            )
        );

        const failures = [];
        const successfulResults = [];

        results.forEach((result, index) => {

            const transportName = transports[index].name;

            if (result.status === "rejected") {

                const error = result.reason instanceof Error
                    ? result.reason
                    : new Error(String(result.reason));

                error.transport = transportName;

                failures.push(error);

                logger.error(
                    `${PREFIX} Event transport failed: ${transportName}`,
                    error
                );

                logger.error(
                    `${PREFIX} Event transport failed: ${transportName}`,
                    {
                        message: result.reason?.message,
                        status: result.reason?.response?.status,
                        responseData: result.reason?.response?.data,
                        requestPayload: payload,
                    }
                );

            } else {

                successfulResults.push(result.value);

                logger.debug(
                    `${PREFIX} Event transport completed: ${transportName}`
                );

            }

        });

        if (failures.length > 0) {

            logger.error(`${PREFIX} Event dispatch completed with failures`, {
                event: payload?.event,
                failureCount: failures.length,
                failedTransports: failures.map(
                    (error) => error.transport
                )
            });

            throw new AggregateError(
                failures,
                `${PREFIX} One or more event transports failed`
            );

        }

        logger.debug(`${PREFIX} Event dispatched successfully`, {
            event: payload?.event,
            transportCount: transports.length
        });

        return successfulResults;
    };
}