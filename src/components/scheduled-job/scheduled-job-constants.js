/**
 * Scheduled job execution statuses.
 *
 * Keep these values aligned with the backend ExecutionStatus enum.
 */
export const ExecutionStatus = Object.freeze({
    RUNNING: "RUNNING",
    SUCCESS: "SUCCESS",
    FAILED: "FAILED",
    SKIPPED: "SKIPPED",
});