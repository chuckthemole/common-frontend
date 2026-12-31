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
 * @param {string} status execution status
 * @returns {{ label: string, className: string }}
 */
export function getExecutionStatusStyle(status) {

    const normalizedStatus = String(status ?? "").toUpperCase();

    switch (normalizedStatus) {

        case ExecutionStatus.RUNNING:
            return {
                label: "Running",
                className: "is-info",
            };

        case ExecutionStatus.SUCCESS:
            return {
                label: "Successful",
                className: "is-success",
            };

        case ExecutionStatus.FAILED:
            return {
                label: "Failed",
                className: "is-danger",
            };

        case ExecutionStatus.SKIPPED:
            return {
                label: "Skipped",
                className: "is-light",
            };

        case ExecutionStatus.CANCEL_REQUESTED:
            return {
                label: "Cancelling",
                className: "is-warning",
            };

        case ExecutionStatus.CANCELLED:
            return {
                label: "Cancelled",
                className: "is-dark",
            };

        default:
            return {
                label: normalizedStatus || "Unknown",
                className: "is-light",
            };
    }
}