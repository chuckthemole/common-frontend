
import React, { useMemo } from "react";

import { ExecutionStatus } from "../../scheduled-job-constants";
import { getJobLabel, getExecutionStatusStyle } from "../../scheduled-job-utils";
import { formatTimestamp } from "../../../../utils";

/**
 * ScheduledJobRunningExecutionsTab
 * -----------------------------------------------------------------------------
 *
 * Displays scheduled job executions that are currently running.
 *
 * This component is presentational. Execution data and refresh behavior
 * are managed by the parent dashboard/provider.
 *
 * @param {Object} props
 * @param {Array} [props.runningExecutions]
 * @param {Array} [props.jobs]
 * @param {boolean} [props.executionsLoading]
 * @param {Error|string|null} [props.executionsError]
 * @returns {JSX.Element}
 */
export default function ScheduledJobRunningExecutionsTab({
    runningExecutions = [],
    jobs = [],
    executionsLoading = false,
    executionsError = null,
}) {
    // =========================================================================
    // Derived Data
    // =========================================================================

    /**
     * Index jobs by ID and job key so execution-to-job lookups
     * do not require repeatedly scanning the jobs array.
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
     * Associate each execution with its scheduled job.
     */
    const executions = useMemo(() => {
        return [...runningExecutions]
            .sort((a, b) => {
                const aTime = new Date(
                    a.startedAt ?? a.createdAt ?? 0
                ).getTime();

                const bTime = new Date(
                    b.startedAt ?? b.createdAt ?? 0
                ).getTime();

                return aTime - bTime;
            })
            .map((execution) => ({
                ...execution,
                job:
                    jobsById.get(String(execution.jobId)) ??
                    jobsById.get(execution.jobKey) ??
                    null,
            }));
    }, [runningExecutions, jobsById]);

    // =========================================================================
    // Rendering Helpers
    // =========================================================================

    /**
     * Render an execution status tag.
     *
     * @param {string} status
     * @returns {JSX.Element}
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
     * Render an individual running execution.
     *
     * @param {Object} execution
     * @returns {JSX.Element}
     */
    const renderExecution = (execution) => {
        return (
            <tr key={execution.id}>
                <td>
                    <strong>
                        {getJobLabel(execution.job)}
                    </strong>

                    {execution.jobKey && (
                        <p className="is-size-7 has-text-grey">
                            <code>{execution.jobKey}</code>
                        </p>
                    )}
                </td>

                <td>
                    {formatTimestamp(execution.startedAt)}
                </td>

                <td>
                    {renderExecutionStatus(execution.status)}
                </td>

                <td>
                    <code>
                        {execution.id ?? "—"}
                    </code>
                </td>
            </tr>
        );
    };

    // =========================================================================
    // Render
    // =========================================================================

    const hasExecutions = executions.length > 0;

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
                    marginBottom: "0.75rem",
                }}
            >
                <h3 className="title is-5 mb-0">
                    Currently Running
                </h3>

                <span className="tag is-info is-light">
                    {executions.length} active
                </span>
            </div>

            {/* =============================================================
                Error
            ============================================================= */}

            {executionsError && (
                <div className="notification is-danger is-light">
                    <strong>
                        Failed to retrieve running executions.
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

            {executionsLoading && !hasExecutions && (
                <p className="has-text-grey">
                    Loading running executions...
                </p>
            )}

            {/* =============================================================
                Empty State
            ============================================================= */}

            {!executionsLoading &&
                !executionsError &&
                !hasExecutions && (
                    <div className="notification is-light">
                        No scheduled job executions are currently running.
                    </div>
                )}

            {/* =============================================================
                Running Executions
            ============================================================= */}

            {hasExecutions && (
                <div className="table-container">
                    <table className="table is-fullwidth is-striped is-hoverable">
                        <thead>
                            <tr>
                                <th>Job</th>
                                <th>Started</th>
                                <th>Status</th>
                                <th>Execution ID</th>
                            </tr>
                        </thead>

                        <tbody>
                            {executions.map(renderExecution)}
                        </tbody>
                    </table>
                </div>
            )}

            {/* =============================================================
                Refresh Indicator
            ============================================================= */}

            {executionsLoading && hasExecutions && (
                <p className="is-size-7 has-text-grey">
                    Updating execution data...
                </p>
            )}
        </section>
    );
}
