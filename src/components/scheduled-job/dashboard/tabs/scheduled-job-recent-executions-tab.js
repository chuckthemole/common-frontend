
import React, {
    useMemo,
    useState,
} from "react";

import { getJobLabel, getExecutionStatusStyle } from "../../scheduled-job-utils";
import { formatDuration, formatTimestamp } from "../../../../utils";

/**
 * ScheduledJobRecentExecutionsTab
 * -----------------------------------------------------------------------------
 *
 * Displays recent scheduled job execution history.
 *
 * This component is presentational. Data retrieval and refresh behavior
 * are managed by the parent dashboard/provider.
 *
 * @param {Object} props
 * @param {Array} [props.executions]
 * @param {Array} [props.jobs]
 * @param {boolean} [props.executionsLoading]
 * @param {Error|string|null} [props.executionsError]
 * @param {number} [props.maxExecutions]
 * @returns {JSX.Element}
 */
export default function ScheduledJobRecentExecutionsTab({
    executions = [],
    jobs = [],
    executionsLoading = false,
    executionsError = null,
    maxExecutions = 50,
}) {
    // =========================================================================
    // Local State
    // =========================================================================

    const [expandedExecutionId, setExpandedExecutionId] = useState(null);

    // =========================================================================
    // Derived Data
    // =========================================================================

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
     * Sort executions newest first and associate each with its job.
     */
    const sortedExecutions = useMemo(() => {
        return [...executions]
            .sort((a, b) => {
                const aTime = new Date(
                    a.startedAt ?? a.createdAt ?? 0
                ).getTime();

                const bTime = new Date(
                    b.startedAt ?? b.createdAt ?? 0
                ).getTime();

                return bTime - aTime;
            })
            .map((execution) => ({
                ...execution,
                job:
                    jobsById.get(String(execution.jobId)) ??
                    jobsById.get(execution.jobKey) ??
                    null,
            }));
    }, [executions, jobsById]);

    /**
     * Limit the displayed execution history.
     */
    const displayedExecutions = useMemo(() => {
        const limit = Number.isFinite(maxExecutions)
            ? Math.max(0, maxExecutions)
            : 50;

        return sortedExecutions.slice(0, limit);
    }, [sortedExecutions, maxExecutions]);

    // =========================================================================
    // Rendering Helpers
    // =========================================================================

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
     * Render expanded execution details.
     */
    const renderExecutionDetails = (execution) => {
        return (
            <tr>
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

                                <span>
                                    {formatTimestamp(execution.startedAt)}
                                </span>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Completed
                                </p>

                                <span>
                                    {formatTimestamp(execution.completedAt)}
                                </span>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Duration
                                </p>

                                <span>
                                    {formatDuration(execution.durationMs)}
                                </span>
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

    /**
     * Render an individual execution and its optional details.
     */
    const renderExecution = (execution) => {
        const isExpanded =
            expandedExecutionId === execution.id;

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
                        <button
                            type="button"
                            className="button is-small is-light"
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
                    </td>
                </tr>

                {isExpanded && renderExecutionDetails(execution)}
            </React.Fragment>
        );
    };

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
                <h3 className="title is-5 mb-0">
                    Recent Executions
                </h3>

                <span className="tag is-light">
                    Showing {displayedExecutions.length} of{" "}
                    {sortedExecutions.length}
                </span>
            </div>

            {/* =============================================================
                Error
            ============================================================= */}

            {executionsError && (
                <div className="notification is-danger is-light mt-3">
                    <strong>
                        Failed to retrieve execution history.
                    </strong>

                    <p>
                        {executionsError.message ??
                            String(executionsError)}
                    </p>
                </div>
            )}

            {/* =============================================================
                Loading
            ============================================================= */}

            {executionsLoading && executions.length === 0 && (
                <p className="has-text-grey mt-3">
                    Loading execution history...
                </p>
            )}

            {/* =============================================================
                Empty State
            ============================================================= */}

            {!executionsLoading &&
                !executionsError &&
                executions.length === 0 && (
                    <div className="notification is-light mt-3">
                        No execution history is available.
                    </div>
                )}

            {/* =============================================================
                Execution History
            ============================================================= */}

            {displayedExecutions.length > 0 && (
                <div className="table-container mt-3">
                    <table className="table is-fullwidth is-striped is-hoverable">
                        <thead>
                            <tr>
                                <th>Status</th>
                                <th>Job</th>
                                <th>Started</th>
                                <th>Duration</th>
                                <th>Details</th>
                            </tr>
                        </thead>

                        <tbody>
                            {displayedExecutions.map(renderExecution)}
                        </tbody>
                    </table>
                </div>
            )}

            {/* =============================================================
                Refresh Indicator
            ============================================================= */}

            {executionsLoading && executions.length > 0 && (
                <p className="is-size-7 has-text-grey">
                    Updating execution history...
                </p>
            )}
        </section>
    );
}
