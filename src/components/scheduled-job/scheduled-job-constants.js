/**
 * Scheduled job execution statuses.
 *
 * Keep these values aligned with the backend
 * ScheduledJobExecution.Status enum.
 */
export const ExecutionStatus = Object.freeze({
    RUNNING: "RUNNING",
    SUCCESS: "SUCCESS",
    FAILED: "FAILED",
    SKIPPED: "SKIPPED",
    CANCEL_REQUESTED: "CANCEL_REQUESTED",
    CANCELLED: "CANCELLED",
});