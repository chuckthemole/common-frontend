import React, {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";

import logger, {
    useScopedLogger,
} from "../../logger";

import useScheduledJob from "./useScheduledJob";

const PREFIX = "[ScheduledJobDashboard]";

const REFRESH_INTERVAL = 30_000;

const ExecutionStatus = Object.freeze({
    RUNNING: "RUNNING",
    SUCCESS: "SUCCESS",
    FAILED: "FAILED",
    SKIPPED: "SKIPPED",
});

/**
 * Format a timestamp for dashboard display.
 *
 * @param {string|number|Date|null} value
 * @returns {string}
 */
const formatTimestamp = (value) => {
    if (!value) {
        return "—";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleString();
};

/**
 * Format an execution duration.
 *
 * @param {number|null} durationMs
 * @returns {string}
 */
const formatDuration = (durationMs) => {
    if (durationMs === null || durationMs === undefined) {
        return "—";
    }

    if (durationMs < 1_000) {
        return `${durationMs} ms`;
    }

    return `${(durationMs / 1_000).toFixed(2)} s`;
};

/**
 * Resolve a readable job label.
 *
 * @param {Object} job
 * @returns {string}
 */
const getJobLabel = (job) => {
    return (
        job?.name ??
        job?.displayName ??
        job?.jobKey ??
        "Unnamed job"
    );
};

/**
 * Resolve an execution's associated job.
 *
 * @param {Object} execution
 * @param {Array} jobs
 * @returns {Object|null}
 */
const getExecutionJob = (execution, jobs) => {
    return jobs.find((job) => {
        return (
            job.id === execution.jobId ||
            job.jobKey === execution.jobKey
        );
    }) ?? null;
};

/**
 * Resolve the visual style for an execution status.
 *
 * @param {string} status
 * @returns {{ className: string, label: string }}
 */
const getExecutionStatusStyle = (status) => {
    switch (String(status ?? "").toUpperCase()) {
        case ExecutionStatus.RUNNING:
            return {
                className: "is-info",
                label: "Running",
            };

        case ExecutionStatus.SUCCESS:
            return {
                className: "is-success",
                label: "Successful",
            };

        case ExecutionStatus.FAILED:
            return {
                className: "is-danger",
                label: "Failed",
            };

        case ExecutionStatus.SKIPPED:
            return {
                className: "is-warning",
                label: "Skipped",
            };

        default:
            return {
                className: "is-light",
                label: status ?? "Unknown",
            };
    }
};

/**
 * ScheduledJobDashboard
 * -----------------------------------------------------------------------------
 *
 * Administrative dashboard for monitoring and controlling scheduled jobs.
 *
 * Data and mutations are provided by ScheduledJobProvider.
 *
 * Features:
 * - Job inventory and enabled/disabled controls
 * - Execution status overview
 * - Currently running execution monitoring
 * - Recent execution history
 * - Job search and filtering
 * - Cron expression and timezone visibility
 * - Automatic data refresh
 * - Expandable job and execution details
 *
 * Note:
 * An enabled job is considered configured for scheduling. This dashboard
 * cannot confirm actual scheduler registration until the backend exposes
 * runtime registration information.
 *
 * @param {Object} props
 * @param {number} [props.refreshInterval]
 * @param {number} [props.maxExecutions]
 * @returns {JSX.Element}
 */
export default function ScheduledJobDashboard({
    refreshInterval = REFRESH_INTERVAL,
    maxExecutions = 50,
}) {
    const SCOPED_LOGGER = useScopedLogger(
        "ScheduledJobDashboard",
        logger
    );

    // =========================================================================
    // Provider
    // =========================================================================

    const {
        jobs,
        executions,

        jobsLoading,
        executionsLoading,
        mutationLoading,

        jobsError,
        executionsError,
        mutationError,

        refreshJobs,
        refreshExecutions,
        setJobEnabled,
    } = useScheduledJob();

    // =========================================================================
    // Local State
    // =========================================================================

    const [searchQuery, setSearchQuery] = useState("");

    const [selectedFilter, setSelectedFilter] = useState("ALL");

    const [expandedJobId, setExpandedJobId] = useState(null);

    const [expandedExecutionId, setExpandedExecutionId] = useState(null);

    const [refreshing, setRefreshing] = useState(false);

    const [actionJobId, setActionJobId] = useState(null);

    // =========================================================================
    // Data Refresh
    // =========================================================================

    /**
     * Refresh both job definitions and execution history.
     */
    const refreshDashboard = useCallback(async () => {
        SCOPED_LOGGER.debug("Refreshing scheduled job dashboard");

        setRefreshing(true);

        try {
            const results = await Promise.allSettled([
                refreshJobs(),
                refreshExecutions(),
            ]);

            results.forEach((result, index) => {
                if (result.status === "rejected") {
                    SCOPED_LOGGER.error(
                        index === 0
                            ? "Failed to refresh scheduled jobs"
                            : "Failed to refresh executions",
                        result.reason
                    );
                }
            });

        } finally {
            setRefreshing(false);
        }
    }, [
        refreshJobs,
        refreshExecutions,
        SCOPED_LOGGER,
    ]);

    /**
     * Load data on mount and periodically refresh it.
     */
    useEffect(() => {
        let cancelled = false;

        const initialLoad = async () => {
            try {
                await refreshDashboard();
            } catch (err) {
                if (!cancelled) {
                    SCOPED_LOGGER.error(
                        "Initial dashboard refresh failed",
                        err
                    );
                }
            }
        };

        initialLoad();

        if (
            !Number.isFinite(refreshInterval) ||
            refreshInterval <= 0
        ) {
            return () => {
                cancelled = true;
            };
        }

        const interval = setInterval(() => {
            if (!cancelled) {
                refreshDashboard().catch((err) => {
                    SCOPED_LOGGER.error(
                        "Automatic dashboard refresh failed",
                        err
                    );
                });
            }
        }, refreshInterval);

        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, [
        refreshDashboard,
        refreshInterval,
        SCOPED_LOGGER,
    ]);

    // =========================================================================
    // Derived Execution State
    // =========================================================================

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

    const runningExecutions = useMemo(() => {
        return executions.filter(
            (execution) =>
                String(execution.status).toUpperCase() ===
                ExecutionStatus.RUNNING
        );
    }, [executions]);

    const failedExecutions = useMemo(() => {
        return executions.filter(
            (execution) =>
                String(execution.status).toUpperCase() ===
                ExecutionStatus.FAILED
        );
    }, [executions]);

    const successfulExecutions = useMemo(() => {
        return executions.filter(
            (execution) =>
                String(execution.status).toUpperCase() ===
                ExecutionStatus.SUCCESS
        );
    }, [executions]);

    // =========================================================================
    // Derived Job State
    // =========================================================================

    const enabledJobs = useMemo(() => {
        return jobs.filter((job) => job.enabled === true);
    }, [jobs]);

    const disabledJobs = useMemo(() => {
        return jobs.filter((job) => job.enabled !== true);
    }, [jobs]);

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
    }, [
        jobs,
        searchQuery,
        selectedFilter,
    ]);

    // =========================================================================
    // Job Actions
    // =========================================================================

    /**
     * Enable or disable a scheduled job.
     *
     * The provider is responsible for performing the API request and
     * refreshing the job collection.
     *
     * @param {Object} job
     */
    const handleToggleJob = async (job) => {
        if (!job?.id) {
            SCOPED_LOGGER.warn(
                "Cannot toggle scheduled job: job ID is missing",
                job
            );

            return;
        }

        const enabled = !job.enabled;

        SCOPED_LOGGER.info(
            enabled
                ? "Enabling scheduled job"
                : "Disabling scheduled job",
            {
                id: job.id,
                jobKey: job.jobKey,
            }
        );

        setActionJobId(job.id);

        try {
            await setJobEnabled(job.id, enabled);

            SCOPED_LOGGER.info(
                "Scheduled job updated successfully",
                {
                    id: job.id,
                    enabled,
                }
            );

        } catch (err) {
            SCOPED_LOGGER.error(
                "Failed to update scheduled job",
                {
                    id: job.id,
                    enabled,
                    error: err,
                }
            );

        } finally {
            setActionJobId(null);
        }
    };

    // =========================================================================
    // Rendering Helpers
    // =========================================================================

    /**
     * Render a dashboard metric.
     */
    const renderMetric = ({
        label,
        value,
        description,
        color = "has-text-dark",
    }) => (
        <div
            className="box"
            style={{
                flex: "1 1 160px",
                minWidth: "150px",
                marginBottom: 0,
            }}
        >
            <p className="heading">{label}</p>

            <p className={`title is-3 ${color}`}>
                {value}
            </p>

            {description && (
                <p className="is-size-7 has-text-grey">
                    {description}
                </p>
            )}
        </div>
    );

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
     * Render a job's execution history.
     */
    const renderJobExecutions = (job) => {
        const jobExecutions = sortedExecutions.filter(
            (execution) => {
                return (
                    execution.jobId === job.id ||
                    execution.jobKey === job.jobKey
                );
            }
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
     * Render a scheduled job.
     */
    const renderJob = (job) => {
        const isExpanded = expandedJobId === job.id;

        const isUpdating = actionJobId === job.id;

        const jobIsRunning = runningExecutions.some(
            (execution) => {
                return (
                    execution.jobId === job.id ||
                    execution.jobKey === job.jobKey
                );
            }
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
                            <code>{job.jobKey ?? "No job key"}</code>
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

                        <button
                            type="button"
                            className={`button is-small ${job.enabled
                                ? "is-warning is-light"
                                : "is-success"
                                }`}
                            onClick={() => handleToggleJob(job)}
                            disabled={
                                mutationLoading ||
                                isUpdating
                            }
                        >
                            {isUpdating
                                ? "Updating..."
                                : job.enabled
                                    ? "Disable"
                                    : "Enable"}
                        </button>
                    </div>
                </div>

                {/* Expanded job details */}

                {isExpanded && (
                    <div
                        className="mt-4 pt-4"
                        style={{
                            borderTop: "1px solid var(--bulma-border, #ddd)",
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
                            Recent executions
                        </h4>

                        {renderJobExecutions(job)}
                    </div>
                )}
            </div>
        );
    };

    /**
     * Render a recent execution row.
     */
    const renderExecution = (execution) => {
        const isExpanded =
            expandedExecutionId === execution.id;

        const job = getExecutionJob(execution, jobs);

        return (
            <React.Fragment key={execution.id}>
                <tr>
                    <td>
                        {renderExecutionStatus(execution.status)}
                    </td>

                    <td>
                        <strong>
                            {job
                                ? getJobLabel(job)
                                : execution.jobKey ?? "Unknown job"}
                        </strong>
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

                {isExpanded && (
                    <tr>
                        <td colSpan={5}>
                            <div className="content is-small">
                                <p>
                                    <strong>Execution ID:</strong>{" "}
                                    <code>{execution.id}</code>
                                </p>

                                <p>
                                    <strong>Job ID:</strong>{" "}
                                    <code>{execution.jobId ?? "—"}</code>
                                </p>

                                <p>
                                    <strong>Started:</strong>{" "}
                                    {formatTimestamp(execution.startedAt)}
                                </p>

                                <p>
                                    <strong>Completed:</strong>{" "}
                                    {formatTimestamp(execution.completedAt)}
                                </p>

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

                                {execution.result && (
                                    <>
                                        <strong>Result</strong>

                                        <pre
                                            style={{
                                                maxHeight: "300px",
                                                overflow: "auto",
                                            }}
                                        >
                                            {JSON.stringify(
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
                )}
            </React.Fragment>
        );
    };

    // =========================================================================
    // Render
    // =========================================================================

    const isLoading =
        jobsLoading || executionsLoading;

    const hasJobs = jobs.length > 0;

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                height: "100%",
                minHeight: 0,
                overflow: "auto",
                padding: "1rem",
            }}
        >
            {/* =============================================================
                HEADER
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
                    <h2 className="title is-4 mb-1">
                        Scheduled Jobs
                    </h2>

                    <p className="subtitle is-6 has-text-grey mb-0">
                        Job configuration, scheduling, and execution monitoring
                    </p>
                </div>

                <button
                    type="button"
                    className="button is-light"
                    onClick={refreshDashboard}
                    disabled={refreshing || isLoading}
                >
                    {refreshing || isLoading
                        ? "Refreshing..."
                        : "Refresh"}
                </button>
            </div>

            {/* =============================================================
                OVERVIEW
            ============================================================= */}

            <div
                style={{
                    display: "flex",
                    gap: "0.75rem",
                    flexWrap: "wrap",
                }}
            >
                {renderMetric({
                    label: "Total Jobs",
                    value: jobs.length,
                    description: "Configured job definitions",
                })}

                {renderMetric({
                    label: "Enabled",
                    value: enabledJobs.length,
                    description: "Configured to be scheduled",
                    color: "has-text-success",
                })}

                {renderMetric({
                    label: "Disabled",
                    value: disabledJobs.length,
                    description: "Not configured to run",
                    color: "has-text-grey",
                })}

                {renderMetric({
                    label: "Running",
                    value: runningExecutions.length,
                    description: "Active execution records",
                    color: "has-text-info",
                })}

                {renderMetric({
                    label: "Failed",
                    value: failedExecutions.length,
                    description: "Failed executions loaded",
                    color: "has-text-danger",
                })}

                {renderMetric({
                    label: "Successful",
                    value: successfulExecutions.length,
                    description: "Successful executions loaded",
                    color: "has-text-success",
                })}
            </div>

            {/* =============================================================
                ERRORS
            ============================================================= */}

            {jobsError && (
                <div className="notification is-danger is-light">
                    <strong>Job retrieval failed.</strong>

                    <p>
                        {jobsError.message ?? String(jobsError)}
                    </p>
                </div>
            )}

            {executionsError && (
                <div className="notification is-warning is-light">
                    <strong>Execution retrieval failed.</strong>

                    <p>
                        {executionsError.message ??
                            String(executionsError)}
                    </p>
                </div>
            )}

            {mutationError && (
                <div className="notification is-danger is-light">
                    <strong>Job update failed.</strong>

                    <p>
                        {mutationError.message ??
                            String(mutationError)}
                    </p>
                </div>
            )}

            {/* =============================================================
                JOB INVENTORY
            ============================================================= */}

            <section>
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
                        Job Inventory
                    </h3>

                    <span className="tag is-light">
                        {filteredJobs.length} of {jobs.length} jobs
                    </span>
                </div>

                {/* Search and filters */}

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
            </section>

            {/* =============================================================
                RUNNING EXECUTIONS
            ============================================================= */}

            <section>
                <h3 className="title is-5">
                    Currently Running
                </h3>

                {runningExecutions.length === 0 ? (
                    <div className="notification is-light">
                        No running executions were found in the loaded
                        execution history.
                    </div>
                ) : (
                    <div className="table-container">
                        <table className="table is-fullwidth is-striped is-hoverable">
                            <thead>
                                <tr>
                                    <th>Job</th>
                                    <th>Started</th>
                                    <th>Status</th>
                                </tr>
                            </thead>

                            <tbody>
                                {runningExecutions.map((execution) => {
                                    const job = getExecutionJob(
                                        execution,
                                        jobs
                                    );

                                    return (
                                        <tr key={execution.id}>
                                            <td>
                                                {job
                                                    ? getJobLabel(job)
                                                    : execution.jobKey ??
                                                    "Unknown job"}
                                            </td>

                                            <td>
                                                {formatTimestamp(
                                                    execution.startedAt
                                                )}
                                            </td>

                                            <td>
                                                {renderExecutionStatus(
                                                    execution.status
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* =============================================================
                EXECUTION HISTORY
            ============================================================= */}

            <section>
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
                        Showing {Math.min(
                            sortedExecutions.length,
                            maxExecutions
                        )} of {sortedExecutions.length}
                    </span>
                </div>

                {executionsLoading && executions.length === 0 && (
                    <p className="has-text-grey mt-3">
                        Loading execution history...
                    </p>
                )}

                {!executionsLoading && executions.length === 0 && (
                    <div className="notification is-light mt-3">
                        No execution history is available.
                    </div>
                )}

                {sortedExecutions.length > 0 && (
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
                                {sortedExecutions
                                    .slice(0, maxExecutions)
                                    .map(renderExecution)}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* =============================================================
                FOOTER
            ============================================================= */}

            <div
                className="has-text-grey is-size-7"
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "1rem",
                    flexWrap: "wrap",
                    borderTop: "1px solid var(--bulma-border, #ddd)",
                    paddingTop: "0.75rem",
                }}
            >
                <span>
                    Automatic refresh:{" "}
                    {refreshInterval > 0
                        ? `${refreshInterval / 1_000} seconds`
                        : "Disabled"}
                </span>

                <span>
                    {jobs.length} jobs · {executions.length} executions loaded
                </span>
            </div>
        </div>
    );
}