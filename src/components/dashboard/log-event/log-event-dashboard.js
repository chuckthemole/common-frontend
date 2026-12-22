import { faClock, faInfo } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import React, {
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

import logger, { useScopedLogger } from "../../../logger";

import {
    TimestampFormat,
    cycleTimestampFormat,
    filterEvents,
    formatTimestamp,
    getColumns,
    highlightText,
    sortRows,
} from "../../../utils";

import { SingleSelector, ToggleSwitch } from "../../dashboard-elements";

import {
    EventLoggerRetentionModal,
    useEventLogger,
    eventRegistryManager,
    flattenEvent,
    isHomogeneousMetadata,
} from "../../event-logger";

import {
    ConfirmModal,
    PortalContainer,
    Tooltip,
    useRumpusModal,
    useToast,
} from "../../ui";

import { useSort } from "../../hooks/use-sort";

export const EventViewMode = Object.freeze({
    JSON: "json",
    TABLE: "table",
    TIMELINE: "timeline", // TODO: not implemented
});

const PREFIX = "[EventDashboard]";

/**
 * Number of events requested per API page.
 *
 * The dashboard loads all available pages so that its existing client-side
 * filtering and sorting behavior continues to work across the loaded dataset.
 */
const EVENT_PAGE_SIZE = 100;

/**
 * Normalize an event returned by the backend for compatibility with
 * existing dashboard utilities.
 *
 * The backend uses `component` and `userId`; older dashboard utilities
 * sometimes expect `entity` and `context.userId`.
 *
 * The original backend fields are preserved.
 *
 * @param {Object} event
 * @returns {Object}
 */
const normalizeEvent = (event) => {
    if (!event || typeof event !== "object") {
        return event;
    }

    return {
        ...event,

        // Older dashboard utilities may refer to entity.
        entity:
            event.entity ??
            event.component ??
            eventRegistryManager.getEntity?.(event.event) ??
            "Unknown",

        // Preserve the backend's top-level userId while supporting
        // existing utilities that read context.userId.
        context: {
            ...(event.context ?? {}),
            userId:
                event.context?.userId ??
                event.userId ??
                null,
        },
    };
};

/**
 * Extract the event array from the standardized ResourcePage response.
 *
 * EventLoggerApiService is expected to return a ResourcePage containing
 * `items`. The additional shapes make this component tolerant of common
 * API response formats if the service is changed later.
 *
 * @param {Object|Array} response
 * @returns {Array}
 */
const getPageItems = (response) => {
    if (Array.isArray(response)) {
        return response;
    }

    if (Array.isArray(response?.items)) {
        return response.items;
    }

    if (Array.isArray(response?.content)) {
        return response.content;
    }

    throw new Error(
        `${PREFIX} Invalid event collection response: expected an array of events`
    );
};

/**
 * EventDashboard
 * -----------------------------------------------------------------------------
 *
 * Debugging and inspection interface for persisted application event logs.
 *
 * Data is retrieved and managed through EventLoggerProvider.
 *
 * Features:
 * - Backend-backed event retrieval
 * - Entity/component filtering
 * - Search with debouncing
 * - JSON and table views
 * - Client-side sorting
 * - Expandable metadata
 * - Timestamp format cycling
 * - Optional externally supplied bulk-delete operation
 *
 * @param {Object} props
 * @param {string} [props.initialViewMode]
 * @param {Function|null} [props.onClearAll]
 *        Optional callback that performs a backend bulk-delete operation.
 *        It should return a Promise.
 *
 * @returns {JSX.Element}
 */
export default function EventDashboard({
    initialViewMode = EventViewMode.TABLE,
    onClearAll = null,
}) {
    const SCOPED_LOGGER = useScopedLogger("EventDashboard", logger);

    // =========================================================================
    // Provider
    // =========================================================================

    const {
        getAllEventLogs,
    } = useEventLogger();

    if (typeof getAllEventLogs !== "function") {
        throw new Error(
            `${PREFIX} EventDashboard must be rendered inside an EventLoggerProvider`
        );
    }

    // =========================================================================
    // UI Services
    // =========================================================================

    const { openModal } = useRumpusModal();
    const toast = useToast();

    // =========================================================================
    // State
    // =========================================================================

    const [events, setEvents] = useState([]);

    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState(null);
    const [isClearing, setIsClearing] = useState(false);

    const [selectedEntity, setSelectedEntity] = useState("ALL");

    const [viewMode, setViewMode] = useState(initialViewMode);

    const [timestampFormat, setTimestampFormat] = useState(
        TimestampFormat.HUMAN
    );

    const [expandedRowIndex, setExpandedRowIndex] = useState(null);

    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedQuery, setDebouncedQuery] = useState("");

    // =========================================================================
    // Sorting
    // =========================================================================

    const {
        sortConfig,
        toggleSort,
    } = useSort("timestamp", "desc");

    // =========================================================================
    // Search Debouncing
    // =========================================================================

    useEffect(() => {
        const timeout = setTimeout(() => {
            setDebouncedQuery(searchQuery);
        }, 250);

        return () => clearTimeout(timeout);
    }, [searchQuery]);

    // =========================================================================
    // Event Retrieval
    // =========================================================================

    /**
     * Retrieve every page of persisted event logs.
     *
     * The provider returns the standardized ResourcePage contract:
     *
     * {
     *     items: [],
     *     total: 100,
     *     page: 0,
     *     size: 100,
     *     totalPages: 1
     * }
     *
     * @returns {Promise<Array>}
     */
    const loadEvents = useCallback(async () => {
        SCOPED_LOGGER.debug("Loading event logs from API");

        setIsLoading(true);
        setLoadError(null);

        try {
            const allEvents = [];

            let pageNumber = 0;
            let totalPages = 1;

            do {
                SCOPED_LOGGER.debug("Loading event page", {
                    page: pageNumber,
                    pageSize: EVENT_PAGE_SIZE,
                });

                const response = await getAllEventLogs({
                    page: pageNumber,
                    pageSize: EVENT_PAGE_SIZE,
                });

                const pageItems = getPageItems(response);

                allEvents.push(...pageItems);

                /*
                 * ResourcePage metadata is used to determine whether
                 * additional requests are necessary.
                 */
                if (Number.isInteger(response?.totalPages)) {
                    totalPages = response.totalPages;
                } else {
                    /*
                     * Fallback for a plain array or a response without
                     * pagination metadata.
                     */
                    totalPages =
                        pageItems.length < EVENT_PAGE_SIZE
                            ? pageNumber + 1
                            : pageNumber + 2;
                }

                pageNumber += 1;

            } while (pageNumber < totalPages);

            const normalizedEvents = allEvents
                .filter(Boolean)
                .map(normalizeEvent);

            SCOPED_LOGGER.debug("Successfully loaded event logs", {
                count: normalizedEvents.length,
            });

            setEvents(normalizedEvents);

            // A reload may change the available rows and invalidate
            // the currently expanded row.
            setExpandedRowIndex(null);

            return normalizedEvents;

        } catch (err) {
            SCOPED_LOGGER.error(
                "Failed to load event logs from API",
                err
            );

            setLoadError(err);

            toast.error("Failed to load event logs.");

            throw err;

        } finally {
            setIsLoading(false);

            SCOPED_LOGGER.debug("Finished loading event logs");
        }
    }, [getAllEventLogs, SCOPED_LOGGER, toast]);

    /**
     * Load events when the dashboard mounts or the provider API method changes.
     */
    useEffect(() => {
        let cancelled = false;

        const initialLoad = async () => {
            try {
                const loadedEvents = await loadEvents();

                if (cancelled) {
                    return;
                }

                SCOPED_LOGGER.debug(
                    "Initial event load completed",
                    loadedEvents.length
                );

            } catch (err) {
                if (!cancelled) {
                    SCOPED_LOGGER.error(
                        "Initial event load failed",
                        err
                    );
                }
            }
        };

        initialLoad();

        return () => {
            cancelled = true;
        };
    }, [loadEvents, SCOPED_LOGGER]);

    // =========================================================================
    // Entity / Component Filtering
    // =========================================================================

    /**
     * Resolve the entity label for an event.
     *
     * The event registry remains the preferred source of display labels.
     * The backend component field is the fallback.
     *
     * @param {Object} event
     * @returns {string}
     */
    const getEventEntity = useCallback((event) => {
        return (
            eventRegistryManager.getEntity?.(event?.event) ??
            event?.component ??
            event?.entity ??
            "Unknown"
        );
    }, []);

    /**
     * Build entity dropdown options from the loaded events.
     */
    const entityOptions = useMemo(() => {
        const entities = new Set();

        for (const event of events) {
            const entity = getEventEntity(event);

            if (entity) {
                entities.add(entity);
            }
        }

        return [
            {
                value: "ALL",
                label: "All Entities",
            },
            ...Array.from(entities)
                .sort((a, b) => String(a).localeCompare(String(b)))
                .map((entity) => ({
                    value: entity,
                    label: entity,
                })),
        ];
    }, [events, getEventEntity]);

    /**
     * Filter events by selected entity/component.
     */
    const filteredEvents = useMemo(() => {
        if (selectedEntity === "ALL") {
            return events;
        }

        return events.filter(
            (event) => getEventEntity(event) === selectedEntity
        );
    }, [events, selectedEntity, getEventEntity]);

    // =========================================================================
    // Search
    // =========================================================================

    /**
     * Search across common event properties and metadata.
     *
     * The backend's top-level userId and component fields are included.
     */
    const searchedEvents = useMemo(() => {
        if (!debouncedQuery.trim()) {
            return filteredEvents;
        }

        return filterEvents(
            filteredEvents,
            debouncedQuery,
            (event) => ({
                id: event.id ?? "",
                event: event.event ?? "",
                timestamp: event.timestamp ?? "",
                userId: event.userId ?? event.context?.userId ?? "",
                username: event.context?.username ?? "",
                component: event.component ?? event.entity ?? "",
                action: event.action ?? "",
                context: event.context ?? {},
                ...event.metadata,
            })
        );
    }, [filteredEvents, debouncedQuery]);

    // =========================================================================
    // Table Data
    // =========================================================================

    /**
     * Flatten event objects into table rows.
     */
    const tableRows = useMemo(() => {
        const isHomogeneous = isHomogeneousMetadata(searchedEvents);

        const rows = searchedEvents.map((event) => {
            const flattened = flattenEvent(event, {
                isHomogeneous,
            });

            return {
                ...flattened,

                // Preserve the backend event ID for stable identification.
                id: event.id ?? flattened.id,

                // Ensure the backend component is displayed consistently.
                component:
                    event.component ??
                    event.entity ??
                    flattened.component,

                // Keep the backend user ID available to the table.
                userId:
                    event.userId ??
                    event.context?.userId ??
                    flattened.userId,
            };
        });

        return sortRows(rows, sortConfig);
    }, [searchedEvents, sortConfig]);

    /**
     * Resolve the columns displayed by the table.
     */
    const allColumns = useMemo(() => {
        return getColumns(tableRows).filter(
            (column) => column !== "userId" && column !== "id" // Exclude internal-only fields from the table view
        );
    }, [tableRows]);

    // =========================================================================
    // Table Rendering Helpers
    // =========================================================================

    /**
     * Render the sort indicator for a column.
     *
     * @param {string} col
     * @returns {JSX.Element}
     */
    const getSortIndicator = (col) => {
        const isActive = sortConfig.key === col;

        return (
            <span
                className={
                    `rumpus-table--inspection__sort-indicator ${isActive
                        ? "rumpus-table--inspection__sort-indicator--active"
                        : ""
                    }`
                }
            >
                <span className="rumpus-table--inspection__sort-indicator-top">
                    ▴
                </span>

                <span>
                    ▾
                </span>
            </span>
        );
    };

    /**
     * Render an individual table cell.
     *
     * @param {string} col
     * @param {Object} row
     * @returns {JSX.Element|string}
     */
    const renderCell = (col, row) => {
        if (col === "timestamp") {
            return formatTimestamp(
                row[col],
                timestampFormat
            );
        }

        if (
            col === "metadata" &&
            typeof row[col] === "object" &&
            row[col] !== null
        ) {
            return (
                <button
                    type="button"
                    className="button is-small is-light"
                    onClick={() => {
                        setExpandedRowIndex((previous) =>
                            previous === row.__index
                                ? null
                                : row.__index
                        );
                    }}
                >
                    {expandedRowIndex === row.__index
                        ? "Hide"
                        : "View"}
                </button>
            );
        }

        const value =
            typeof row[col] === "object" && row[col] !== null
                ? JSON.stringify(row[col])
                : String(row[col] ?? "");

        return (
            <span
                dangerouslySetInnerHTML={{
                    __html: highlightText(value, searchQuery),
                }}
            />
        );
    };

    // =========================================================================
    // Actions
    // =========================================================================

    /**
     * Open the bulk-delete confirmation modal.
     *
     * Bulk deletion is deliberately disabled unless the caller supplies
     * an implementation connected to a backend endpoint.
     */
    const handleClearAll = () => {
        if (typeof onClearAll !== "function") {
            SCOPED_LOGGER.warn(
                "Bulk deletion is unavailable: no onClearAll callback was supplied"
            );

            return;
        }

        SCOPED_LOGGER.info("Opening bulk-delete confirmation");

        openModal("clearLogsModal");
    };

    /**
     * Execute the caller-supplied bulk-delete operation.
     */
    const handleConfirmClearAll = async () => {
        if (typeof onClearAll !== "function") {
            return;
        }

        SCOPED_LOGGER.info("Deleting all event logs");

        setIsClearing(true);

        try {
            await onClearAll();

            setEvents([]);
            setSelectedEntity("ALL");
            setExpandedRowIndex(null);

            toast.success(
                "All event logs have been deleted.",
                {
                    position: "bottom-center",
                    width: "full",
                    duration: null,
                }
            );

        } catch (err) {
            SCOPED_LOGGER.error(
                "Failed to delete all event logs",
                err
            );

            toast.error("Failed to delete event logs.");

        } finally {
            setIsClearing(false);
        }
    };

    /**
     * Refresh the event collection.
     */
    const handleRefresh = async () => {
        try {
            await loadEvents();
        } catch {
            // loadEvents already logs and reports the failure.
        }
    };

    // =========================================================================
    // Derived UI State
    // =========================================================================

    const isJson = viewMode === EventViewMode.JSON;

    const isTyping = searchQuery !== debouncedQuery;

    const hasEvents = events.length > 0;

    const hasFilteredEvents = searchedEvents.length > 0;

    // =========================================================================
    // Render
    // =========================================================================

    return (
        <>
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    height: "100%",
                    overflow: "hidden",
                }}
            >
                {/* =========================================================
                    STICKY TOP BAR
                ========================================================= */}

                <div
                    className="box"
                    style={{
                        position: "sticky",
                        top: 0,
                        zIndex: 10,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "1rem",
                        flexWrap: "wrap",
                    }}
                >
                    <h2 className="title is-5 mb-0">
                        Events
                    </h2>

                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "0.75rem",
                            width: "100%",
                        }}
                    >
                        {/* ================= SEARCH ROW ================= */}

                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                width: "100%",
                            }}
                        >
                            <Tooltip
                                text={
                                    <div>
                                        <div
                                            style={{
                                                fontWeight: 600,
                                                marginBottom: "6px",
                                            }}
                                        >
                                            Search tips
                                        </div>

                                        <ul
                                            style={{
                                                paddingLeft: "18px",
                                                margin: 0,
                                                listStyleType: "disc",
                                            }}
                                        >
                                            <li>
                                                <code>john</code> → search all fields
                                            </li>
                                            <li>
                                                <code>username:john</code>
                                            </li>
                                            <li>
                                                <code>action:click</code>
                                            </li>
                                            <li>
                                                <code>component:button</code>
                                            </li>
                                            <li>
                                                <code>john error</code> → multi-term
                                            </li>
                                        </ul>
                                    </div>
                                }
                                variant="info"
                                size="large"
                                placement="bottom-right"
                                rotatable
                                animated
                                debug
                            >
                                <span
                                    style={{
                                        cursor: "pointer",
                                        userSelect: "none",
                                    }}
                                >
                                    <FontAwesomeIcon icon={faInfo} />
                                </span>
                            </Tooltip>

                            <input
                                className="input"
                                type="text"
                                placeholder="Search events..."
                                value={searchQuery}
                                onChange={(e) =>
                                    setSearchQuery(e.target.value)
                                }
                                style={{
                                    flex: 1,
                                    minWidth: "200px",
                                }}
                            />

                            {isTyping && (
                                <span
                                    style={{
                                        fontSize: "11px",
                                        opacity: 0.5,
                                    }}
                                >
                                    filtering...
                                </span>
                            )}

                            <Tooltip text="Refresh events from the server">
                                <button
                                    type="button"
                                    className="button is-light"
                                    onClick={handleRefresh}
                                    disabled={isLoading}
                                >
                                    Refresh
                                </button>
                            </Tooltip>
                        </div>

                        {/* ================= FILTER ROW ================= */}

                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "1rem",
                                flexWrap: "wrap",
                            }}
                        >
                            {/* Entity filter */}

                            <div style={{ minWidth: "220px" }}>
                                <PortalContainer id="editor-dropdowns">
                                    {(portalTarget) => (
                                        <SingleSelector
                                            options={entityOptions}
                                            value={selectedEntity}
                                            onChange={setSelectedEntity}
                                            placeholder="Select entity..."
                                            searchable
                                            portalTarget={portalTarget}
                                        />
                                    )}
                                </PortalContainer>
                            </div>

                            {/* View toggle */}

                            <Tooltip
                                text={
                                    isJson
                                        ? "Switch to table view (flattened rows)"
                                        : "Switch to JSON view (raw event payloads)"
                                }
                            >
                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "0.5rem",
                                        padding: "6px 10px",
                                        border: "1px solid #e5e5e5",
                                        borderRadius: "6px",
                                        background: "#fafafa",
                                    }}
                                >
                                    <span
                                        style={{
                                            fontSize: "12px",
                                            opacity: isJson ? 0.5 : 1,
                                            fontWeight: !isJson ? 600 : 400,
                                        }}
                                    >
                                        Rows
                                    </span>

                                    <ToggleSwitch
                                        checked={isJson}
                                        onChange={(checked) =>
                                            setViewMode(
                                                checked
                                                    ? EventViewMode.JSON
                                                    : EventViewMode.TABLE
                                            )
                                        }
                                    />

                                    <span
                                        style={{
                                            fontSize: "12px",
                                            opacity: isJson ? 1 : 0.5,
                                            fontWeight: isJson ? 600 : 400,
                                        }}
                                    >
                                        JSON
                                    </span>
                                </div>
                            </Tooltip>

                            {/* Clear */}

                            <Tooltip
                                text={
                                    onClearAll
                                        ? "Delete all event logs"
                                        : "Bulk deletion is not configured for the backend"
                                }
                            >
                                <button
                                    type="button"
                                    className="button is-danger"
                                    onClick={handleClearAll}
                                    disabled={
                                        !hasEvents ||
                                        !onClearAll ||
                                        isClearing
                                    }
                                >
                                    {isClearing
                                        ? "Deleting..."
                                        : "Clear All"}
                                </button>
                            </Tooltip>

                            <EventLoggerRetentionModal />
                        </div>
                    </div>
                </div>

                {/* =========================================================
                    MAIN CONTENT AREA
                ========================================================= */}

                <div
                    style={{
                        flex: 1,
                        padding: "1.5rem",
                        minWidth: 0,
                        overflow: "hidden",
                    }}
                >
                    {/* Loading */}

                    {isLoading && (
                        <p className="has-text-grey">
                            Loading events...
                        </p>
                    )}

                    {/* Load error */}

                    {!isLoading && loadError && !hasEvents && (
                        <div className="notification is-danger is-light">
                            <p>
                                Failed to load event logs from the server.
                            </p>

                            <button
                                type="button"
                                className="button is-small mt-2"
                                onClick={handleRefresh}
                            >
                                Try Again
                            </button>
                        </div>
                    )}

                    {/* Empty collection */}

                    {!isLoading && !loadError && !hasEvents && (
                        <p className="has-text-grey">
                            No events found.
                        </p>
                    )}

                    {/* No matching search/filter results */}

                    {!isLoading && hasEvents && !hasFilteredEvents && (
                        <p className="has-text-grey">
                            No events match your current search or filter.
                        </p>
                    )}

                    {/* Event results */}

                    {!isLoading && hasFilteredEvents && (
                        <>
                            <h3 className="title is-6 mb-3">
                                Showing {searchedEvents.length} event(s)
                            </h3>

                            {/* Scroll container */}

                            <div className="rumpus-table--inspection-container">
                                <div className="rumpus-table--inspection-inner">

                                    {/* ================= JSON VIEW ================= */}

                                    {isJson &&
                                        searchedEvents.map((event, idx) => (
                                            <pre
                                                key={event.id ?? idx}
                                                className="rumpus-table--inspection__json-row"
                                            >
                                                {JSON.stringify(
                                                    event,
                                                    null,
                                                    2
                                                )}
                                            </pre>
                                        ))}

                                    {/* ================= TABLE VIEW ================= */}

                                    {viewMode === EventViewMode.TABLE && (
                                        <table
                                            className="
                                                table
                                                is-fullwidth
                                                is-narrow
                                                rumpus-table--inspection
                                                rumpus-table-feature-dense
                                            "
                                        >
                                            <thead>
                                                <tr>
                                                    {allColumns.map((col) => (
                                                        <th key={col}>
                                                            <div className="rumpus-table--inspection__header-content">

                                                                {/* Sortable column label */}

                                                                <span
                                                                    onClick={() =>
                                                                        toggleSort(col)
                                                                    }
                                                                    className="rumpus-table--inspection__sort-trigger"
                                                                    role="button"
                                                                    tabIndex={0}
                                                                    onKeyDown={(e) => {
                                                                        if (
                                                                            e.key === "Enter" ||
                                                                            e.key === " "
                                                                        ) {
                                                                            e.preventDefault();
                                                                            toggleSort(col);
                                                                        }
                                                                    }}
                                                                >
                                                                    {col}
                                                                    {getSortIndicator(col)}
                                                                </span>

                                                                {/* Timestamp format toggle */}

                                                                {col === "timestamp" && (
                                                                    <Tooltip
                                                                        text="Cycle timestamp format"
                                                                    >
                                                                        <span
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();

                                                                                setTimestampFormat(
                                                                                    (previous) =>
                                                                                        cycleTimestampFormat(previous)
                                                                                );
                                                                            }}
                                                                            className="rumpus-table--inspection__timestamp-toggle"
                                                                            role="button"
                                                                            tabIndex={0}
                                                                            onKeyDown={(e) => {
                                                                                if (
                                                                                    e.key === "Enter" ||
                                                                                    e.key === " "
                                                                                ) {
                                                                                    e.preventDefault();

                                                                                    setTimestampFormat(
                                                                                        (previous) =>
                                                                                            cycleTimestampFormat(previous)
                                                                                    );
                                                                                }
                                                                            }}
                                                                        >
                                                                            <FontAwesomeIcon
                                                                                icon={faClock}
                                                                            />
                                                                        </span>
                                                                    </Tooltip>
                                                                )}
                                                            </div>
                                                        </th>
                                                    ))}
                                                </tr>
                                            </thead>

                                            <tbody>
                                                {tableRows.map((row, idx) => {
                                                    const rowWithIndex = {
                                                        ...row,
                                                        __index: idx,
                                                    };

                                                    return (
                                                        <React.Fragment
                                                            key={row.id ?? idx}
                                                        >
                                                            {/* -------- MAIN ROW -------- */}

                                                            <tr className="rumpus-table--inspection__row">
                                                                {allColumns.map((col) => (
                                                                    <td key={col}>
                                                                        {renderCell(
                                                                            col,
                                                                            rowWithIndex
                                                                        )}
                                                                    </td>
                                                                ))}
                                                            </tr>

                                                            {/* -------- EXPANDED METADATA ROW -------- */}

                                                            {expandedRowIndex === idx &&
                                                                row.metadata &&
                                                                (
                                                                    <tr>
                                                                        <td
                                                                            colSpan={allColumns.length}
                                                                            className="rumpus-table--inspection__expanded-cell"
                                                                        >
                                                                            <pre className="rumpus-table--inspection__expanded-content">
                                                                                {JSON.stringify(
                                                                                    row.metadata,
                                                                                    null,
                                                                                    2
                                                                                )}
                                                                            </pre>
                                                                        </td>
                                                                    </tr>
                                                                )}
                                                        </React.Fragment>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* =============================================================
                BULK DELETE CONFIRMATION
            ============================================================= */}

            {onClearAll && (
                <ConfirmModal
                    modalId="clearLogsModal"
                    title="Delete All Logs?"
                    message="This will permanently delete all event logs from the server. Are you sure?"
                    confirmText="Delete All"
                    cancelText="Cancel"
                    danger
                    onConfirm={handleConfirmClearAll}
                />
            )}
        </>
    );
}