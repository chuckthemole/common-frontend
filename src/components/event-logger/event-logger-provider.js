
import React, { useMemo, useCallback, useEffect } from "react";

import logger from "../../logger";
import { EventLoggerContext } from "./event-logger-context";
import { EventLoggerService } from "./event-logger-service";
import { EventLoggerApiService } from "./event-logger-api-service";
import { useCurrentUser } from '../user/current-user';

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
function createEventLoggerTransport({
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
     * Promise.allSettled ensures all transports finish, even if one fails.
     *
     * @param {Object} payload
     * @returns {Promise<Array>}
     */
    return async (payload) => {

        logger.debug(`${PREFIX} Dispatching event`, {
            event: payload?.event,
            transportCount: transports.length
        });

        const results = await Promise.allSettled(
            transports.map(({ execute }) => execute(payload))
        );

        const failures = [];

        results.forEach((result, index) => {

            const transportName = transports[index].name;

            if (result.status === "rejected") {

                failures.push({
                    transport: transportName,
                    reason: result.reason
                });

                logger.error(
                    `${PREFIX} Event transport failed: ${transportName}`,
                    result.reason
                );

            } else {

                logger.debug(
                    `${PREFIX} Event transport completed: ${transportName}`
                );

            }

        });

        if (failures.length > 0) {

            throw new AggregateError(
                failures.map(({ reason }) => reason),
                `${PREFIX} One or more event transports failed`
            );

        }

        logger.debug(`${PREFIX} Event dispatched successfully`, {
            event: payload?.event,
            transportCount: transports.length
        });

        return results.map(({ value }) => value);
    };
}


// =============================================================================
// Event Logger Provider
// =============================================================================

/**
 * Provides event logging and event-log API operations to React consumers.
 *
 * EventLoggerProvider exposes two independent services:
 *
 * EventLoggerService:
 * - Creates and enriches application event payloads.
 * - Dispatches events through the configured transports.
 *
 * EventLoggerApiService:
 * - Retrieves persisted event logs.
 * - Updates and deletes persisted event logs.
 *
 * The optional eventStore is injected by the caller. The provider does not
 * construct, configure, or manage the lifecycle of the underlying store.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {boolean} [props.enabled=true]
 * @param {Object} [props.endpoints={}]
 * @param {Object} [props.context={}]
 * @param {Object} [props.apiClient]
 * @param {string|null} [props.apiName=null]
 * @param {Object|null} [props.eventStore=null]
 *
 * @returns {JSX.Element}
 */
export function EventLoggerProvider({
    children,
    enabled = true,
    endpoints = {},
    context = {},
    apiClient,
    apiName = null,
    eventStore = null
}) {

    const { user: currentUser, isAuthenticated } = useCurrentUser();

    // =========================================================================
    // Services
    // =========================================================================

    /**
     * Create the event submission transport.
     *
     * When enabled, this can dispatch to the local event store, API, or both.
     */
    const transport = useMemo(() => {

        if (!enabled) {

            logger.debug(`${PREFIX} Event logging is disabled`);

            return null;
        }

        return createEventLoggerTransport({
            endpoints,
            apiClient,
            eventStore
        });

    }, [enabled, endpoints, apiClient, eventStore]);


    /**
     * Event generation service.
     *
     * Recreated when its transport or context changes.
     */
    const eventLogger = useMemo(() => {

        logger.debug(`${PREFIX} Initializing EventLoggerService`);

        if (currentUser) {

            const userContext = {
                userId: currentUser?.id,
                username: currentUser?.username,
                isAuthenticated: isAuthenticated
            };
            logger.debug(`${PREFIX} Adding current user to event context`, userContext);

            return new EventLoggerService({
                transport,
                context: { ...context, ...userContext }
            });
        }


        return new EventLoggerService({
            transport,
            context
        });

    }, [transport, context, currentUser]);


    /**
     * API service for persisted event logs.
     *
     * Uses ApiResourcePersistence internally and resolves the API client
     * through the configured apiName.
     *
     * This service remains available independently of the enabled flag.
     */
    const eventLogApi = useMemo(() => {

        logger.debug(`${PREFIX} Initializing EventLoggerApiService`, {
            apiName
        });

        return new EventLoggerApiService({
            endpoints,
            apiName
        });

    }, [endpoints, apiName]);


    // =========================================================================
    // Event Logger Operations
    // =========================================================================

    /**
     * Log an application event.
     *
     * EventLoggerService owns event enrichment and dispatch behavior.
     *
     * @param {string} event
     * @param {Object} [metadata={}]
     */
    const logEvent = useCallback((event, metadata = {}) => {

        if (!enabled) {

            logger.debug(
                `${PREFIX} Ignoring event; event logging is disabled`,
                { event }
            );

            return;
        }

        eventLogger.log(event, { metadata });

    }, [enabled, eventLogger]);


    /**
     * Update the event logger's contextual information.
     *
     * @param {Object} nextContext
     */
    const setContext = useCallback((nextContext) => {

        eventLogger.setContext(nextContext);

    }, [eventLogger]);


    // =========================================================================
    // Event Log API Operations
    // =========================================================================

    /**
     * Retrieve an event log by ID.
     *
     * @param {string|number|null} id
     * @returns {Promise<Object|null>}
     */
    const getEventLog = useCallback((id) => {

        return eventLogApi.getEvent(id);

    }, [eventLogApi]);


    /**
     * Retrieve event logs using standardized query options.
     *
     * @param {ResourceQueryOptions} [options={}]
     * @returns {Promise<ResourcePage>}
     */
    const getAllEventLogs = useCallback((options = {}) => {

        return eventLogApi.getAll(options);

    }, [eventLogApi]);


    /**
     * Update an existing event log.
     *
     * @param {string|number|null} id
     * @param {Object} data
     * @returns {Promise<Object|null>}
     */
    const updateEventLog = useCallback((id, data) => {

        return eventLogApi.updateEvent(id, data);

    }, [eventLogApi]);


    /**
     * Delete an event log.
     *
     * @param {string|number|null} id
     * @returns {Promise<boolean>}
     */
    const deleteEventLog = useCallback((id) => {

        return eventLogApi.deleteEvent(id);

    }, [eventLogApi]);


    // =========================================================================
    // Context Value
    // =========================================================================

    /**
     * Memoize the context value to prevent unnecessary consumer renders.
     */
    const value = useMemo(() => ({

        // Event generation
        logEvent,
        setContext,

        // Persisted event-log operations
        getEventLog,
        getAllEventLogs,
        updateEventLog,
        deleteEventLog

    }), [
        logEvent,
        setContext,
        getEventLog,
        getAllEventLogs,
        updateEventLog,
        deleteEventLog
    ]);


    // =========================================================================
    // Render
    // =========================================================================

    return (
        <EventLoggerContext.Provider value={value}>
            {children}
        </EventLoggerContext.Provider>
    );
}
