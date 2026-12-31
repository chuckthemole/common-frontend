import logger from "../../logger";

import { getApi } from "../../api/client/api";
import {
    resolveEndpoint,
    extractArray,
    extractData
} from "../../utils/api-service-utils";

const SERVICE_NAME = "ScheduledJobService";
const PREFIX = "[ScheduledJobService]";

/**
 * Default scheduled-job endpoints.
 *
 * Supply endpoint URLs through ScheduledJobProvider.
 */
const DEFAULT_ENDPOINTS = Object.freeze({
    // Scheduled jobs
    listJobs: null,
    getJob: null,
    createJob: null,
    updateJob: null,
    setJobEnabled: null,
    deleteJob: null,

    // Scheduled-job executions
    listExecutions: null,
    getExecution: null,
    createExecution: null,
    runJob: null,
    stopExecution: null,
});

export class ScheduledJobService {

    constructor({
        endpoints = DEFAULT_ENDPOINTS,
        apiName = null,
    } = {}) {

        this.endpoints = endpoints;
        this.apiName = apiName;

        logger.debug(`${PREFIX} Initialized`, {
            apiName,
        });
    }

    /**
     * Resolve the configured API client.
     */
    getApi() {
        return getApi(this.apiName);
    }

    // =========================================================================
    // Scheduled Jobs
    // =========================================================================

    async getAll(options = {}) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.listJobs,
            { options },
            "listJobs",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Fetching scheduled jobs`, { url });

        const response = await api.get(url, { params: options });

        return extractArray(
            response,
            ["jobs", "items", "content"],
            SERVICE_NAME
        );
    }

    async getById(id) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.getJob,
            { id },
            "getJob",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Fetching single scheduled job`, { id, url });

        return extractData(await api.get(url));
    }

    async create(data) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.createJob,
            { data },
            "createJob",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Creating scheduled job`, { url });

        return extractData(await api.post(url, data));
    }

    /**
     * Update an existing scheduled job.
     *
     * @param {string} id
     * @param {Object} data
     * @returns {Promise<Object>}
     */
    async update(id, data) {

        logger.debug(`${PREFIX} Update requested`, {
            id,
            data,
            apiName: this.apiName,
            configuredEndpoint: this.endpoints.updateJob,
            configuredMethod: this.endpoints.updateMethod ?? "patch",
        });

        try {

            // Resolve the API client.
            const api = this.getApi();

            logger.debug(`${PREFIX} API client resolved for update`, {
                id,
                apiName: this.apiName,
            });

            // Resolve the endpoint.
            const url = resolveEndpoint(
                this.endpoints.updateJob,
                { id, data },
                "updateJob",
                SERVICE_NAME
            );

            const method = (
                this.endpoints.updateMethod ?? "patch"
            ).toLowerCase();

            logger.debug(`${PREFIX} Update endpoint resolved`, {
                id,
                url,
                method,
            });

            // Validate the configured HTTP method.
            if (!["patch", "put"].includes(method)) {
                throw new Error(
                    `Unsupported scheduled-job update method: ${method}`
                );
            }

            if (typeof api[method] !== "function") {
                throw new Error(
                    `API client does not support HTTP method: ${method}`
                );
            }

            logger.debug(`${PREFIX} Dispatching update request`, {
                id,
                url,
                method,
                payload: data,
            });

            // Dispatch the request.
            const response = await api[method](url, data);

            logger.debug(`${PREFIX} Update request succeeded`, {
                id,
                url,
                method,
                status: response?.status,
                statusText: response?.statusText,
                responseData: response?.data,
            });

            const result = extractData(response);

            logger.debug(`${PREFIX} Update response extracted`, {
                id,
                result,
            });

            return result;

        } catch (error) {

            // Extract useful HTTP-client details without logging request headers.
            const errorDetails = {
                id,
                message: error?.message,
                name: error?.name,
                code: error?.code,

                url: error?.config?.url,
                method: error?.config?.method,

                status: error?.response?.status,
                statusText: error?.response?.statusText,
                responseData: error?.response?.data,

                hasResponse: Boolean(error?.response),
                hasRequest: Boolean(error?.request),
            };

            logger.error(
                `${PREFIX} Scheduled-job update failed`,
                errorDetails
            );

            // Keep the original error so the provider and modal can handle it.
            throw error;
        }
    }

    /**
     * Enable or disable an existing scheduled job.
     *
     * @param {string} id
     * @param {boolean} enabled
     * @returns {Promise<Object>}
     */
    async setJobEnabled(id, enabled) {

        if (!id) {
            throw new Error(
                `${SERVICE_NAME}: Cannot update enabled state without a job ID.`
            );
        }

        if (typeof enabled !== "boolean") {
            throw new Error(
                `${SERVICE_NAME}: Enabled state must be a boolean.`
            );
        }

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.setJobEnabled,
            { id, enabled },
            "setJobEnabled",
            SERVICE_NAME
        );

        try {
            const response = await api.patch(url, null, {
                params: { enabled },
            });

            logger.debug(`${PREFIX} Scheduled job enabled state updated`, {
                id,
                enabled,
                status: response?.status,
                responseData: response?.data,
            });

            return extractData(response);

        } catch (error) {
            logger.error(
                `${PREFIX} Failed to update scheduled job enabled state`,
                {
                    id,
                    enabled,
                    url,
                    method: "patch",
                    message: error?.message,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                    hasResponse: Boolean(error?.response),
                }
            );

            throw error;
        }
    }

    // =========================================================================
    // Scheduled Job Executions
    // =========================================================================

    async getAllExecutions(options = {}) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.listExecutions,
            { options },
            "listExecutions",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Fetching scheduled-job executions`, {
            url,
        });

        const response = await api.get(url, { params: options });

        return extractArray(
            response,
            ["executions", "items", "content"],
            SERVICE_NAME
        );
    }

    async getExecution(id) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.getExecution,
            { id },
            "getExecution",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Fetching execution`, { id, url });

        return extractData(await api.get(url));
    }

    /**
     * Create an execution record.
     *
     * This does not necessarily trigger the scheduled job handler.
     */
    async createExecution(data) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.createExecution,
            { data },
            "createExecution",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Creating scheduled-job execution`, {
            url,
        });

        return extractData(await api.post(url, data));
    }

    /**
     * Manually trigger a scheduled job.
     *
     * Requests immediate execution of the specified job.
     *
     * @param {string} jobId
     * @returns {Promise<Object>} Created execution
     */
    async runJob(jobId) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.runJob,
            { jobId },
            "runJob",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Manually triggering scheduled job`, {
            jobId,
            url,
        });

        return extractData(await api.post(url));
    }

    /**
     * Request cancellation of a scheduled-job execution.
     *
     * @param {string} executionId
     * @returns {Promise<Object>} Updated execution
     */
    async stopExecution(executionId) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.stopExecution,
            { executionId },
            "stopExecution",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Requesting execution cancellation`, {
            executionId,
            url,
        });

        return extractData(await api.post(url));
    }
}