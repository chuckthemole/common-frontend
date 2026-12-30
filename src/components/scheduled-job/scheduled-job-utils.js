import { ExecutionStatus } from "./scheduled-job-constants";

/**
 * Resolve a human-readable job label.
 *
 * @param {Object} job
 * @returns {string}
 */
export const getJobLabel = (job) => {
    return (
        job.displayName ||
        job.name ||
        job.jobKey ||
        "Unnamed scheduled job"
    );
};

/**
 * Resolve an execution's associated job.
 *
 * @param {Object} execution
 * @param {Array} jobs
 * @returns {Object|null}
 */
export const getExecutionJob = (execution, jobs) => {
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
 * @returns {{className: string, label: string}}
 */
export const getExecutionStatusStyle = (status) => {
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