import React, {
    useCallback,
    useEffect,
    useState,
} from "react";

import logger, {
    useScopedLogger,
} from "../../../logger";

import useScheduledJob from "../useScheduledJob";
import { Tabs } from "../../ui";
import ScheduledJobAnalyticsTab from "./tabs/scheduled-job-analytics-tab";
import ScheduledJobInventoryTab from "./tabs/scheduled-job-inventory-tab";
import ScheduledJobRunningExecutionsTab from "./tabs/scheduled-job-running-executions-tab";
import ScheduledJobRecentExecutionsTab from "./tabs/scheduled-job-recent-executions-tab";
import { DEFAULT_REFRESH_INTERVAL } from "../../common";
import { DashboardHeader } from "../../dashboard-elements";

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

    const [refreshing, setRefreshing] = useState(false);

    const [actionJobId, setActionJobId] = useState(null);

    const [activeTab, setActiveTab] = useState("analytics");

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
                    executions={executions}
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
                    onToggleJob={handleToggleJob}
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
                />
            ),
        },
        {
            key: "executions",
            label: "Recent Executions",
            component: (
                <ScheduledJobRecentExecutionsTab
                    executions={executions}
                    jobs={jobs}
                    executionsLoading={executionsLoading}
                    executionsError={executionsError}
                    maxExecutions={maxExecutions}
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

            {
                mutationError && (
                    <div className="notification is-danger is-light">
                        <strong>Job update failed.</strong>

                        <p>
                            {mutationError.message ??
                                String(mutationError)}
                        </p>
                    </div>
                )
            }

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