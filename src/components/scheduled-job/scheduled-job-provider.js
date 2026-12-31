import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import logger, {
    useScopedLogger,
} from "../../logger";

import ScheduledJobContext from "./scheduled-job-context";
import { ScheduledJobService } from "./scheduled-job-service";

/**
 * Scheduled-job provider.
 *
 * Provides shared state and API operations for:
 * - Scheduled job definitions.
 * - Scheduled job executions.
 *
 * @param {Object} props
 * @param {React.ReactNode} props.children
 * @param {Object} [props.endpoints]
 * @param {string|null} [props.apiName]
 * @param {boolean} [props.autoFetch=true]
 */
export default function ScheduledJobProvider({
    children,
    endpoints,
    apiName = null,
    autoFetch = true,
}) {

    const SCOPED_LOGGER = useScopedLogger(
        "ScheduledJobProvider",
        logger
    );

    // =========================================================================
    // State
    // =========================================================================

    const [jobs, setJobs] = useState([]);
    const [executions, setExecutions] = useState([]);

    const [jobsLoading, setJobsLoading] = useState(false);
    const [executionsLoading, setExecutionsLoading] = useState(false);
    const [mutationLoading, setMutationLoading] = useState(false);

    const [jobsError, setJobsError] = useState(null);
    const [executionsError, setExecutionsError] = useState(null);
    const [mutationError, setMutationError] = useState(null);

    // =========================================================================
    // Request Tracking
    // =========================================================================

    /**
     * Prevent older requests from overwriting newer results.
     */
    const jobsRequestId = useRef(0);
    const executionsRequestId = useRef(0);

    // =========================================================================
    // Service
    // =========================================================================

    const scheduledJobService = useMemo(() => {

        SCOPED_LOGGER.debug("Initializing ScheduledJobService");

        return new ScheduledJobService({
            endpoints,
            apiName,
        });

    }, [endpoints, apiName, SCOPED_LOGGER]);

    // =========================================================================
    // Scheduled Job Queries
    // =========================================================================

    /**
     * Fetch all scheduled jobs.
     */
    const refreshJobs = useCallback(async (options = {}) => {

        const requestId = ++jobsRequestId.current;

        setJobsLoading(true);
        setJobsError(null);

        try {

            SCOPED_LOGGER.debug("Fetching scheduled jobs", {
                options,
            });

            const nextJobs = await scheduledJobService.getAll(options);

            if (requestId === jobsRequestId.current) {
                setJobs(nextJobs);
            }

            return nextJobs;

        } catch (error) {

            SCOPED_LOGGER.error(
                "Failed to fetch scheduled jobs",
                error
            );

            if (requestId === jobsRequestId.current) {
                setJobsError(error);
            }

            throw error;

        } finally {

            if (requestId === jobsRequestId.current) {
                setJobsLoading(false);
            }
        }

    }, [scheduledJobService, SCOPED_LOGGER]);

    /**
     * Fetch an individual scheduled job.
     */
    const getJob = useCallback(async (id) => {

        SCOPED_LOGGER.debug("Fetching scheduled job", { id });

        return scheduledJobService.getById(id);

    }, [scheduledJobService, SCOPED_LOGGER]);

    // =========================================================================
    // Scheduled Job Mutations
    // =========================================================================

    /**
     * Create a scheduled job.
     */
    const createJob = useCallback(async (data) => {

        setMutationLoading(true);
        setMutationError(null);

        try {

            const result = await scheduledJobService.create(data);

            try {
                await refreshJobs();
            } catch (refreshError) {
                SCOPED_LOGGER.warn(
                    "Job created, but job list could not be refreshed",
                    refreshError
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Failed to create scheduled job",
                error
            );

            throw error;

        } finally {
            setMutationLoading(false);
        }

    }, [scheduledJobService, refreshJobs, SCOPED_LOGGER]);

    /**
 * Update a scheduled job.
 */
    const updateJob = useCallback(async (id, data) => {

        SCOPED_LOGGER.debug("Provider received scheduled-job update", {
            id,
            data,
        });

        setMutationLoading(true);
        setMutationError(null);

        try {

            SCOPED_LOGGER.debug("Calling ScheduledJobService.update", {
                id,
            });

            const result = await scheduledJobService.update(id, data);

            SCOPED_LOGGER.debug("ScheduledJobService.update completed", {
                id,
                result,
            });

            try {

                SCOPED_LOGGER.debug(
                    "Refreshing scheduled jobs after update",
                    { id }
                );

                await refreshJobs();

                SCOPED_LOGGER.debug(
                    "Scheduled jobs refreshed after update",
                    { id }
                );

            } catch (refreshError) {

                SCOPED_LOGGER.warn(
                    "Job updated, but job list could not be refreshed",
                    {
                        id,
                        message: refreshError?.message,
                        status: refreshError?.response?.status,
                        responseData: refreshError?.response?.data,
                    }
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Provider failed to update scheduled job",
                {
                    id,
                    message: error?.message,
                    name: error?.name,
                    code: error?.code,
                    status: error?.response?.status,
                    statusText: error?.response?.statusText,
                    responseData: error?.response?.data,
                    url: error?.config?.url,
                    method: error?.config?.method,
                    hasResponse: Boolean(error?.response),
                    hasRequest: Boolean(error?.request),
                }
            );

            throw error;

        } finally {

            setMutationLoading(false);

            SCOPED_LOGGER.debug(
                "Scheduled-job update mutation finished",
                { id }
            );
        }

    }, [scheduledJobService, refreshJobs, SCOPED_LOGGER]);

    /**
     * Enable or disable a scheduled job.
     */
    const setJobEnabled = useCallback(async (id, enabled) => {

        setMutationLoading(true);
        setMutationError(null);

        try {

            const result = await scheduledJobService.setJobEnabled(
                id,
                enabled
            );

            try {
                await refreshJobs();
            } catch (refreshError) {
                SCOPED_LOGGER.warn(
                    "Job enabled state changed, but job list could not be refreshed",
                    refreshError
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Failed to change scheduled-job enabled state",
                error
            );

            throw error;

        } finally {
            setMutationLoading(false);
        }

    }, [scheduledJobService, refreshJobs, SCOPED_LOGGER]);

    /**
     * Delete a scheduled job.
     */
    const deleteJob = useCallback(async (id) => {

        setMutationLoading(true);
        setMutationError(null);

        try {

            const result = await scheduledJobService.delete(id);

            try {
                await refreshJobs();
            } catch (refreshError) {
                SCOPED_LOGGER.warn(
                    "Job deleted, but job list could not be refreshed",
                    refreshError
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Failed to delete scheduled job",
                error
            );

            throw error;

        } finally {
            setMutationLoading(false);
        }

    }, [scheduledJobService, refreshJobs, SCOPED_LOGGER]);

    // =========================================================================
    // Execution Queries
    // =========================================================================

    /**
     * Manually trigger a scheduled job.
     *
     * This requests immediate execution regardless of the job's
     * configured schedule. Whether disabled jobs can be manually
     * triggered is determined by the backend.
     *
     * @param {string} jobId
     * @returns {Promise<Object>} Created execution
     */
    const runJob = useCallback(async (jobId) => {

        if (!jobId) {
            throw new Error("A scheduled job ID is required");
        }

        setMutationLoading(true);
        setMutationError(null);

        try {

            SCOPED_LOGGER.debug(
                "Manually triggering scheduled job",
                { jobId }
            );

            const result = await scheduledJobService.runJob(jobId);

            try {
                await refreshExecutions();
            } catch (refreshError) {
                SCOPED_LOGGER.warn(
                    "Job triggered, but execution history could not be refreshed",
                    refreshError
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Failed to manually trigger scheduled job",
                error
            );

            throw error;

        } finally {
            setMutationLoading(false);
        }

    }, [scheduledJobService, refreshExecutions, SCOPED_LOGGER]);

    /**
     * Request cancellation of a running scheduled-job execution.
     *
     * This is a cancellation request, not a guarantee that the
     * underlying handler has already stopped.
     *
     * @param {string} executionId
     * @returns {Promise<Object>} Updated execution
     */
    const stopExecution = useCallback(async (executionId) => {

        if (!executionId) {
            throw new Error("An execution ID is required");
        }

        setMutationLoading(true);
        setMutationError(null);

        try {

            SCOPED_LOGGER.debug(
                "Requesting scheduled-job execution cancellation",
                { executionId }
            );

            const result = await scheduledJobService.stopExecution(
                executionId
            );

            try {
                await refreshExecutions();
            } catch (refreshError) {
                SCOPED_LOGGER.warn(
                    "Execution cancellation requested, but execution history could not be refreshed",
                    refreshError
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Failed to stop scheduled-job execution",
                error
            );

            throw error;

        } finally {
            setMutationLoading(false);
        }

    }, [scheduledJobService, refreshExecutions, SCOPED_LOGGER]);

    /**
     * Fetch execution history.
     */
    const refreshExecutions = useCallback(async (options = {}) => {

        const requestId = ++executionsRequestId.current;

        setExecutionsLoading(true);
        setExecutionsError(null);

        try {

            SCOPED_LOGGER.debug(
                "Fetching scheduled-job executions",
                { options }
            );

            const nextExecutions =
                await scheduledJobService.getAllExecutions(options);

            if (requestId === executionsRequestId.current) {
                setExecutions(nextExecutions);
            }

            return nextExecutions;

        } catch (error) {

            SCOPED_LOGGER.error(
                "Failed to fetch scheduled-job executions",
                error
            );

            if (requestId === executionsRequestId.current) {
                setExecutionsError(error);
            }

            throw error;

        } finally {

            if (requestId === executionsRequestId.current) {
                setExecutionsLoading(false);
            }
        }

    }, [scheduledJobService, SCOPED_LOGGER]);

    /**
     * Fetch an individual execution.
     */
    const getExecution = useCallback(async (id) => {

        SCOPED_LOGGER.debug("Fetching scheduled-job execution", { id });

        return scheduledJobService.getExecution(id);

    }, [scheduledJobService, SCOPED_LOGGER]);

    /**
     * Create an execution record.
     *
     * This does not necessarily trigger the scheduled job handler.
     */
    const createExecution = useCallback(async (data) => {

        setMutationLoading(true);
        setMutationError(null);

        try {

            const result = await scheduledJobService.createExecution(data);

            try {
                await refreshExecutions();
            } catch (refreshError) {
                SCOPED_LOGGER.warn(
                    "Execution created, but execution history could not be refreshed",
                    refreshError
                );
            }

            return result;

        } catch (error) {

            setMutationError(error);

            SCOPED_LOGGER.error(
                "Failed to create scheduled-job execution",
                error
            );

            throw error;

        } finally {
            setMutationLoading(false);
        }

    }, [scheduledJobService, refreshExecutions, SCOPED_LOGGER]);

    // =========================================================================
    // Initialization
    // =========================================================================

    useEffect(() => {

        if (!autoFetch) {
            return undefined;
        }

        let active = true;

        refreshJobs().catch(() => {
            // Error is exposed through jobsError.
        });

        refreshExecutions().catch(() => {
            // Error is exposed through executionsError.
        });

        return () => {

            active = false;

            // Invalidate outstanding requests.
            if (!active) {
                jobsRequestId.current += 1;
                executionsRequestId.current += 1;
            }
        };

    }, [autoFetch, refreshJobs, refreshExecutions]);

    // =========================================================================
    // Context Value
    // =========================================================================

    const value = useMemo(() => ({

        // Data
        jobs,
        executions,

        // Loading
        jobsLoading,
        executionsLoading,
        mutationLoading,

        loading:
            jobsLoading ||
            executionsLoading ||
            mutationLoading,

        // Errors
        jobsError,
        executionsError,
        mutationError,

        // Job queries
        getJob,
        refreshJobs,

        // Job mutations
        createJob,
        updateJob,
        setJobEnabled,
        deleteJob,

        // Execution queries
        getExecution,
        refreshExecutions,

        // Execution mutations
        createExecution,
        runJob,
        stopExecution,

    }), [
        jobs,
        executions,
        jobsLoading,
        executionsLoading,
        mutationLoading,
        jobsError,
        executionsError,
        mutationError,
        getJob,
        refreshJobs,
        createJob,
        updateJob,
        setJobEnabled,
        deleteJob,
        getExecution,
        refreshExecutions,
        createExecution,
        runJob,
        stopExecution,
    ]);

    // =========================================================================
    // Render
    // =========================================================================

    return (
        <ScheduledJobContext.Provider value={value}>
            {children}
        </ScheduledJobContext.Provider>
    );
}