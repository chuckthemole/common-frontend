import React, { useMemo, useState } from "react";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStop } from "@fortawesome/free-solid-svg-icons";

import {
    ConfirmModal,
    useRumpusModal,
} from "../../../ui";

import { ExecutionStatus } from "../../scheduled-job-constants";
import {
    getJobLabel,
    getExecutionStatusStyle,
} from "../../scheduled-job-utils";

import { formatTimestamp } from "../../../../utils";

/**
 * ScheduledJobRunningExecutionsTab
 * -----------------------------------------------------------------------------
 *
 * Displays scheduled job executions that are currently running.
 *
 * The component owns the stop-confirmation modal. The parent dashboard
 * owns the actual cancellation operation and supplies onStopExecution.
 *
 * @param {Object} props
 * @param {Array} [props.runningExecutions]
 * @param {Array} [props.jobs]
 * @param {boolean} [props.executionsLoading]
 * @param {Error|string|null} [props.executionsError]
 * @param {string|null} [props.stoppingExecutionId]
 * @param {Function} [props.onStopExecution]
 * @returns {JSX.Element}
 */
export default function ScheduledJobRunningExecutionsTab({
    runningExecutions = [],
    jobs = [],
    executionsLoading = false,
    executionsError = null,
    stoppingExecutionId = null,
    onStopExecution,
}) {
    // =========================================================================
    // Local State
    // =========================================================================

    const [selectedExecution, setSelectedExecution] = useState(null);

    // =========================================================================
    // Modal
    // =========================================================================

    const {
        activeModal,
        openModal,
        closeModal,
    } = useRumpusModal();

    const stopExecutionModalId = "stopScheduledJobExecution";

    const stopExecutionModalIsOpen =
        activeModal === stopExecutionModalId;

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
     *
     * Older executions appear first, making it easier to identify
     * jobs that have been running for an unusually long time.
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
    // Actions
    // =========================================================================

    /**
     * Open the confirmation modal for a running execution.
     *
     * Only executions with an ID and RUNNING status can be stopped.
     *
     * @param {Object} execution
     */
    const handleOpenStopExecution = (execution) => {
        if (!execution?.id) {
            return;
        }

        if (
            String(execution.status).toUpperCase() !==
            ExecutionStatus.RUNNING
        ) {
            return;
        }

        if (stoppingExecutionId === execution.id) {
            return;
        }

        setSelectedExecution(execution);
        openModal(stopExecutionModalId);
    };

    /**
     * Close the stop confirmation modal and clear the selection.
     */
    const handleCloseStopExecution = () => {
        closeModal(stopExecutionModalId);
        setSelectedExecution(null);
    };

    /**
     * Request cancellation after confirmation.
     *
     * The parent callback is responsible for the API request,
     * notifications, logging, and refreshing execution data.
     *
     * The callback should reject if cancellation fails so that
     * the confirmation modal can remain available for another attempt.
     */
    const handleStopExecution = async () => {
        if (!selectedExecution?.id || !onStopExecution) {
            return;
        }

        await onStopExecution(selectedExecution);

        // Clear the modal only after the parent reports success.
        handleCloseStopExecution();
    };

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
        const isStopping =
            stoppingExecutionId === execution.id;

        const canStop =
            String(execution.status).toUpperCase() ===
            ExecutionStatus.RUNNING &&
            Boolean(execution.id) &&
            typeof onStopExecution === "function";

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
                    {formatTimestamp(execution.startedAt) || "—"}
                </td>

                <td>
                    {renderExecutionStatus(execution.status)}
                </td>

                <td>
                    <code>
                        {execution.id ?? "—"}
                    </code>
                </td>

                <td>
                    <button
                        type="button"
                        className="button is-small is-danger is-light"
                        onClick={() =>
                            handleOpenStopExecution(execution)
                        }
                        disabled={!canStop || isStopping}
                        title={
                            isStopping
                                ? "Stopping execution..."
                                : "Stop execution"
                        }
                    >
                        <span className="icon">
                            <FontAwesomeIcon icon={faStop} />
                        </span>

                        <span>
                            {isStopping ? "Stopping..." : "Stop"}
                        </span>
                    </button>
                </td>
            </tr>
        );
    };

    // =========================================================================
    // Render
    // =========================================================================

    const hasExecutions = executions.length > 0;

    const selectedJobLabel = selectedExecution
        ? getJobLabel(selectedExecution.job)
        : "this scheduled job";

    return (
        <>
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
                                    <th>Actions</th>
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

            {/* =============================================================
                Stop Execution Confirmation
            ============================================================= */}

            <ConfirmModal
                modalId={stopExecutionModalId}
                title="Stop Scheduled Job Execution?"
                message={
                    selectedExecution
                        ? `Are you sure you want to stop ${selectedJobLabel}? Execution ID: ${selectedExecution.id}`
                        : "Are you sure you want to stop this execution?"
                }
                confirmText="Stop Execution"
                cancelText="Cancel"
                danger
                onConfirm={handleStopExecution}
            />
        </>
    );
}