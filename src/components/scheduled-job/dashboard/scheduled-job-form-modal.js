
import React, { useEffect, useState } from "react";

import { RumpusModal } from "../../ui";

import logger from "../../../logger";

/**
 * -----------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------
 */

/**
 * Extract a readable message from an API or application error.
 */
const getErrorMessage = (
    error,
    fallback = "An unexpected error occurred."
) => {
    if (!error) return fallback;

    if (typeof error === "string") return error;

    const responseData = error.response?.data;

    if (typeof responseData === "string") {
        return responseData;
    }

    const message =
        responseData?.message ??
        responseData?.detail ??
        responseData?.error;

    if (typeof message === "string" && message.trim()) {
        return message;
    }

    return error.message || fallback;
};


/**
 * Create the initial form state from an existing job.
 *
 * When no job is supplied, return creation defaults.
 */
const getInitialFormState = (job = null) => ({
    jobKey: job?.jobKey ?? "",
    name: job?.name ?? "",
    description: job?.description ?? "",
    cronExpression: job?.cronExpression ?? "",
    timezone: job?.timezone ?? "UTC",
    enabled: job?.enabled ?? true,
    allowConcurrent: job?.allowConcurrent ?? false,
    properties: job?.properties ?? {},
});


/**
 * -----------------------------------------------------------------------------
 * ScheduledJobFormModal
 * -----------------------------------------------------------------------------
 *
 * Shared form for creating and editing scheduled job definitions.
 *
 * The parent owns:
 * - Modal visibility
 * - Selected job
 * - API operations
 *
 * This component owns:
 * - Form state
 * - Validation
 * - Submission state
 * - Form-level error handling
 *
 * @param {Object} props
 * @param {boolean} [props.isOpen]
 * @param {Object|null} [props.job]
 * @param {Function} [props.onRequestClose]
 * @param {Function} [props.onCreate]
 * @param {Function} [props.onUpdate]
 * @param {boolean} [props.mutationLoading]
 */
export default function ScheduledJobFormModal({
    isOpen = false,
    job = null,
    onRequestClose,
    onCreate,
    onUpdate,
    mutationLoading = false,
}) {

    /**
     * -------------------------------------------------------------------------
     * Derived State
     * -------------------------------------------------------------------------
     */

    const isEditing = Boolean(job?.id);


    /**
     * -------------------------------------------------------------------------
     * Form State
     * -------------------------------------------------------------------------
     */

    const [jobKey, setJobKey] = useState("");
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [cronExpression, setCronExpression] = useState("");
    const [timezone, setTimezone] = useState("UTC");
    const [enabled, setEnabled] = useState(true);
    const [allowConcurrent, setAllowConcurrent] = useState(false);

    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState("");

    const [propertiesText, setPropertiesText] = useState("{}");

    /**
     * -------------------------------------------------------------------------
     * Derived State
     * -------------------------------------------------------------------------
     */
    const isBusy = mutationLoading || submitting;

    /**
     * -------------------------------------------------------------------------
     * Initialize Form
     * -------------------------------------------------------------------------
     *
     * Reset whenever:
     * - The modal opens
     * - A different job is selected
     *
     * This supports reusing the same modal for multiple jobs.
     */

    useEffect(() => {

        if (!isOpen) return;

        const initialState = getInitialFormState(job);

        setJobKey(initialState.jobKey);
        setName(initialState.name);
        setDescription(initialState.description);
        setCronExpression(initialState.cronExpression);
        setTimezone(initialState.timezone);
        setEnabled(initialState.enabled);
        setPropertiesText(
            JSON.stringify(initialState.properties, null, 4)
        );
        setAllowConcurrent(initialState.allowConcurrent);

        setFormError("");
        setSubmitting(false);

        logger.debug(
            "[ScheduledJobFormModal] initialized",
            {
                mode: job?.id ? "EDIT" : "CREATE",
                jobId: job?.id,
                jobKey: job?.jobKey,
            }
        );

    }, [isOpen, job]);


    /**
     * -------------------------------------------------------------------------
     * Actions
     * -------------------------------------------------------------------------
     */

    /**
     * Close the modal.
     *
     * Prevent closing while a mutation is in progress.
     */
    const handleClose = () => {

        if (isBusy) {
            return;
        }

        setFormError("");

        onRequestClose?.();
    };


    /**
     * Validate and submit the form.
     *
     * Routes to onCreate or onUpdate based on the selected job.
     */
    const handleSubmit = async (event) => {

        event.preventDefault();

        setFormError("");

        const normalizedJobKey = jobKey.trim();
        const normalizedName = name.trim();
        const normalizedDescription = description.trim();
        const normalizedCron = cronExpression.trim();
        const normalizedTimezone = timezone.trim();

        // ---------------------------------------------------------------------
        // Validation
        // ---------------------------------------------------------------------

        if (!normalizedJobKey) {
            setFormError("A job handler key is required.");
            return;
        }

        if (!normalizedName) {
            setFormError("A job name is required.");
            return;
        }

        if (!normalizedCron) {
            setFormError("A cron expression is required.");
            return;
        }

        if (!normalizedTimezone) {
            setFormError("A timezone is required.");
            return;
        }

        if (isEditing && !job?.id) {
            setFormError(
                "Cannot update scheduled job: job ID is missing."
            );
            return;
        }

        // ---------------------------------------------------------------------
        // Parse properties
        // ---------------------------------------------------------------------

        let properties;

        try {
            properties = JSON.parse(propertiesText || "{}");

            if (
                properties === null ||
                Array.isArray(properties) ||
                typeof properties !== "object"
            ) {
                throw new Error(
                    "Properties must be a valid JSON object."
                );
            }

        } catch (error) {
            setFormError(
                `Invalid properties JSON: ${error.message}`
            );
            return;
        }

        // ---------------------------------------------------------------------
        // Request Payload
        // ---------------------------------------------------------------------

        const payload = {
            name: normalizedName,
            description: normalizedDescription,
            scheduleType: "CRON",
            cronExpression: normalizedCron,
            timezone: normalizedTimezone,
            enabled,
            properties,
        };

        // jobKey is required when creating a scheduled job.
        // It is immutable and therefore omitted from updates.
        if (!isEditing) {
            payload.jobKey = normalizedJobKey;
        }

        logger.debug(
            "[ScheduledJobFormModal] submitting scheduled job",
            {
                mode: isEditing ? "EDIT" : "CREATE",
                jobId: job?.id,
                jobKey: payload.jobKey,
                enabled: payload.enabled,
                allowConcurrent: payload.allowConcurrent,
            }
        );

        // ---------------------------------------------------------------------
        // Submit
        // ---------------------------------------------------------------------

        try {

            setSubmitting(true);

            if (isEditing) {

                if (typeof onUpdate !== "function") {
                    throw new Error(
                        "Scheduled job update handler is unavailable."
                    );
                }

                await onUpdate(job.id, payload);

                logger.info(
                    "[ScheduledJobFormModal] scheduled job updated",
                    {
                        id: job.id,
                        jobKey: payload.jobKey,
                    }
                );

            } else {

                if (typeof onCreate !== "function") {
                    throw new Error(
                        "Scheduled job creation handler is unavailable."
                    );
                }

                await onCreate(payload);

                logger.info(
                    "[ScheduledJobFormModal] scheduled job created",
                    {
                        jobKey: payload.jobKey,
                    }
                );

            }

            onRequestClose?.();

        } catch (error) {

            logger.error(
                "[ScheduledJobFormModal] failed to submit scheduled job",
                {
                    mode: isEditing ? "EDIT" : "CREATE",
                    jobId: job?.id,
                    jobKey: payload.jobKey,
                    error,
                }
            );

            setFormError(
                getErrorMessage(
                    error,
                    isEditing
                        ? "Failed to update scheduled job."
                        : "Failed to create scheduled job."
                )
            );

        } finally {

            setSubmitting(false);

        }
    };


    /**
     * -------------------------------------------------------------------------
     * Render
     * -------------------------------------------------------------------------
     */

    return (

        <RumpusModal
            isOpen={isOpen}
            onRequestClose={handleClose}
            title={
                isEditing
                    ? "Edit Scheduled Job"
                    : "Create Scheduled Job"
            }
            draggable
            maxWidth="600px"
        >

            <form onSubmit={handleSubmit}>

                {/* =============================================================
                    JOB HANDLER KEY
                ============================================================= */}

                <div className="field">

                    <label
                        className="label"
                        htmlFor="scheduled-job-key"
                    >
                        Job Handler Key
                    </label>

                    <div className="control">

                        <input
                            id="scheduled-job-key"
                            className="input"
                            type="text"
                            value={jobKey}
                            onChange={(event) =>
                                setJobKey(event.target.value)
                            }
                            placeholder="example-job-handler"
                            maxLength={150}
                            disabled={isBusy || isEditing}
                            autoFocus
                        />

                    </div>

                    <p className="help">
                        {isEditing
                            ? "The handler key cannot be changed after creation."
                            : "Must match a registered backend scheduled-job handler."
                        }
                    </p>

                </div>


                {/* =============================================================
                    NAME
                ============================================================= */}

                <div className="field">

                    <label
                        className="label"
                        htmlFor="scheduled-job-name"
                    >
                        Name
                    </label>

                    <div className="control">

                        <input
                            id="scheduled-job-name"
                            className="input"
                            type="text"
                            value={name}
                            onChange={(event) =>
                                setName(event.target.value)
                            }
                            placeholder="Daily Data Cleanup"
                            maxLength={150}
                            disabled={isBusy}
                        />

                    </div>

                </div>


                {/* =============================================================
                    DESCRIPTION
                ============================================================= */}

                <div className="field">

                    <label
                        className="label"
                        htmlFor="scheduled-job-description"
                    >
                        Description
                    </label>

                    <div className="control">

                        <textarea
                            id="scheduled-job-description"
                            className="textarea"
                            value={description}
                            onChange={(event) =>
                                setDescription(event.target.value)
                            }
                            placeholder="Describe what this job does..."
                            rows={2}
                            maxLength={1000}
                            disabled={isBusy}
                        />

                    </div>

                </div>


                {/* =============================================================
                    CRON EXPRESSION
                ============================================================= */}

                <div className="field">

                    <label
                        className="label"
                        htmlFor="scheduled-job-cron"
                    >
                        Cron Expression
                    </label>

                    <div className="control">

                        <input
                            id="scheduled-job-cron"
                            className="input"
                            type="text"
                            value={cronExpression}
                            onChange={(event) =>
                                setCronExpression(event.target.value)
                            }
                            placeholder="0 0 2 * * *"
                            maxLength={100}
                            disabled={isBusy}
                        />

                    </div>

                    <p className="help">
                        Uses the backend Spring cron expression format.
                        For example, 0 0 2 * * * runs daily at 2:00 AM.
                    </p>

                </div>


                {/* =============================================================
                    TIMEZONE
                ============================================================= */}

                <div className="field">

                    <label
                        className="label"
                        htmlFor="scheduled-job-timezone"
                    >
                        Timezone
                    </label>

                    <div className="control">

                        <input
                            id="scheduled-job-timezone"
                            className="input"
                            type="text"
                            value={timezone}
                            onChange={(event) =>
                                setTimezone(event.target.value)
                            }
                            placeholder="UTC"
                            maxLength={100}
                            disabled={isBusy}
                        />

                    </div>

                    <p className="help">
                        Use a valid Java timezone identifier, such as
                        America/New_York or UTC.
                    </p>

                </div>

                {/* =============================================================
                    PROPERTIES
                ============================================================= */}

                <div className="field">

                    <label
                        className="label"
                        htmlFor="scheduled-job-properties"
                    >
                        Job Properties
                    </label>

                    <div className="control">

                        <textarea
                            id="scheduled-job-properties"
                            className="textarea"
                            value={propertiesText}
                            onChange={(event) =>
                                setPropertiesText(event.target.value)
                            }
                            placeholder={`{
                                "test": true,
                                "source": "postman"
                            }`}
                            rows={6}
                            disabled={isBusy}
                            style={{
                                fontFamily: "monospace",
                                fontSize: "0.9rem",
                            }}
                        />

                    </div>

                    <p className="help">
                        JSON configuration passed to the scheduled job handler.
                    </p>

                </div>


                {/* =============================================================
                    OPTIONS
                ============================================================= */}

                <div className="field">

                    <label className="checkbox">

                        <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(event) =>
                                setEnabled(event.target.checked)
                            }
                            disabled={isBusy}
                        />

                        {" "}Enable job

                    </label>

                </div>


                <div className="field">

                    <label className="checkbox">

                        <input
                            type="checkbox"
                            checked={allowConcurrent}
                            onChange={(event) =>
                                setAllowConcurrent(event.target.checked)
                            }
                            disabled={isBusy}
                        />

                        {" "}Allow concurrent executions

                    </label>

                    <p className="help">
                        When unchecked, another execution should not start
                        while this job is already running.
                    </p>

                </div>


                {/* =============================================================
                    ERROR
                ============================================================= */}

                {formError && (

                    <div
                        className="notification is-danger is-light"
                        role="alert"
                    >
                        {formError}
                    </div>

                )}


                {/* =============================================================
                    ACTIONS
                ============================================================= */}

                <div className="field is-grouped is-justify-content-flex-end">

                    <div className="control">

                        <button
                            type="button"
                            className="button is-light"
                            onClick={handleClose}
                            disabled={isBusy}
                        >
                            Cancel
                        </button>

                    </div>


                    <div className="control">

                        <button
                            type="submit"
                            className="button is-primary"
                            disabled={
                                isBusy ||
                                !jobKey.trim() ||
                                !name.trim() ||
                                !cronExpression.trim() ||
                                !timezone.trim()
                            }
                        >

                            {isBusy
                                ? isEditing
                                    ? "Saving..."
                                    : "Creating..."
                                : isEditing
                                    ? "Save Changes"
                                    : "Create Job"
                            }

                        </button>

                    </div>

                </div>

            </form>

        </RumpusModal>
    );
}
