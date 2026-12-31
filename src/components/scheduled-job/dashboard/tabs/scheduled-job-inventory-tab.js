
import React, { useMemo, useState } from "react";

import { ExecutionStatus } from "../../scheduled-job-constants";
import { getJobLabel, getExecutionStatusStyle } from "../../scheduled-job-utils";
import { formatDuration, formatTimestamp } from "../../../../utils";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
    faPlus,
    faPenToSquare,
    faPlay
} from "@fortawesome/free-solid-svg-icons";

/**
 * -----------------------------------------------------------------------------
 * ScheduledJobInventoryTab
 * -----------------------------------------------------------------------------
 *
 * Displays the registered scheduled jobs and provides controls for:
 * - Searching job definitions
 * - Filtering enabled and disabled jobs
 * - Viewing schedule and configuration details
 * - Viewing recent executions for an individual job
 * - Enabling and disabling jobs
 *
 * This is a presentational component. Job data and mutations are owned by
 * ScheduledJobDashboard and passed in through props.
 *
 * @param {Object} props
 * @param {Array} props.jobs
 * @param {Array} props.executions
 * @param {boolean} props.jobsLoading
 * @param {boolean} props.mutationLoading
 * @param {string|null} props.actionJobId
 * @param {Function} props.onToggleJob
 * @param {Object|null} props.jobsError
 * @param {string|null} props.runningJobId
 * @param {Function} props.onRunJob
 * @returns {JSX.Element}
 * -----------------------------------------------------------------------------
 */

export default function ScheduledJobInventoryTab({
    jobs = [],
    executions = [],
    jobsLoading = false,
    mutationLoading = false,
    actionJobId = null,
    onToggleJob,
    onCreateJob,
    onEditJob,
    jobsError = null,
    runningJobId = null,
    onRunJob
}) {
    // =========================================================================
    // Local State
    // =========================================================================

    const [searchQuery, setSearchQuery] = useState("");
    const [selectedFilter, setSelectedFilter] = useState("ALL");
    const [expandedJobId, setExpandedJobId] = useState(null);

    // =========================================================================
    // Derived Execution State
    // =========================================================================

    /**
     * Sort executions newest first.
     *
     * This allows each job's execution history to display consistently,
     * regardless of the order supplied by the parent.
     */
    const sortedExecutions = useMemo(() => {
        return [...executions].sort((a, b) => {
            const aTime = new Date(
                a.startedAt ?? a.createdAt ?? 0
            ).getTime();

            const bTime = new Date(
                b.startedAt ?? b.createdAt ?? 0
            ).getTime();

            return bTime - aTime;
        });
    }, [executions]);

    /**
     * Get currently running executions.
     */
    const runningExecutions = useMemo(() => {
        return executions.filter(
            (execution) =>
                String(execution.status ?? "").toUpperCase() ===
                ExecutionStatus.RUNNING
        );
    }, [executions]);

    // =========================================================================
    // Derived Job State
    // =========================================================================

    /**
     * Apply the search query and enabled-state filter.
     */
    const filteredJobs = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();

        return jobs.filter((job) => {
            const matchesSearch =
                !query ||
                [
                    job.jobKey,
                    job.name,
                    job.displayName,
                    job.description,
                    job.cronExpression,
                ].some((value) =>
                    String(value ?? "")
                        .toLowerCase()
                        .includes(query)
                );

            const matchesFilter =
                selectedFilter === "ALL" ||
                (
                    selectedFilter === "ENABLED" &&
                    job.enabled === true
                ) ||
                (
                    selectedFilter === "DISABLED" &&
                    job.enabled !== true
                );

            return matchesSearch && matchesFilter;
        });
    }, [jobs, searchQuery, selectedFilter]);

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
     * Render recent execution history for a specific job.
     *
     * Matches by job ID first, with jobKey as a fallback.
     *
     * @param {Object} job
     * @returns {JSX.Element}
     */
    const renderJobExecutions = (job) => {
        const jobExecutions = sortedExecutions.filter(
            (execution) =>
                (
                    execution.jobId &&
                    execution.jobId === job.id
                ) ||
                (
                    execution.jobKey &&
                    execution.jobKey === job.jobKey
                )
        );

        if (jobExecutions.length === 0) {
            return (
                <p className="has-text-grey is-size-7">
                    No execution history available.
                </p>
            );
        }

        return (
            <div className="table-container">
                <table className="table is-fullwidth is-striped is-hoverable is-size-7">
                    <thead>
                        <tr>
                            <th>Status</th>
                            <th>Started</th>
                            <th>Duration</th>
                            <th>Execution ID</th>
                        </tr>
                    </thead>

                    <tbody>
                        {jobExecutions.slice(0, 10).map((execution) => (
                            <tr key={execution.id}>
                                <td>
                                    {renderExecutionStatus(
                                        execution.status
                                    )}
                                </td>

                                <td>
                                    {formatTimestamp(
                                        execution.startedAt ??
                                        execution.createdAt
                                    )}
                                </td>

                                <td>
                                    {formatDuration(
                                        execution.durationMs
                                    )}
                                </td>

                                <td>
                                    <code>
                                        {execution.id ?? "—"}
                                    </code>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    /**
     * Render an individual scheduled job.
     *
     * @param {Object} job
     * @returns {JSX.Element}
     */
    const renderJob = (job) => {
        const isExpanded = expandedJobId === job.id;
        const isUpdating = actionJobId === job.id;

        const isStarting = runningJobId === job.id;

        const anotherJobIsStarting =
            runningJobId !== null &&
            runningJobId !== job.id;

        const jobIsRunning = runningExecutions.some(
            (execution) =>
                (
                    execution.jobId &&
                    execution.jobId === job.id
                ) ||
                (
                    execution.jobKey &&
                    execution.jobKey === job.jobKey
                )
        );

        return (
            <div
                key={job.id}
                className="box"
                style={{
                    marginBottom: "0.75rem",
                }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "1rem",
                        flexWrap: "wrap",
                    }}
                >
                    {/* Job identity */}

                    <div
                        style={{
                            flex: "1 1 260px",
                            minWidth: 0,
                        }}
                    >
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.5rem",
                                flexWrap: "wrap",
                            }}
                        >
                            <strong>
                                {getJobLabel(job)}
                            </strong>

                            {job.enabled ? (
                                <span className="tag is-success is-light">
                                    Enabled
                                </span>
                            ) : (
                                <span className="tag is-light">
                                    Disabled
                                </span>
                            )}

                            {jobIsRunning && (
                                <span className="tag is-info">
                                    Running
                                </span>
                            )}
                        </div>

                        <p className="is-size-7 has-text-grey mt-1">
                            <code>
                                {job.jobKey ?? "No job key"}
                            </code>
                        </p>

                        {job.description && (
                            <p className="is-size-7 mt-1">
                                {job.description}
                            </p>
                        )}
                    </div>

                    {/* Schedule */}

                    <div
                        style={{
                            flex: "1 1 220px",
                            minWidth: 0,
                        }}
                    >
                        <p className="heading mb-1">
                            Schedule
                        </p>

                        <code>
                            {job.cronExpression ?? "No cron expression"}
                        </code>

                        <p className="is-size-7 has-text-grey mt-1">
                            {job.timezone ?? "Timezone not specified"}
                        </p>
                    </div>

                    {/* Controls */}

                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                        }}
                    >
                        <button
                            type="button"
                            className="button is-small is-light"
                            onClick={() => {
                                setExpandedJobId(
                                    isExpanded ? null : job.id
                                );
                            }}
                        >
                            {isExpanded ? "Hide Details" : "Details"}
                        </button>

                        {/* Run Now */}

                        <button
                            type="button"
                            className="button is-small is-primary is-light"
                            onClick={() => onRunJob?.(job)}
                            disabled={
                                isStarting ||
                                anotherJobIsStarting ||
                                !onRunJob
                            }
                        >
                            <span className="icon">
                                <FontAwesomeIcon
                                    icon={faPlay}
                                />
                            </span>

                            <span>
                                {isStarting ? "Starting..." : "Run Now"}
                            </span>
                        </button>

                        <button
                            type="button"
                            className={`button is-small ${job.enabled
                                ? "is-warning is-light"
                                : "is-success"
                                }`}
                            onClick={() => onToggleJob?.(job)}
                            disabled={
                                mutationLoading ||
                                isUpdating ||
                                !onToggleJob
                            }
                        >
                            {isUpdating
                                ? "Updating..."
                                : job.enabled
                                    ? "Disable"
                                    : "Enable"}
                        </button>

                        <button
                            type="button"
                            className="button is-small is-info is-light"
                            onClick={() => onEditJob?.(job)}
                            disabled={mutationLoading || !onEditJob}
                        >
                            <span className="icon">
                                <FontAwesomeIcon icon={faPenToSquare} />
                            </span>
                            <span>Edit</span>
                        </button>
                    </div>
                </div>

                {/* Expanded job details */}

                {isExpanded && (
                    <div
                        className="mt-4 pt-4"
                        style={{
                            borderTop:
                                "1px solid var(--bulma-border, #ddd)",
                        }}
                    >
                        <div className="columns is-multiline is-mobile">
                            <div className="column is-6">
                                <p className="heading">
                                    Job ID
                                </p>

                                <code>{job.id ?? "—"}</code>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Concurrent Execution
                                </p>

                                <span>
                                    {job.allowConcurrent
                                        ? "Allowed"
                                        : "Prevented"}
                                </span>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Created
                                </p>

                                <span>
                                    {formatTimestamp(job.createdAt)}
                                </span>
                            </div>

                            <div className="column is-6">
                                <p className="heading">
                                    Updated
                                </p>

                                <span>
                                    {formatTimestamp(job.updatedAt)}
                                </span>
                            </div>
                        </div>

                        <h4 className="title is-6 mt-3">
                            Recent Executions
                        </h4>

                        {renderJobExecutions(job)}
                    </div>
                )}
            </div>
        );
    };

    // =========================================================================
    // Render
    // =========================================================================

    const hasJobs = jobs.length > 0;

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                minHeight: 0,
            }}
        >
            {/* =============================================================
                INVENTORY HEADER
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
                    Job Inventory
                </h3>

                <span className="tag is-light">
                    {filteredJobs.length} of {jobs.length} jobs
                </span>

                <button
                    type="button"
                    className="button is-primary is-small"
                    onClick={onCreateJob}
                    disabled={mutationLoading || !onCreateJob}
                >
                    <span className="icon">
                        <FontAwesomeIcon icon={faPlus} />
                    </span>

                    <span>Create Job</span>
                </button>
            </div>

            {/* =============================================================
                SEARCH AND FILTERS
            ============================================================= */}

            <div
                className="box"
                style={{
                    display: "flex",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                    alignItems: "center",
                }}
            >
                <input
                    className="input"
                    type="text"
                    placeholder="Search jobs, keys, or cron expressions..."
                    value={searchQuery}
                    onChange={(event) =>
                        setSearchQuery(event.target.value)
                    }
                    style={{
                        flex: "1 1 260px",
                    }}
                />

                <div className="select">
                    <select
                        value={selectedFilter}
                        onChange={(event) =>
                            setSelectedFilter(event.target.value)
                        }
                    >
                        <option value="ALL">
                            All Jobs
                        </option>

                        <option value="ENABLED">
                            Enabled
                        </option>

                        <option value="DISABLED">
                            Disabled
                        </option>
                    </select>
                </div>
            </div>

            {/* =============================================================
                ERROR
            ============================================================= */}

            {jobsError && (
                <div className="notification is-danger is-light">
                    <strong>Job retrieval failed.</strong>

                    <p>
                        {jobsError.message ?? String(jobsError)}
                    </p>
                </div>
            )}

            {/* =============================================================
                JOB RESULTS
            ============================================================= */}

            {jobsLoading && !hasJobs && (
                <p className="has-text-grey">
                    Loading scheduled jobs...
                </p>
            )}

            {!jobsLoading && !hasJobs && (
                <div className="notification is-light">
                    No scheduled jobs have been registered in the job
                    definitions collection.
                </div>
            )}

            {hasJobs && filteredJobs.length === 0 && (
                <p className="has-text-grey">
                    No jobs match your search or filter.
                </p>
            )}

            {filteredJobs.map(renderJob)}
        </div>
    );
}
