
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
 * - Display execution status counts
 *
 * This is a presentational component. Data is supplied by the parent
 * ScheduledJobDashboard.
 *
 * Note:
 * Execution metrics reflect the executions currently loaded by the parent.
 *
 * @param {Object} props
 * @param {Array} props.jobs
 * @param {Array} props.executions
 * @returns {JSX.Element}
 * -----------------------------------------------------------------------------
 */

export default function ScheduledJobAnalyticsTab({
    jobs = [],
    executions = [],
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
     * Calculate execution metrics.
     *
     * Status comparisons are case-insensitive to tolerate differences
     * in API serialization.
     */
    const executionMetrics = useMemo(() => {
        const counts = {
            running: 0,
            successful: 0,
            failed: 0,
            skipped: 0,
            cancellationRequested: 0,
            cancelled: 0,
        };

        executions.forEach((execution) => {
            const status = String(
                execution?.status ?? ""
            ).toUpperCase();

            switch (status) {
                case ExecutionStatus.RUNNING:
                    counts.running++;
                    break;

                case ExecutionStatus.SUCCESS:
                    counts.successful++;
                    break;

                case ExecutionStatus.FAILED:
                    counts.failed++;
                    break;

                case ExecutionStatus.SKIPPED:
                    counts.skipped++;
                    break;

                case ExecutionStatus.CANCEL_REQUESTED:
                    counts.cancellationRequested++;
                    break;

                case ExecutionStatus.CANCELLED:
                    counts.cancelled++;
                    break;

                default:
                    break;
            }
        });

        return counts;
    }, [executions]);

    /**
     * Render an individual analytics metric.
     *
     * @param {Object} metric
     * @param {string} metric.label
     * @param {number} metric.value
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
                        value: executionMetrics.running,
                        description: "Active execution records",
                        color: "has-text-info",
                    })}

                    {renderMetric({
                        label: "Cancelling",
                        value: executionMetrics.cancellationRequested,
                        description: "Cancellation requested",
                        color: "has-text-warning",
                    })}

                    {renderMetric({
                        label: "Successful",
                        value: executionMetrics.successful,
                        description: "Successful executions loaded",
                        color: "has-text-success",
                    })}

                    {renderMetric({
                        label: "Failed",
                        value: executionMetrics.failed,
                        description: "Failed executions loaded",
                        color: "has-text-danger",
                    })}

                    {renderMetric({
                        label: "Cancelled",
                        value: executionMetrics.cancelled,
                        description: "Cancelled executions loaded",
                        color: "has-text-grey",
                    })}

                    {renderMetric({
                        label: "Skipped",
                        value: executionMetrics.skipped,
                        description: "Skipped executions loaded",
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
                    className="box"
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "1rem",
                        flexWrap: "wrap",
                        marginBottom: 0,
                    }}
                >
                    <div>
                        <p className="heading">
                            Total Loaded Executions
                        </p>

                        <p className="title is-4 mb-1">
                            {executions.length}
                        </p>

                        <p className="is-size-7 has-text-grey">
                            Execution records currently available
                        </p>
                    </div>

                    <div>
                        <p className="heading">
                            Completed Executions
                        </p>

                        <p className="title is-4 mb-1">
                            {executionMetrics.successful
                                + executionMetrics.failed
                                + executionMetrics.cancelled
                                + executionMetrics.skipped}
                        </p>

                        <p className="is-size-7 has-text-grey">
                            Successful, failed, cancelled, and skipped
                        </p>
                    </div>
                </div>
            </section>

            <p className="has-text-grey is-size-7">
                Execution metrics are calculated from the execution
                records currently loaded by the dashboard. They may
                represent only a portion of the full execution history.
            </p>
        </div>
    );
}
