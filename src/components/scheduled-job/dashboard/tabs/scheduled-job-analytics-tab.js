import React, { useMemo } from "react";

import { ExecutionStatus } from "../../scheduled-job-constants";

/**
 * -----------------------------------------------------------------------------
 * ScheduledJobAnalyticsTab
 * -----------------------------------------------------------------------------
 *
 * Analytics overview for the scheduled job dashboard.
 *
 * Responsibilities:
 * - Display total configured jobs
 * - Display enabled and disabled job counts
 * - Display aggregate execution status counts
 * - Display total, unresolved, and completed executions
 *
 * Job metrics are calculated from the loaded job definitions.
 * Execution metrics are supplied by the backend statistics endpoint and
 * represent all execution records retained in the database.
 *
 * This is a presentational component. Data is supplied by the parent
 * ScheduledJobDashboard.
 *
 * @param {Object} props
 * @param {Array} props.jobs
 * @param {Object|null} props.executionStatistics
 * @param {boolean} props.executionStatisticsLoading
 * @param {Error|null} props.executionStatisticsError
 * @returns {JSX.Element}
 * -----------------------------------------------------------------------------
 */

export default function ScheduledJobAnalyticsTab({
    jobs = [],
    executionStatistics = null,
    executionStatisticsLoading = false,
    executionStatisticsError = null,
}) {
    /**
     * Calculate job configuration metrics.
     */
    const jobMetrics = useMemo(() => {
        const enabled = jobs.filter(
            (job) => job.enabled === true
        ).length;

        return {
            total: jobs.length,
            enabled,
            disabled: jobs.length - enabled,
        };
    }, [jobs]);

    /**
     * Determine whether aggregate execution statistics are available.
     *
     * Do not display zeroes when statistics have not yet been retrieved.
     * A missing statistics object is different from an actual count of zero.
     */
    const hasExecutionStatistics =
        executionStatistics !== null
        && executionStatistics !== undefined;

    /**
     * Retrieve an individual execution status count.
     *
     * The backend serializes statusCounts as an object keyed by the
     * execution status enum names.
     *
     * @param {string} status
     * @returns {number|string}
     */
    const getStatusCount = (status) => {
        if (!hasExecutionStatistics) {
            return "—";
        }

        return Number(
            executionStatistics.statusCounts?.[status] ?? 0
        );
    };

    /**
     * Retrieve an aggregate execution metric.
     *
     * @param {string} metric
     * @returns {number|string}
     */
    const getExecutionMetric = (metric) => {
        if (!hasExecutionStatistics) {
            return "—";
        }

        return Number(executionStatistics[metric] ?? 0);
    };

    /**
     * Render an individual analytics metric.
     *
     * @param {Object} metric
     * @param {string} metric.label
     * @param {number|string} metric.value
     * @param {string} metric.description
     * @param {string} [metric.color]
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
                flex: "1 1 180px",
                minWidth: "160px",
                marginBottom: 0,
            }}
        >
            <p className="heading">
                {label}
            </p>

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

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
            }}
        >
            {/* =================================================================
                JOB CONFIGURATION
            ================================================================= */}

            <section>
                <h3 className="title is-5 mb-3">
                    Job Configuration
                </h3>

                <div
                    style={{
                        display: "flex",
                        gap: "0.75rem",
                        flexWrap: "wrap",
                    }}
                >
                    {renderMetric({
                        label: "Total Jobs",
                        value: jobMetrics.total,
                        description: "Configured job definitions",
                    })}

                    {renderMetric({
                        label: "Enabled",
                        value: jobMetrics.enabled,
                        description: "Configured to be scheduled",
                        color: "has-text-success",
                    })}

                    {renderMetric({
                        label: "Disabled",
                        value: jobMetrics.disabled,
                        description: "Not configured to run",
                        color: "has-text-grey",
                    })}
                </div>
            </section>

            {/* =================================================================
                EXECUTION ANALYTICS
            ================================================================= */}

            <section>
                <h3 className="title is-5 mb-3">
                    Execution Analytics
                </h3>

                <div
                    style={{
                        display: "flex",
                        gap: "0.75rem",
                        flexWrap: "wrap",
                    }}
                >
                    {renderMetric({
                        label: "Running",
                        value: getStatusCount(ExecutionStatus.RUNNING),
                        description: "Active execution records",
                        color: "has-text-info",
                    })}

                    {renderMetric({
                        label: "Cancelling",
                        value: getStatusCount(ExecutionStatus.CANCEL_REQUESTED),
                        description: "Cancellation requested",
                        color: "has-text-warning",
                    })}

                    {renderMetric({
                        label: "Successful",
                        value: getStatusCount(ExecutionStatus.SUCCESS),
                        description: "Successfully completed",
                        color: "has-text-success",
                    })}

                    {renderMetric({
                        label: "Failed",
                        value: getStatusCount(ExecutionStatus.FAILED),
                        description: "Failed executions",
                        color: "has-text-danger",
                    })}

                    {renderMetric({
                        label: "Cancelled",
                        value: getStatusCount(ExecutionStatus.CANCELLED),
                        description: "Cancelled executions",
                        color: "has-text-grey",
                    })}

                    {renderMetric({
                        label: "Skipped",
                        value: getStatusCount(ExecutionStatus.SKIPPED),
                        description: "Skipped executions",
                        color: "has-text-grey",
                    })}
                </div>
            </section>

            {/* =================================================================
                ADDITIONAL EXECUTION INFORMATION
            ================================================================= */}

            <section>
                <h3 className="title is-5 mb-3">
                    Additional Information
                </h3>

                <div
                    style={{
                        display: "flex",
                        gap: "0.75rem",
                        flexWrap: "wrap",
                    }}
                >
                    {renderMetric({
                        label: "Total Executions",
                        value: getExecutionMetric("total"),
                        description: "All retained execution records",
                    })}

                    {renderMetric({
                        label: "Unresolved",
                        value: getExecutionMetric("unresolved"),
                        description: "Running or awaiting cancellation",
                        color: "has-text-warning",
                    })}

                    {renderMetric({
                        label: "Completed",
                        value: getExecutionMetric("completed"),
                        description: "No longer unresolved",
                        color: "has-text-success",
                    })}
                </div>
            </section>

            {/* =================================================================
                STATISTICS STATUS
            ================================================================= */}

            {executionStatisticsLoading && (
                <p className="has-text-grey is-size-7">
                    <span className="icon">
                        <i className="fas fa-spinner fa-pulse" />
                    </span>
                    Updating execution statistics...
                </p>
            )}

            {executionStatisticsError && (
                <div className="notification is-danger is-light">
                    <p className="has-text-weight-semibold">
                        Unable to retrieve execution statistics.
                    </p>

                    <p className="is-size-7">
                        {executionStatisticsError.message
                            || "An unexpected error occurred while retrieving statistics."}
                    </p>
                </div>
            )}

            {!hasExecutionStatistics
                && !executionStatisticsLoading
                && !executionStatisticsError && (
                    <p className="has-text-grey is-size-7">
                        Execution statistics are not currently available.
                    </p>
                )}

            <p className="has-text-grey is-size-7">
                Execution metrics reflect aggregate database statistics
                rather than the paginated execution history currently
                loaded by the dashboard.
            </p>
        </div>
    );
}