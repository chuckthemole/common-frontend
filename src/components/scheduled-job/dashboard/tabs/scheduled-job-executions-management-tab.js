
import React, {
    useMemo,
    useState,
} from "react";

import {
    ExecutionStatus,
} from "../../scheduled-job-constants";

import {
    getJobLabel,
    getExecutionStatusStyle,
} from "../../scheduled-job-utils";

import {
    formatDuration,
    formatTimestamp,
} from "../../../../utils";

import logger, { useScopedLogger } from "../../../../logger";

// =============================================================================
// Constants
// =============================================================================

const DEFAULT_RESOLUTION_REASON =
    "Execution was found in a stale or unresponsive state.";

const EXECUTION_FILTERS = [
    {
        value: "ALL",
        label: "All",
    },
    {
        value: ExecutionStatus.RUNNING,
        label: "Running",
    },
    {
        value: ExecutionStatus.CANCEL_REQUESTED,
        label: "Cancel Requested",
    },
    {
        value: ExecutionStatus.FAILED,
        label: "Failed",
    },
    {
        value: ExecutionStatus.CANCELLED,
        label: "Cancelled",
    },
    {
        value: ExecutionStatus.SUCCESS,
        label: "Success",
    },
    {
        value: ExecutionStatus.SKIPPED,
        label: "Skipped",
    },
];

// =============================================================================
// ScheduledJobExecutionsManagementTab
// =============================================================================

/**
 * ScheduledJobExecutionsManagementTab
 * -----------------------------------------------------------------------------
 *
 * Displays server-paginated scheduled-job execution history.
 *
 * Responsibilities:
 * - Display the current page of execution history.
 * - Display aggregate execution statistics.
 * - Request page and status-filter changes from the parent dashboard.
 * - Display expanded execution details.
 * - Request cancellation of running executions.
 * - Request administrative resolution of unresolved executions.
 *
 * Data retrieval, API mutations, and user-facing toast notifications
 * are managed by the parent dashboard and ScheduledJobProvider.
 *
 * This component is presentational and does not perform API requests.
 *
 * @param {Object} props
 * @param {Array} props.executions Current page of execution records
 * @param {Array} props.jobs Scheduled job definitions
 * @param {Object|null} props.executionStatistics Aggregate execution statistics
 * @param {number} props.executionsPage Current zero-based page
 * @param {number} props.executionsPageSize Number of records per page
 * @param {number} props.executionsTotalPages Total number of pages
 * @param {number} props.executionsTotalElements Total matching records
 * @param {string|null} props.executionStatusFilter Current status filter
 * @param {boolean} props.executionsLoading
 * @param {Error|string|null} props.executionsError
 * @param {Function} props.onPageChange
 * @param {Function} props.onStatusFilterChange
 * @param {Function} props.onStopExecution Receives an execution ID
 * @param {Function} props.onResolveExecution Receives ID and reason
 * @param {string|null} props.stoppingExecutionId
 * @param {string|null} props.resolvingExecutionId
 * @returns {JSX.Element}
 */
export default function ScheduledJobExecutionsManagementTab({
    executions = [],
    jobs = [],

    executionStatistics = null,

    executionsPage = 0,
    executionsPageSize = 15,
    executionsTotalPages = 0,
    executionsTotalElements = 0,

    executionStatusFilter = null,

    executionsLoading = false,
    executionsError = null,

    onPageChange,
    onStatusFilterChange,

    onStopExecution,
    onResolveExecution,

    stoppingExecutionId = null,
    resolvingExecutionId = null,
}) {
    const SCOPED_LOGGER = useScopedLogger(
        "ScheduledJobExecutionsManagementTab",
        logger
    );

    // =========================================================================
    // Local State
    // =========================================================================

    const [expandedExecutionId, setExpandedExecutionId] = useState(null);

    const [resolvingTargetId, setResolvingTargetId] = useState(null);

    const [resolutionReason, setResolutionReason] = useState("");

    // =========================================================================
    // Derived State
    // =========================================================================

    /**
     * The provider owns the filter state.
     *
     * null represents all execution statuses.
     */
    const statusFilter = executionStatusFilter ?? "ALL";

    /**
     * Index jobs by ID and job key for efficient execution lookups.
     */
    const jobsById = useMemo(() => {
        const index = new Map();

        jobs.forEach((job) => {
            if (job.id) {
                index.set(String(job.id), job);
            }

            if (job.jobKey) {
                index.set(job.jobKey, job);
            }
        });

        return index;
    }, [jobs]);

    /**
     * Associate current-page executions with their job definitions.
     *
     * Pagination and sorting are handled by the backend.
     */
    const displayedExecutions = useMemo(() => {
        return executions.map((execution) => ({
            ...execution,
            job:
                jobsById.get(String(execution.jobId)) ??
                jobsById.get(execution.jobKey) ??
                null,
        }));
    }, [executions, jobsById]);

    /**
     * Retrieve aggregate execution counts.
     *
     * These values represent all retained execution records,
     * not merely the current page.
     */
    const statusCounts = useMemo(() => {
        const counts = executionStatistics?.statusCounts ?? {};

        return {
            ALL: executionStatistics?.total ?? 0,

            [ExecutionStatus.RUNNING]:
                counts[ExecutionStatus.RUNNING] ?? 0,

            [ExecutionStatus.CANCEL_REQUESTED]:
                counts[ExecutionStatus.CANCEL_REQUESTED] ?? 0,

            [ExecutionStatus.SUCCESS]:
                counts[ExecutionStatus.SUCCESS] ?? 0,

            [ExecutionStatus.FAILED]:
                counts[ExecutionStatus.FAILED] ?? 0,

            [ExecutionStatus.CANCELLED]:
                counts[ExecutionStatus.CANCELLED] ?? 0,

            [ExecutionStatus.SKIPPED]:
                counts[ExecutionStatus.SKIPPED] ?? 0,
        };
    }, [executionStatistics]);

    /**
     * Calculate the record range currently being displayed.
     *
     * Spring Data pages are zero-indexed.
     */
    const recordRange = useMemo(() => {
        if (
            executionsTotalElements === 0 ||
            executions.length === 0
        ) {
            return {
                start: 0,
                end: 0,
            };
        }

        const start =
            executionsPage * executionsPageSize + 1;

        return {
            start,
            end: Math.min(
                executionsPage * executionsPageSize +
                executions.length,
                executionsTotalElements
            ),
        };
    }, [
        executionsPage,
        executionsPageSize,
        executionsTotalElements,
        executions.length,
    ]);

    // =========================================================================
    // Helpers
    // =========================================================================

    /**
     * Determine whether an execution is unresolved.
     */
    const canResolveExecution = (execution) => {
        return (
            execution.status === ExecutionStatus.RUNNING ||
            execution.status === ExecutionStatus.CANCEL_REQUESTED
        );
    };

    /**
     * Determine whether an execution is currently undergoing an action.
     */
    const isExecutionBusy = (executionId) => {
        return (
            stoppingExecutionId === executionId ||
            resolvingExecutionId === executionId
        );
    };

    /**
     * Render an execution status tag.
     */
    const renderExecutionStatus = (status) => {
        const style = getExecutionStatusStyle(status);

        return (
            <span className={`tag ${style.className}`}>
                {style.label}
            </span>
        );
    };

    /**
     * Clear transient UI state when changing the displayed result set.
     */
    const clearSelection = () => {
        setExpandedExecutionId(null);
        setResolvingTargetId(null);
        setResolutionReason("");
    };

    // =========================================================================
    // Filter Handling
    // =========================================================================

    /**
     * Handle a status-filter change.
     *
     * The provider owns filter state and resets pagination to page zero.
     */
    const handleStatusFilterChange = (nextStatus) => {
        const normalizedStatus =
            nextStatus === "ALL" ? null : nextStatus;

        if (normalizedStatus === executionStatusFilter) {
            return;
        }

        clearSelection();

        SCOPED_LOGGER.info(
            "Execution status filter changed",
            { normalizedStatus }
        );

        onStatusFilterChange?.(normalizedStatus);
    };

    // =========================================================================
    // Pagination Handling
    // =========================================================================

    /**
     * Handle a page change.
     */
    const handlePageChange = (nextPage) => {
        if (
            !Number.isInteger(nextPage) ||
            nextPage < 0 ||
            nextPage >= executionsTotalPages ||
            nextPage === executionsPage ||
            executionsLoading
        ) {
            return;
        }

        clearSelection();

        SCOPED_LOGGER.debug(
            "Execution history page changed",
            { nextPage }
        );

        onPageChange?.(nextPage);
    };

    // =========================================================================
    // Execution Actions
    // =========================================================================

    /**
     * Request cancellation of a running execution.
     *
     * The dashboard/provider owns the API operation and toast notification.
     *
     * The callback receives the execution ID, not the execution object.
     */
    const handleStopExecution = async (execution) => {
        if (
            !onStopExecution ||
            !execution?.id ||
            execution.status !== ExecutionStatus.RUNNING ||
            isExecutionBusy(execution.id)
        ) {
            return;
        }

        try {
            SCOPED_LOGGER.info(
                "Requesting execution cancellation",
                { executionId: execution.id }
            );

            await onStopExecution(execution.id);

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to request execution cancellation",
                {
                    executionId: execution.id,
                    error,
                }
            );

            // The dashboard owns user-facing error notifications.
        }
    };

    /**
     * Open the administrative resolution form.
     */
    const handleOpenResolution = (execution) => {
        if (
            !onResolveExecution ||
            !execution?.id ||
            !canResolveExecution(execution) ||
            isExecutionBusy(execution.id)
        ) {
            return;
        }

        setExpandedExecutionId(null);
        setResolvingTargetId(execution.id);
        setResolutionReason(DEFAULT_RESOLUTION_REASON);

        SCOPED_LOGGER.info(
            "Opened execution resolution form",
            { executionId: execution.id }
        );
    };

    /**
     * Cancel the administrative resolution form.
     */
    const handleCancelResolution = () => {
        setResolvingTargetId(null);
        setResolutionReason("");
    };

    /**
     * Submit an administrative resolution request.
     *
     * The dashboard/provider owns the API operation and toast notification.
     */
    const handleResolveExecution = async (execution) => {
        const reason = resolutionReason.trim();

        if (
            !onResolveExecution ||
            !execution?.id ||
            !canResolveExecution(execution) ||
            !reason ||
            isExecutionBusy(execution.id)
        ) {
            return;
        }

        try {
            SCOPED_LOGGER.info(
                "Requesting administrative execution resolution",
                {
                    executionId: execution.id,
                    reason,
                }
            );

            await onResolveExecution(
                execution.id,
                reason
            );

            setResolvingTargetId(null);
            setResolutionReason("");

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to resolve scheduled job execution",
                {
                    executionId: execution.id,
                    reason,
                    error,
                }
            );

            // Keep the form open so the user can review or retry.
            // The dashboard owns user-facing error notifications.
        }
    };

    // =========================================================================
    // Execution Details
    // =========================================================================

    /**
     * Render expanded execution details.
     */
    const renderExecutionDetails = (execution) => {
        return (
            <tr key={`${execution.id}-details`}>
                <td colSpan={5}>
                    <div className="content is-small">
                        <div className="columns is-multiline is-mobile">

                            <div className="column is-6">
                                <p className="heading">
                                    Execution ID
                                </p>

                                <code>
                                    {execution.id ?? "—"}
                                </code>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Job ID
                                </p>

                                <code>
                                    {execution.jobId ?? "—"}
                                </code>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Started
                                </p>

                                {formatTimestamp(execution.startedAt)}
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Completed
                                </p>

                                {formatTimestamp(execution.completedAt)}
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Duration
                                </p>

                                {formatDuration(execution.durationMs)}
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Status
                                </p>

                                {renderExecutionStatus(execution.status)}
                            </div>
                        </div>

                        {execution.errorMessage && (
                            <div className="notification is-danger is-light">
                                <strong>Error</strong>

                                <pre
                                    style={{
                                        whiteSpace: "pre-wrap",
                                        marginTop: "0.5rem",
                                    }}
                                >
                                    {execution.errorMessage}
                                </pre>
                            </div>
                        )}

                        {execution.result !== null &&
                            execution.result !== undefined && (
                                <>
                                    <strong>Result</strong>

                                    <pre
                                        style={{
                                            maxHeight: "300px",
                                            overflow: "auto",
                                        }}
                                    >
                                        {typeof execution.result === "string"
                                            ? execution.result
                                            : JSON.stringify(
                                                execution.result,
                                                null,
                                                2
                                            )}
                                    </pre>
                                </>
                            )}
                    </div>
                </td>
            </tr>
        );
    };

    // =========================================================================
    // Resolution Form
    // =========================================================================

    /**
     * Render the administrative resolution form.
     */
    const renderResolutionForm = (execution) => {
        if (resolvingTargetId !== execution.id) {
            return null;
        }

        const isResolving =
            resolvingExecutionId === execution.id;

        return (
            <tr key={`${execution.id}-resolution`}>
                <td colSpan={5}>
                    <div className="box">
                        <h4 className="title is-6">
                            Resolve Execution
                        </h4>

                        <p className="is-size-7 has-text-grey mb-3">
                            This will administratively mark the execution
                            as cancelled and populate its completion
                            timestamp and error message.
                        </p>

                        <div className="field">
                            <label
                                className="label"
                                htmlFor={`resolution-reason-${execution.id}`}
                            >
                                Resolution Reason
                            </label>

                            <div className="control">
                                <textarea
                                    id={`resolution-reason-${execution.id}`}
                                    className="textarea"
                                    rows={3}
                                    value={resolutionReason}
                                    disabled={isResolving}
                                    onChange={(event) => {
                                        setResolutionReason(
                                            event.target.value
                                        );
                                    }}
                                    placeholder="Explain why this execution is being resolved..."
                                />
                            </div>
                        </div>

                        <div className="buttons">
                            <button
                                type="button"
                                className="button is-danger is-small"
                                disabled={
                                    isResolving ||
                                    !resolutionReason.trim()
                                }
                                onClick={() => {
                                    handleResolveExecution(execution);
                                }}
                            >
                                {isResolving
                                    ? "Resolving..."
                                    : "Confirm Resolution"}
                            </button>

                            <button
                                type="button"
                                className="button is-light is-small"
                                disabled={isResolving}
                                onClick={handleCancelResolution}
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </td>
            </tr>
        );
    };

    // =========================================================================
    // Execution Row
    // =========================================================================

    /**
     * Render an individual execution and its optional expanded content.
     */
    const renderExecution = (execution) => {
        const isExpanded =
            expandedExecutionId === execution.id;

        const isStopping =
            stoppingExecutionId === execution.id;

        const isResolving =
            resolvingExecutionId === execution.id;

        const isBusy =
            isStopping || isResolving;

        const canStop =
            execution.status === ExecutionStatus.RUNNING &&
            typeof onStopExecution === "function";

        const canResolve =
            canResolveExecution(execution) &&
            typeof onResolveExecution === "function";

        return (
            <React.Fragment key={execution.id}>
                <tr>
                    <td>
                        {renderExecutionStatus(execution.status)}
                    </td>

                    <td>
                        <strong>
                            {execution.job
                                ? getJobLabel(execution.job)
                                : execution.jobKey ?? "Unknown job"}
                        </strong>

                        {execution.jobKey && (
                            <p className="is-size-7 has-text-grey">
                                <code>{execution.jobKey}</code>
                            </p>
                        )}
                    </td>

                    <td>
                        {formatTimestamp(
                            execution.startedAt ??
                            execution.createdAt
                        )}
                    </td>

                    <td>
                        {formatDuration(execution.durationMs)}
                    </td>

                    <td>
                        <div className="buttons are-small">
                            <button
                                type="button"
                                className="button is-light"
                                disabled={isBusy}
                                aria-expanded={isExpanded}
                                aria-label={
                                    `${isExpanded ? "Hide" : "View"} details for execution ${execution.id}`
                                }
                                onClick={() => {
                                    setExpandedExecutionId(
                                        isExpanded
                                            ? null
                                            : execution.id
                                    );
                                }}
                            >
                                {isExpanded ? "Hide" : "Details"}
                            </button>

                            {canStop && (
                                <button
                                    type="button"
                                    className="button is-warning is-light"
                                    disabled={
                                        isStopping ||
                                        isResolving ||
                                        executionsLoading
                                    }
                                    onClick={() => {
                                        handleStopExecution(execution);
                                    }}
                                >
                                    {isStopping
                                        ? "Stopping..."
                                        : "Cancel"}
                                </button>
                            )}

                            {canResolve && (
                                <button
                                    type="button"
                                    className="button is-danger is-light"
                                    disabled={
                                        isResolving ||
                                        isStopping ||
                                        executionsLoading
                                    }
                                    onClick={() => {
                                        handleOpenResolution(execution);
                                    }}
                                >
                                    Resolve
                                </button>
                            )}
                        </div>
                    </td>
                </tr>

                {isExpanded && renderExecutionDetails(execution)}

                {renderResolutionForm(execution)}
            </React.Fragment>
        );
    };

    // =========================================================================
    // Pagination
    // =========================================================================

    /**
     * Render server-side pagination controls.
     */
    const renderPagination = () => {
        if (executionsTotalPages <= 1) {
            return null;
        }

        return (
            <nav
                className="pagination is-small mt-4"
                role="navigation"
                aria-label="Execution history pagination"
            >
                <button
                    type="button"
                    className="pagination-previous"
                    disabled={
                        executionsLoading ||
                        executionsPage === 0
                    }
                    onClick={() => {
                        handlePageChange(executionsPage - 1);
                    }}
                >
                    Previous
                </button>

                <button
                    type="button"
                    className="pagination-next"
                    disabled={
                        executionsLoading ||
                        executionsPage >= executionsTotalPages - 1
                    }
                    onClick={() => {
                        handlePageChange(executionsPage + 1);
                    }}
                >
                    Next
                </button>

                <ul className="pagination-list">
                    <li>
                        <span
                            className="pagination-link is-current"
                            aria-current="page"
                        >
                            Page {executionsPage + 1} of {executionsTotalPages}
                        </span>
                    </li>
                </ul>
            </nav>
        );
    };

    // =========================================================================
    // Error Handling
    // =========================================================================

    const errorMessage = executionsError instanceof Error
        ? executionsError.message
        : executionsError;

    // =========================================================================
    // Render
    // =========================================================================

    return (
        <section>

            {/* =============================================================
                Header
            ============================================================= */}

            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "1rem",
                    flexWrap: "wrap",
                }}
            >
                <div>
                    <h3 className="title is-5 mb-1">
                        Execution Management
                    </h3>

                    <p className="is-size-7 has-text-grey">
                        Monitor execution history and manage unresolved jobs.
                    </p>
                </div>

                <span className="tag is-light">
                    {executionStatistics?.total ?? "—"} total executions
                </span>
            </div>

            {/* =============================================================
                Execution Status Filters
            ============================================================= */}

            <div className="field mt-4">
                <label className="label is-small">
                    Filter Executions
                </label>

                <div className="buttons are-small">
                    {EXECUTION_FILTERS.map((filter) => (
                        <button
                            key={filter.value}
                            type="button"
                            className={`button ${statusFilter === filter.value
                                    ? "is-link"
                                    : "is-light"
                                }`}
                            disabled={executionsLoading}
                            aria-pressed={statusFilter === filter.value}
                            onClick={() => {
                                handleStatusFilterChange(filter.value);
                            }}
                        >
                            {filter.label}

                            <span className="ml-2">
                                {statusCounts[filter.value] ?? 0}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            {/* =============================================================
                Loading
            ============================================================= */}

            {executionsLoading && (
                <p
                    className="has-text-grey mt-3"
                    role="status"
                    aria-live="polite"
                >
                    Loading execution history...
                </p>
            )}

            {/* =============================================================
                Data Loading Error
            ============================================================= */}

            {executionsError && (
                <div
                    className="notification is-danger is-light mt-3"
                    role="alert"
                >
                    <strong>
                        Failed to retrieve execution history.
                    </strong>

                    <p>{errorMessage}</p>
                </div>
            )}

            {/* =============================================================
                Empty State
            ============================================================= */}

            {!executionsLoading &&
                !executionsError &&
                executions.length === 0 && (
                    <div className="notification is-light mt-3">
                        {statusFilter === "ALL"
                            ? "No execution history is available."
                            : "No executions match the selected status."}
                    </div>
                )}

            {/* =============================================================
                Execution History
            ============================================================= */}

            {displayedExecutions.length > 0 && (
                <>
                    <div
                        className="is-flex is-justify-content-space-between
                            is-align-items-center mt-3 mb-2"
                    >
                        <p className="is-size-7 has-text-grey">
                            Showing {recordRange.start}–{recordRange.end}
                            {" "}of {executionsTotalElements} matching executions
                        </p>

                        <p className="is-size-7 has-text-grey">
                            {executionsPageSize} per page
                        </p>
                    </div>

                    <div className="table-container">
                        <table className="table is-fullwidth is-striped is-hoverable">
                            <thead>
                                <tr>
                                    <th scope="col">Status</th>
                                    <th scope="col">Job</th>
                                    <th scope="col">Started</th>
                                    <th scope="col">Duration</th>
                                    <th scope="col">Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {displayedExecutions.map(renderExecution)}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {/* =============================================================
                Pagination
            ============================================================= */}

            {renderPagination()}

        </section>
    );
}
