
import React, {
    useState,
    useMemo,
    useCallback
} from "react";

import logger from "../../logger";
import { EventLoggerContext } from "./event-logger-context";
import { EventLoggerApiService } from "./service/event-logger-api-service";
import { useCurrentUser } from "../user/current-user";
import { EMPTY_OBJECT } from "../../constants/constants";

const PREFIX = "[EventLoggerProvider]";

// =============================================================================
// Event Logger Provider
// =============================================================================

/**
 * Provides event logging and persisted event-log operations to React consumers.
 *
 * Responsibilities:
 *
 * Event logging:
 * - Constructs normalized event payloads.
 * - Enriches events with application and authenticated-user context.
 * - Submits events through EventLoggerApiService.
 *
 * Event-log management:
 * - Retrieves persisted event logs.
 * - Updates existing event logs.
 * - Deletes persisted event logs.
 *
 * The provider does not depend on an event registry or transport abstraction.
 *
 * EventLoggerApiService owns communication with the backend.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {boolean} [props.enabled=true]
 * @param {Object} [props.endpoints={}]
 * @param {Object} [props.context={}]
 * @param {string|null} [props.apiName=null]
 *
 * @returns {JSX.Element}
 */
export function EventLoggerProvider({
    children,
    enabled = true,
    endpoints = EMPTY_OBJECT,
    context = EMPTY_OBJECT,
    apiName = null
}) {

    const {
        user: currentUser,
        isAuthenticated
    } = useCurrentUser();

    // =========================================================================
    // Application Context
    // =========================================================================

    /**
     * Maintain application-level event context.
     *
     * The initial context comes from the provider's context prop.
     * Subsequent changes are made through setContext().
     *
     * Context is merged rather than replaced so consumers can update individual
     * properties without losing previously established context.
     */
    const [applicationContext, setApplicationContext] = useState(
        () => ({ ...context })
    );

    /**
     * Update application-level event context.
     *
     * Existing properties are preserved unless explicitly overwritten.
     *
     * @param {Object} nextContext
     */
    const setContext = useCallback((nextContext = {}) => {

        if (
            !nextContext ||
            typeof nextContext !== "object" ||
            Array.isArray(nextContext)
        ) {
            logger.warn(`${PREFIX} Invalid context update; expected an object`);
            return;
        }

        setApplicationContext((previousContext) => ({
            ...previousContext,
            ...nextContext
        }));

        logger.debug(`${PREFIX} Application context updated`);

    }, []);


    // =========================================================================
    // API Service
    // =========================================================================

    /**
     * API service for persisted event logs.
     *
     * EventLoggerApiService encapsulates the underlying persistence/API
     * implementation and exposes the event-specific CRUD operations.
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
    // Event Logging
    // =========================================================================

    /**
     * Submit an application event.
     *
     * The caller supplies the event name and may optionally specify its component/action.
     *
     * The backend currently requires:
     * - event
     * - component
     * - action
     * - userId
     *
     * Defaults are provided for component and action when omitted.
     *
     * @param {string} event
     * @param {Object} [metadata={}]
     * @param {Object} [options={}]
     * @param {string} [options.component="application"]
     * @param {string} [options.action="OTHER"]
     *
     * @returns {Promise<Object|null>} Submitted payload, or null if disabled.
     */
    const logEvent = useCallback(async (
        event,
        metadata = {},
        {
            component = "application",
            action = "OTHER"
        } = {}
    ) => {

        // ---------------------------------------------------------------------
        // Check whether event logging is enabled
        // ---------------------------------------------------------------------

        if (!enabled) {

            logger.debug(
                `${PREFIX} Ignoring event; event logging is disabled`,
                { event }
            );

            return null;
        }

        // ---------------------------------------------------------------------
        // Validate basic input
        // ---------------------------------------------------------------------

        if (typeof event !== "string" || !event.trim()) {
            throw new TypeError(
                `${PREFIX} Event must be a non-empty string`
            );
        }

        if (typeof component !== "string" || !component.trim()) {
            throw new TypeError(
                `${PREFIX} Component must be a non-empty string`
            );
        }

        if (typeof action !== "string" || !action.trim()) {
            throw new TypeError(
                `${PREFIX} Action must be a non-empty string`
            );
        }

        if (
            metadata === null ||
            typeof metadata !== "object" ||
            Array.isArray(metadata)
        ) {
            throw new TypeError(
                `${PREFIX} Metadata must be an object`
            );
        }

        // ---------------------------------------------------------------------
        // Build event payload
        // ---------------------------------------------------------------------

        const userContext = {
            userId: currentUser?.id ?? null,
            username: currentUser?.username ?? null,
            isAuthenticated: Boolean(isAuthenticated)
        };

        const payload = {
            event: event.trim(),
            component: component.trim(),
            action: action.trim().toUpperCase(),
            userId: userContext.userId,

            // Application context is enriched with current authentication data.
            // Authentication values take precedence over manually supplied
            // context values to avoid stale user information.
            context: {
                ...applicationContext,
                ...userContext
            },

            metadata
        };

        logger.debug(`${PREFIX} Submitting event`, {
            event: payload.event,
            component: payload.component,
            action: payload.action,
            userId: payload.userId
        });

        // ---------------------------------------------------------------------
        // Submit event
        // ---------------------------------------------------------------------

        try {

            await eventLogApi.createEvent(payload);

            logger.debug(`${PREFIX} Event submitted successfully`, {
                event: payload.event
            });

            return payload;

        } catch (error) {

            logger.error(`${PREFIX} Failed to submit event`, {
                event: payload.event,
                component: payload.component,
                message: error?.message,
                status: error?.response?.status
            });

            throw error;
        }

    }, [
        enabled,
        currentUser,
        isAuthenticated,
        applicationContext,
        eventLogApi
    ]);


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
     * Delete an existing event log.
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
     * Expose event logging and event-log management operations.
     *
     * Memoization prevents unnecessary context-driven consumer renders when
     * the exposed operations have not changed.
     */
    const value = useMemo(() => ({

        // Event generation and application context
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
