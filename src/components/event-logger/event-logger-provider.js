
import React, { useMemo, useCallback, useEffect } from "react";

import logger from "../../logger";
import { createTransportDispatcher } from "../../transport/create-transport-dispatcher";
import { EventLoggerContext } from "./event-logger-context";
import { EventLoggerService } from "./service/event-logger-service";
import { EventLoggerApiService } from "./service/event-logger-api-service";
import { useCurrentUser } from '../user/current-user';
import { getApi } from "../../api/client/api";

const PREFIX = "[EventLoggerProvider]";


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

        const apiClient = getApi();
        return createTransportDispatcher([
            // {
            //     name: "eventStore",
            //     execute: (payload) => eventStore.create(payload)
            // },
            {
                name: "api",
                execute: (payload) => apiClient.post(endpoints.createEvent, payload)
            }
        ], {
            loggerPrefix: PREFIX
        });

    }, [enabled, eventStore, endpoints]);

    //     return createEventLoggerTransport({
    //         endpoints,
    //         apiClient,
    //         eventStore
    //     });

    // }, [enabled, endpoints, eventStore]);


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
    const logEvent = useCallback(async (event, metadata = {}) => {

        if (!enabled) {

            logger.debug(
                `${PREFIX} Ignoring event; event logging is disabled`,
                { event }
            );

            return;
        }

        return await eventLogger.log(event, { metadata });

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
