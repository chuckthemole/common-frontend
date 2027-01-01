import React, {
    useCallback,
    useEffect,
    useState,
} from "react";

import logger, {
    useScopedLogger,
} from "../../../logger";

import useScheduledJob from "../useScheduledJob";
import {
    Tabs,
    useRumpusModal,
    useToast,
} from "../../ui";
import ScheduledJobAnalyticsTab from "./tabs/scheduled-job-analytics-tab";
import ScheduledJobInventoryTab from "./tabs/scheduled-job-inventory-tab";
import ScheduledJobRunningExecutionsTab from "./tabs/scheduled-job-running-executions-tab";
import ScheduledJobExecutionsManagementTab from "./tabs/scheduled-job-executions-management-tab";
import { DEFAULT_REFRESH_INTERVAL } from "../../common";
import { DashboardHeader } from "../../dashboard-elements";
import ScheduledJobFormModal from "./scheduled-job-form-modal";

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
    refreshInterval = DEFAULT_REFRESH_INTERVAL,
    maxExecutions = 50,
}) {
    const SCOPED_LOGGER = useScopedLogger(
        "ScheduledJobDashboard",
        logger
    );

    const toast = useToast();

    const toastOptions = {
        position: "bottom-center",
        width: "full",
        duration: 5000,
    };

    // =========================================================================
    // Provider
    // =========================================================================

    const {
        jobs,
        executions,

        // Execution pagination
        executionsPage,
        executionsPageSize,
        executionsTotalElements,
        executionsTotalPages,

        // Execution filtering
        executionStatusFilter,
        changeExecutionsPage,
        changeExecutionStatusFilter,

        executionStatistics,
        executionStatisticsLoading,
        executionStatisticsError,
        refreshExecutionStatistics,

        jobsLoading,
        executionsLoading,
        mutationLoading,

        jobsError,
        executionsError,

        refreshJobs,
        refreshExecutions,
        setJobEnabled,
        createJob,
        updateJob,
        deleteJob,

        runJob,
        stopExecution,
    } = useScheduledJob();

    // =========================================================================
    // Local State
    // =========================================================================

    const [refreshing, setRefreshing] = useState(false);

    const [actionJobId, setActionJobId] = useState(null);

    const [activeTab, setActiveTab] = useState("analytics");

    const [stoppingExecutionId, setStoppingExecutionId] = useState(null);

    const { activeModal, openModal, closeModal } = useRumpusModal();

    const [selectedJob, setSelectedJob] = useState(null);

    const [runningJobId, setRunningJobId] = useState(null);

    const [resolvingExecutionId, setResolvingExecutionId] = useState(null);

    const jobModalId = "scheduled-job-modal";

    const createJobModalIsOpen =
        activeModal === jobModalId;

    // =========================================================================
    // Modal Handlers
    // =========================================================================

    /**
    * Open the create scheduled job modal.
    */
    const handleOpenCreateJob = () => {
        setSelectedJob(null);
        openModal(jobModalId);
    };

    const handleOpenEditJob = (job) => {
        if (!job?.id) {
            SCOPED_LOGGER.warn(
                "Cannot edit scheduled job: missing job ID",
                job
            );
            return;
        }

        SCOPED_LOGGER.debug(
            "Opening scheduled job for editing",
            {
                id: job.id,
                jobKey: job.jobKey,
            }
        );

        setSelectedJob(job);
        openModal(jobModalId);
    };

    /**
     * Close the create scheduled job modal.
     */
    const handleCloseJobModal = () => {
        SCOPED_LOGGER.debug("Closing scheduled job modal");
        setSelectedJob(null);
        closeModal(jobModalId);
    };

    /**
     * Create a scheduled job through the provider.
     *
     * The provider handles the API request and refreshes the job collection.
     * Errors are rethrown so the modal can display them.
     */
    const handleCreateJob = async (payload) => {
        SCOPED_LOGGER.info(
            "Creating scheduled job",
            {
                jobKey: payload.jobKey,
                name: payload.name,
            }
        );

        try {
            const createdJob = await createJob(payload);

            SCOPED_LOGGER.info(
                "Scheduled job created successfully",
                {
                    jobKey: payload.jobKey,
                    id: createdJob?.id,
                }
            );

            return createdJob;

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to create scheduled job",
                {
                    jobKey: payload.jobKey,
                    error,
                }
            );

            toast.error(
                `Job creation failed: ${error?.message ?? "Unexpected error."}`,
                toastOptions
            );

            throw error;
        }
    };

    /**
 * Update an existing scheduled job through the provider.
 *
 * The provider handles the API request and refreshes the job collection.
 * Errors are rethrown so the modal can display them.
 *
 * @param {string} jobId
 * @param {Object} payload
 * @returns {Promise<Object>}
 */
    const handleUpdateJob = async (jobId, payload) => {
        if (!jobId) {
            const error = new Error(
                "Cannot update scheduled job: job ID is missing."
            );

            SCOPED_LOGGER.error(error.message, {
                jobKey: payload?.jobKey,
            });

            throw error;
        }

        SCOPED_LOGGER.info(
            "Updating scheduled job",
            {
                id: jobId,
                jobKey: payload.jobKey,
                name: payload.name,
            }
        );

        try {
            const updatedJob = await updateJob(jobId, payload);

            SCOPED_LOGGER.info(
                "Scheduled job updated successfully",
                {
                    id: jobId,
                    jobKey: payload.jobKey,
                }
            );

            return updatedJob;

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to update scheduled job",
                {
                    id: jobId,
                    jobKey: payload.jobKey,
                    error,
                }
            );

            toast.error(
                `Job update failed: ${error?.message ?? "Unexpected error."}`,
                toastOptions
            );

            throw error;
        }
    };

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
                refreshExecutionStatistics(),
            ]);

            results.forEach((result, index) => {
                if (result.status === "rejected") {
                    const operations = [
                        "scheduled jobs",
                        "execution history",
                        "execution statistics",
                    ];

                    SCOPED_LOGGER.error(
                        `Failed to refresh ${operations[index]}`,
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
        refreshExecutionStatistics,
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

    const runningExecutions = executions.filter(
        (execution) =>
            String(execution.status ?? "").toUpperCase() === "RUNNING"
    );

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

            toast.success(
                `Job "${job.name}" ${enabled ? "enabled" : "disabled"} successfully.`,
                toastOptions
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

            toast.error(
                `Job update failed: ${err?.message ?? "Unexpected error."}`,
                toastOptions
            );

        } finally {
            setActionJobId(null);
        }
    };

    /**
     * Immediately execute a scheduled job.
     *
     * @param {Object} job
     */
    const handleRunJob = async (job) => {
        if (!job?.id) {
            SCOPED_LOGGER.warn(
                "Cannot run scheduled job: job ID is missing",
                job
            );
            return;
        }

        SCOPED_LOGGER.info(
            "Starting scheduled job execution",
            {
                id: job.id,
                jobKey: job.jobKey,
            }
        );

        setRunningJobId(job.id);

        try {
            const execution = await runJob(job.id);

            SCOPED_LOGGER.info(
                "Scheduled job execution started successfully",
                {
                    jobId: job.id,
                    jobKey: job.jobKey,
                    executionId: execution?.id,
                }
            );

            toast.success(
                `Job "${job.name}" started successfully.`,
                toastOptions
            );

            await refreshExecutions();

            return execution;

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to start scheduled job execution",
                {
                    jobId: job.id,
                    jobKey: job.jobKey,
                    error,
                }
            );

            toast.error(
                `Failed to start job: ${error?.message ?? "Unexpected error."}`,
                toastOptions
            );

            throw error;

        } finally {
            setRunningJobId(null);
        }
    };

    /**
 * Request cancellation of a running execution.
 *
 * @param {string} executionId
 */
    const handleStopExecution = async (executionId) => {
        if (!executionId) {
            SCOPED_LOGGER.warn(
                "Cannot stop execution: execution ID is missing",
                { executionId }
            );

            return;
        }

        SCOPED_LOGGER.info(
            "Requesting scheduled job execution cancellation",
            { executionId }
        );

        setStoppingExecutionId(executionId);

        try {
            await stopExecution(executionId);

            await refreshExecutions();

            toast.success(
                "Execution cancellation requested successfully.",
                toastOptions
            );

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to stop scheduled job execution",
                {
                    executionId,
                    error,
                }
            );

            toast.error(
                `Execution cancellation failed: ${error?.message ?? "Unexpected error."}`,
                toastOptions
            );

            throw error;

        } finally {
            setStoppingExecutionId(null);
        }
    };

    const handleResolveExecution = async (executionId, reason) => {
        setResolvingExecutionId(executionId);

        try {
            throw new Error(
                "Execution resolution has not yet been connected to the backend."
            );

        } catch (error) {
            SCOPED_LOGGER.error(
                "Failed to resolve scheduled job execution",
                {
                    executionId,
                    reason,
                    error,
                }
            );

            toast.error(
                `Execution resolution failed: ${error.message}`,
                toastOptions
            );

            throw error;

        } finally {
            setResolvingExecutionId(null);
        }
    };

    // =========================================================================
    // Tabs
    // =========================================================================

    const handleTabChange = useCallback((key) => {
        SCOPED_LOGGER.debug(`Switching scheduled job tab -> ${key}`);
        setActiveTab(key);
    }, [SCOPED_LOGGER]);

    const tabs = [
        {
            key: "analytics",
            label: "Overview",
            component: (
                <ScheduledJobAnalyticsTab
                    jobs={jobs}
                    executionStatistics={executionStatistics}
                    executionStatisticsLoading={executionStatisticsLoading}
                    executionStatisticsError={executionStatisticsError}
                />
            ),
        },
        {
            key: "inventory",
            label: "Job Inventory",
            component: (
                <ScheduledJobInventoryTab
                    jobs={jobs}
                    executions={executions}
                    jobsLoading={jobsLoading}
                    mutationLoading={mutationLoading}
                    actionJobId={actionJobId}
                    runningJobId={runningJobId}
                    onToggleJob={handleToggleJob}
                    onRunJob={handleRunJob}
                    onCreateJob={handleOpenCreateJob}
                    onEditJob={handleOpenEditJob}
                    jobsError={jobsError}
                />
            ),
        },
        {
            key: "running",
            label: "Currently Running",
            component: (
                <ScheduledJobRunningExecutionsTab
                    runningExecutions={runningExecutions}
                    jobs={jobs}
                    executionsLoading={executionsLoading}
                    executionsError={executionsError}
                    stoppingExecutionId={stoppingExecutionId}
                    onStopExecution={handleStopExecution}
                />
            ),
        },
        {
            key: "executions",
            label: "Recent Executions",
            component: (
                <ScheduledJobExecutionsManagementTab
                    executions={executions}
                    jobs={jobs}
                    executionStatistics={executionStatistics}

                    executionsPage={executionsPage}
                    executionsPageSize={executionsPageSize}
                    executionsTotalPages={executionsTotalPages}
                    executionsTotalElements={executionsTotalElements}
                    executionStatusFilter={executionStatusFilter}

                    executionsLoading={executionsLoading}
                    executionsError={executionsError}

                    onPageChange={changeExecutionsPage}
                    onStatusFilterChange={changeExecutionStatusFilter}

                    onStopExecution={handleStopExecution}
                    onResolveExecution={handleResolveExecution}

                    stoppingExecutionId={stoppingExecutionId}
                    resolvingExecutionId={resolvingExecutionId}
                />
            ),
        },
    ];

    // =========================================================================
    // Render
    // =========================================================================

    const isLoading =
        jobsLoading || executionsLoading;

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

            <DashboardHeader
                title="Scheduled Jobs"
                subtitles={[
                    "Job configuration, scheduling, and execution monitoring",
                ]}
                actionGroups={[
                    {
                        key: "job-actions",
                        layout: "horizontal",
                        actions: [
                            {
                                key: "refresh",
                                component: (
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
                                ),
                            },
                        ]
                    }
                ]}
            />

            {/* =============================================================
                TABS
            ============================================================= */}

            <Tabs
                tabs={tabs}
                activeTab={activeTab}
                onChange={handleTabChange}
                layout="horizontal"
                variant="is-toggle"
            />

            <ScheduledJobFormModal
                isOpen={createJobModalIsOpen}
                job={selectedJob}
                onRequestClose={handleCloseJobModal}
                onCreate={handleCreateJob}
                onUpdate={handleUpdateJob}
                mutationLoading={mutationLoading}
            />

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
        </div >
    );
}