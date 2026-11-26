
import React, {
    useState,
    useMemo,
    useCallback,
    useEffect,
    useRef
} from "react";

import IssueContext from "./issue-context";
import logger, { useScopedLogger } from '../../logger';

/**
 * Default capabilities supported by the issue provider.
 *
 * Individual adapters declare which capabilities they implement.
 * Additional capability keys may be defined by custom adapters.
 */
const DEFAULT_CAPABILITIES = {
    create: false,
    list: false,
    update: false,
    delete: false,
    assignees: false,
    labels: false
};

/**
 * Independent loading counters.
 *
 * Counters rather than simple booleans allow multiple concurrent
 * operations of the same type without prematurely clearing loading.
 */
const INITIAL_LOADING_COUNTS = {
    fetch: 0,
    create: 0,
    update: 0,
    delete: 0,
    options: 0
};

/**
 * Normalize unknown errors into Error instances.
 *
 * @param {*} error
 * @returns {Error}
 */
function normalizeError(error) {
    if (error instanceof Error) {
        return error;
    }

    if (typeof error === "string") {
        return new Error(error);
    }

    return new Error(
        error?.message || "An unexpected issue operation error occurred."
    );
}

/**
 * Normalize adapter list responses.
 *
 * Supports:
 * 1. A simple array of issues.
 * 2. A paginated response containing items and pagination metadata.
 *
 * @param {*} result
 * @returns {{ items: Array, pagination: Object|null }}
 */
function normalizeListResult(result) {
    if (Array.isArray(result)) {
        return {
            items: result,
            pagination: null
        };
    }

    if (
        result &&
        typeof result === "object" &&
        Array.isArray(result.items)
    ) {
        return {
            items: result.items,
            pagination: result.pagination ?? null
        };
    }

    throw new Error(
        "Issue adapter list() must return an array or an object containing an items array."
    );
}

/**
 * Merge issue collections.
 *
 * Issues with matching IDs are deduplicated.
 * Issues without IDs are retained.
 *
 * @param {Array} current
 * @param {Array} incoming
 * @returns {Array}
 */
function mergeIssues(current, incoming) {
    const merged = [...current];

    incoming.forEach((issue) => {
        if (issue?.id == null) {
            merged.push(issue);
            return;
        }

        const existingIndex = merged.findIndex(
            (existing) =>
                existing?.id != null &&
                String(existing.id) === String(issue.id)
        );

        if (existingIndex === -1) {
            merged.push(issue);
        } else {
            merged[existingIndex] = {
                ...merged[existingIndex],
                ...issue
            };
        }
    });

    return merged;
}

/**
 * Generic React context provider for issue management.
 *
 * Responsibilities:
 * - Manage issue collection state.
 * - Coordinate asynchronous issue operations.
 * - Expose adapter capabilities.
 * - Handle loading and error states independently.
 * - Protect against stale requests.
 * - Support paginated and cursor-based responses.
 * - Synchronize local state after mutations.
 * - Load dynamic provider-specific field options.
 *
 * All external service communication is delegated to an injected adapter.
 *
 * Adapter contract:
 *
 * {
 *     capabilities: {
 *         create: true,
 *         list: true,
 *         update: true,
 *         delete: true,
 *         assignees: true,
 *         labels: true
 *     },
 *
 *     create(submission, { signal }),
 *     list(filters, { signal }),
 *     update(id, changes, { signal }),
 *     delete(id, { signal }),
 *     loadOptions(source, params, { signal })
 * }
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {Object} props.adapter
 */
export default function IssueProvider({
    children,
    adapter
}) {
    const SCOPED_LOGGER = useScopedLogger(
        "IssueProvider",
        logger
    );

    // ---------------------------------------------------------------------
    // State
    // ---------------------------------------------------------------------

    const [issues, setIssues] = useState([]);

    const [pagination, setPagination] = useState(null);

    const [loadingCounts, setLoadingCounts] = useState(
        INITIAL_LOADING_COUNTS
    );

    const [errors, setErrors] = useState({});

    const [lastError, setLastError] = useState(null);

    /**
     * Dynamic field options.
     *
     * Example:
     * {
     *     assignees: [{ id: "123", name: "Chuck" }],
     *     labels: [{ id: "bug", name: "bug" }]
     * }
     */
    const [options, setOptions] = useState({});

    const [optionLoading, setOptionLoading] = useState({});

    const [optionErrors, setOptionErrors] = useState({});

    // ---------------------------------------------------------------------
    // Refs
    // ---------------------------------------------------------------------

    /**
     * Prevent state updates after unmount.
     */
    const mountedRef = useRef(false);

    /**
     * Incrementing request IDs allow newer requests to supersede older ones.
     */
    const fetchRequestIdRef = useRef(0);

    /**
     * Track independent option requests by source.
     */
    const optionRequestIdsRef = useRef({});

    /**
     * Track active requests so they can be cancelled when appropriate.
     */
    const activeControllersRef = useRef(new Set());

    // ---------------------------------------------------------------------
    // Lifecycle
    // ---------------------------------------------------------------------

    /**
     * Track component lifecycle and cancel outstanding requests on unmount.
     */
    useEffect(() => {
        mountedRef.current = true;

        return () => {
            mountedRef.current = false;

            activeControllersRef.current.forEach(
                (controller) => controller.abort()
            );

            activeControllersRef.current.clear();
        };
    }, []);

    /**
     * Reset provider state whenever the adapter changes.
     *
     * This prevents issues from one integration from appearing in another.
     * It also invalidates outstanding requests from the previous adapter.
     *
     * Adapters should have stable identities (useMemo in their owning
     * integration provider) to avoid unnecessary resets.
     */
    useEffect(() => {
        fetchRequestIdRef.current += 1;

        optionRequestIdsRef.current = {};

        activeControllersRef.current.forEach(
            (controller) => controller.abort()
        );

        activeControllersRef.current.clear();

        setIssues([]);
        setPagination(null);

        setLoadingCounts({
            ...INITIAL_LOADING_COUNTS
        });

        setErrors({});
        setLastError(null);

        setOptions({});
        setOptionLoading({});
        setOptionErrors({});

        if (!adapter) {
            SCOPED_LOGGER.warn(
                "No issue adapter was provided."
            );
            return;
        }

        SCOPED_LOGGER.debug(
            "Issue adapter initialized.",
            {
                adapter: adapter.constructor?.name,
                capabilities: adapter.capabilities
            }
        );
    }, [adapter, SCOPED_LOGGER]);

    // ---------------------------------------------------------------------
    // Capabilities
    // ---------------------------------------------------------------------

    /**
     * Normalize adapter capabilities.
     *
     * All capabilities default to false.
     * Adapters may declare additional capabilities beyond the defaults.
     *
     * A capability is enabled only when explicitly set to true.
     */
    const capabilities = useMemo(() => {
        const declaredCapabilities =
            adapter?.capabilities ?? {};

        return Object.fromEntries(
            Object.entries({
                ...DEFAULT_CAPABILITIES,
                ...declaredCapabilities
            }).map(([name, enabled]) => [
                name,
                enabled === true
            ])
        );
    }, [adapter]);

    /**
     * Determine whether an adapter supports an operation.
     */
    const supports = useCallback((capability) => {
        return capabilities[capability] === true;
    }, [capabilities]);

    /**
     * Verify that both the capability and corresponding method exist.
     */
    const assertCapability = useCallback(
        (capability, method) => {
            if (!adapter) {
                throw new Error(
                    "No issue adapter is configured."
                );
            }

            if (!supports(capability)) {
                throw new Error(
                    `Issue adapter does not support "${capability}".`
                );
            }

            if (typeof adapter[method] !== "function") {
                throw new Error(
                    `Issue adapter declares "${capability}" support but does not implement ${method}().`
                );
            }
        },
        [adapter, supports]
    );

    // ---------------------------------------------------------------------
    // Request management
    // ---------------------------------------------------------------------

    /**
     * Create and register an AbortController.
     */
    const createRequestController = useCallback(() => {
        const controller = new AbortController();

        activeControllersRef.current.add(controller);

        return controller;
    }, []);

    /**
     * Remove a completed request from active tracking.
     */
    const releaseRequestController = useCallback(
        (controller) => {
            activeControllersRef.current.delete(controller);
        },
        []
    );

    // ---------------------------------------------------------------------
    // Loading management
    // ---------------------------------------------------------------------

    /**
     * Increment/decrement independent loading counters.
     *
     * Using counters prevents one completed concurrent operation
     * from clearing the loading state of another operation.
     */
    const updateLoadingCount = useCallback(
        (operation, increment) => {
            if (!mountedRef.current) return;

            setLoadingCounts((previous) => ({
                ...previous,
                [operation]: Math.max(
                    0,
                    (previous[operation] ?? 0) + increment
                )
            }));
        },
        []
    );

    // ---------------------------------------------------------------------
    // Error management
    // ---------------------------------------------------------------------

    /**
     * Clear the error associated with an operation.
     */
    const clearOperationError = useCallback(
        (operation) => {
            if (!mountedRef.current) return;

            setErrors((previous) => {
                const next = { ...previous };

                delete next[operation];

                return next;
            });

            setLastError(null);
        },
        []
    );

    /**
     * Record an operation error.
     */
    const recordOperationError = useCallback(
        (operation, error) => {
            const normalized = normalizeError(error);

            if (mountedRef.current) {
                setErrors((previous) => ({
                    ...previous,
                    [operation]: normalized
                }));

                setLastError(normalized);
            }

            SCOPED_LOGGER.error(
                `Issue operation "${operation}" failed.`,
                normalized
            );

            return normalized;
        },
        [SCOPED_LOGGER]
    );

    // ---------------------------------------------------------------------
    // Fetch issues
    // ---------------------------------------------------------------------

    /**
     * Fetch issues from the configured adapter.
     *
     * Supports:
     * - Page-based pagination.
     * - Cursor-based pagination.
     * - Replacing the current collection.
     * - Appending results for infinite scrolling.
     *
     * The adapter is responsible for interpreting pagination filters
     * and returning pagination metadata.
     *
     * @param {Object} filters
     * @param {Object} requestOptions
     * @param {boolean} requestOptions.append
     * @returns {Promise<Array>}
     */
    const fetchIssues = useCallback(
        async (
            filters = {},
            { append = false } = {}
        ) => {
            assertCapability("list", "list");

            const requestId =
                ++fetchRequestIdRef.current;

            const controller = createRequestController();

            updateLoadingCount("fetch", 1);
            clearOperationError("fetch");

            SCOPED_LOGGER.debug(
                "Fetching issues.",
                { filters, append, requestId }
            );

            try {
                const result = await adapter.list(
                    filters,
                    { signal: controller.signal }
                );

                const normalized =
                    normalizeListResult(result);

                /**
                 * Ignore stale responses.
                 */
                if (
                    !mountedRef.current ||
                    requestId !== fetchRequestIdRef.current
                ) {
                    SCOPED_LOGGER.debug(
                        "Ignoring stale issue fetch response.",
                        { requestId }
                    );

                    return normalized.items;
                }

                setIssues((previous) =>
                    append
                        ? mergeIssues(previous, normalized.items)
                        : normalized.items
                );

                setPagination(normalized.pagination);

                SCOPED_LOGGER.debug(
                    "Issues fetched successfully.",
                    {
                        count: normalized.items.length,
                        pagination: normalized.pagination
                    }
                );

                return normalized.items;

            } catch (err) {
                const normalized = normalizeError(err);

                if (
                    mountedRef.current &&
                    requestId === fetchRequestIdRef.current &&
                    normalized.name !== "AbortError"
                ) {
                    recordOperationError("fetch", normalized);
                }

                throw normalized;

            } finally {
                releaseRequestController(controller);
                updateLoadingCount("fetch", -1);
            }
        },
        [
            adapter,
            assertCapability,
            createRequestController,
            releaseRequestController,
            updateLoadingCount,
            clearOperationError,
            recordOperationError,
            SCOPED_LOGGER
        ]
    );

    // ---------------------------------------------------------------------
    // Create issue
    // ---------------------------------------------------------------------

    /**
     * Create an issue and synchronize the local collection.
     *
     * Any outstanding fetch is invalidated so an older list response
     * cannot overwrite the newly created issue.
     *
     * @param {Object} submission
     * @returns {Promise<Object>}
     */
    const createIssue = useCallback(
        async (submission) => {
            assertCapability("create", "create");

            if (!submission || typeof submission !== "object") {
                throw new TypeError(
                    "Issue submission must be an object."
                );
            }

            const controller = createRequestController();

            updateLoadingCount("create", 1);
            clearOperationError("create");

            try {
                const createdIssue = await adapter.create(
                    submission,
                    { signal: controller.signal }
                );

                if (
                    createdIssue == null ||
                    typeof createdIssue !== "object"
                ) {
                    throw new Error(
                        "Issue adapter create() returned an invalid issue."
                    );
                }

                if (mountedRef.current) {
                    fetchRequestIdRef.current += 1;

                    setIssues((previous) =>
                        mergeIssues([createdIssue], previous)
                    );
                }

                SCOPED_LOGGER.info(
                    "Issue created successfully.",
                    createdIssue
                );

                return createdIssue;

            } catch (err) {
                throw recordOperationError("create", err);

            } finally {
                releaseRequestController(controller);
                updateLoadingCount("create", -1);
            }
        },
        [
            adapter,
            assertCapability,
            createRequestController,
            releaseRequestController,
            updateLoadingCount,
            clearOperationError,
            recordOperationError,
            SCOPED_LOGGER
        ]
    );

    // ---------------------------------------------------------------------
    // Update issue
    // ---------------------------------------------------------------------

    /**
     * Update an issue and synchronize the local collection.
     *
     * The adapter may return the complete updated issue or no result.
     * When no result is returned, the supplied changes are merged locally.
     *
     * @param {string|number} id
     * @param {Object} changes
     * @returns {Promise<Object>}
     */
    const updateIssue = useCallback(
        async (id, changes) => {
            assertCapability("update", "update");

            if (id == null || id === "") {
                throw new TypeError(
                    "An issue ID is required."
                );
            }

            if (!changes || typeof changes !== "object") {
                throw new TypeError(
                    "Issue changes must be an object."
                );
            }

            const controller = createRequestController();

            updateLoadingCount("update", 1);
            clearOperationError("update");

            try {
                const result = await adapter.update(
                    id,
                    changes,
                    { signal: controller.signal }
                );

                const updatedIssue = {
                    id,
                    ...changes,
                    ...(result ?? {})
                };

                if (mountedRef.current) {
                    fetchRequestIdRef.current += 1;

                    setIssues((previous) =>
                        previous.map((issue) =>
                            String(issue?.id) === String(id)
                                ? {
                                    ...issue,
                                    ...updatedIssue
                                }
                                : issue
                        )
                    );
                }

                SCOPED_LOGGER.info(
                    "Issue updated successfully.",
                    updatedIssue
                );

                return updatedIssue;

            } catch (err) {
                throw recordOperationError("update", err);

            } finally {
                releaseRequestController(controller);
                updateLoadingCount("update", -1);
            }
        },
        [
            adapter,
            assertCapability,
            createRequestController,
            releaseRequestController,
            updateLoadingCount,
            clearOperationError,
            recordOperationError,
            SCOPED_LOGGER
        ]
    );

    // ---------------------------------------------------------------------
    // Delete issue
    // ---------------------------------------------------------------------

    /**
     * Delete an issue and remove it from the local collection.
     *
     * Local state is only changed after successful adapter deletion.
     *
     * @param {string|number} id
     * @returns {Promise<void>}
     */
    const deleteIssue = useCallback(
        async (id) => {
            assertCapability("delete", "delete");

            if (id == null || id === "") {
                throw new TypeError(
                    "An issue ID is required."
                );
            }

            const controller = createRequestController();

            updateLoadingCount("delete", 1);
            clearOperationError("delete");

            try {
                await adapter.delete(
                    id,
                    { signal: controller.signal }
                );

                if (mountedRef.current) {
                    fetchRequestIdRef.current += 1;

                    setIssues((previous) =>
                        previous.filter(
                            (issue) =>
                                String(issue?.id) !== String(id)
                        )
                    );
                }

                SCOPED_LOGGER.info(
                    "Issue deleted successfully.",
                    { id }
                );

            } catch (err) {
                throw recordOperationError("delete", err);

            } finally {
                releaseRequestController(controller);
                updateLoadingCount("delete", -1);
            }
        },
        [
            adapter,
            assertCapability,
            createRequestController,
            releaseRequestController,
            updateLoadingCount,
            clearOperationError,
            recordOperationError,
            SCOPED_LOGGER
        ]
    );

    // ---------------------------------------------------------------------
    // Load dynamic options
    // ---------------------------------------------------------------------

    /**
     * Load dynamic field options from the adapter.
     *
     * Supported sources include:
     * - assignees
     * - labels
     *
     * Additional sources can be introduced through adapter capabilities.
     *
     * Example:
     * loadOptions("assignees")
     *
     * @param {string} source
     * @param {Object} params
     * @returns {Promise<Array>}
     */
    const loadOptions = useCallback(
        async (source, params = {}) => {
            if (!source || typeof source !== "string") {
                throw new TypeError(
                    "An option source must be provided."
                );
            }

            assertCapability(source, "loadOptions");

            const requestId =
                (optionRequestIdsRef.current[source] ?? 0) + 1;

            optionRequestIdsRef.current[source] = requestId;

            const controller = createRequestController();

            updateLoadingCount("options", 1);
            clearOperationError("options");

            if (mountedRef.current) {
                setOptionLoading((previous) => ({
                    ...previous,
                    [source]: true
                }));

                setOptionErrors((previous) => ({
                    ...previous,
                    [source]: null
                }));
            }

            try {
                const result = await adapter.loadOptions(
                    source,
                    params,
                    { signal: controller.signal }
                );

                const loadedOptions = Array.isArray(result)
                    ? result
                    : result?.items;

                if (!Array.isArray(loadedOptions)) {
                    throw new Error(
                        `Issue adapter loadOptions("${source}") must return an array or an object containing items.`
                    );
                }

                if (
                    mountedRef.current &&
                    requestId === optionRequestIdsRef.current[source]
                ) {
                    setOptions((previous) => ({
                        ...previous,
                        [source]: loadedOptions
                    }));
                }

                return loadedOptions;

            } catch (err) {
                const normalized = normalizeError(err);

                if (
                    mountedRef.current &&
                    requestId === optionRequestIdsRef.current[source] &&
                    normalized.name !== "AbortError"
                ) {
                    setOptionErrors((previous) => ({
                        ...previous,
                        [source]: normalized
                    }));

                    recordOperationError("options", normalized);
                }

                throw normalized;

            } finally {
                releaseRequestController(controller);
                updateLoadingCount("options", -1);

                if (
                    mountedRef.current &&
                    requestId === optionRequestIdsRef.current[source]
                ) {
                    setOptionLoading((previous) => ({
                        ...previous,
                        [source]: false
                    }));
                }
            }
        },
        [
            adapter,
            assertCapability,
            createRequestController,
            releaseRequestController,
            updateLoadingCount,
            clearOperationError,
            recordOperationError
        ]
    );

    // ---------------------------------------------------------------------
    // Derived loading state
    // ---------------------------------------------------------------------

    /**
     * Expose individual loading states while retaining a convenient
     * aggregate loading boolean for consumers that need it.
     */
    const loadingStates = useMemo(() => ({
        fetch: loadingCounts.fetch > 0,
        create: loadingCounts.create > 0,
        update: loadingCounts.update > 0,
        delete: loadingCounts.delete > 0,
        options: loadingCounts.options > 0
    }), [loadingCounts]);

    const isLoading = useMemo(
        () => Object.values(loadingStates).some(Boolean),
        [loadingStates]
    );

    // ---------------------------------------------------------------------
    // Context value
    // ---------------------------------------------------------------------

    /**
     * Memoize the context value to prevent unnecessary consumer renders.
     */
    const value = useMemo(() => ({
        // Data
        issues,
        pagination,
        options,

        // Capabilities
        capabilities,
        supports,

        // Loading
        loading: isLoading,
        isLoading,
        loadingStates,
        optionLoading,

        // Errors
        error: lastError,
        errors,
        optionErrors,

        // Actions
        fetchIssues,
        createIssue,
        updateIssue,
        deleteIssue,
        loadOptions

    }), [
        issues,
        pagination,
        options,
        capabilities,
        supports,
        isLoading,
        loadingStates,
        optionLoading,
        lastError,
        errors,
        optionErrors,
        fetchIssues,
        createIssue,
        updateIssue,
        deleteIssue,
        loadOptions
    ]);

    // ---------------------------------------------------------------------
    // Render
    // ---------------------------------------------------------------------

    return (
        <IssueContext.Provider value={value}>
            {children}
        </IssueContext.Provider>
    );
}
