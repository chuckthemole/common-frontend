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
    getExecutionStatistics: null,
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
     * Delete an existing scheduled job.
     *
     * @param {string} id
     * @returns {Promise<*>}
     */
    async delete(id) {

        if (!id) {
            throw new Error(
                `${SERVICE_NAME}: Cannot delete a scheduled job without an ID.`
            );
        }

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.deleteJob,
            { id },
            "deleteJob",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Deleting scheduled job`, {
            id,
            url,
        });

        try {

            const response = await api.delete(url);

            logger.debug(`${PREFIX} Scheduled job deleted`, {
                id,
                url,
                status: response?.status,
            });

            // A successful DELETE may return HTTP 204 with no response body.
            return extractData(response) ?? null;

        } catch (error) {

            logger.error(
                `${PREFIX} Failed to delete scheduled job`,
                {
                    id,
                    url,
                    message: error?.message,
                    status: error?.response?.status,
                    responseData: error?.response?.data,
                }
            );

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


    /**
     * Retrieve a paginated list of scheduled-job executions.
     *
     * Supports optional server-side filtering and sorting.
     *
     * @param {Object} options
     * @param {number} options.page Zero-indexed page number.
     * @param {number} options.size Number of records per page.
     * @param {string} options.status Optional execution status filter.
     * @param {string|string[]} options.sort Optional Spring Data sort.
     *
     * @returns {Promise<Object>} Spring Data Page response.
     */
    async getAllExecutions(options = {}) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.listExecutions,
            { options },
            "listExecutions",
            SERVICE_NAME
        );

        // Remove undefined values so Axios only sends configured parameters.
        const params = Object.fromEntries(
            Object.entries(options).filter(
                ([, value]) => value !== undefined && value !== null && value !== ""
            )
        );

        logger.debug(`${PREFIX} Fetching scheduled-job executions`, {
            url,
            params,
        });

        try {

            const response = await api.get(url, { params });

            // Spring Data Page responses must retain their pagination metadata.
            const data = extractData(response);

            if (!data || !Array.isArray(data.content)) {
                throw new Error(
                    `${SERVICE_NAME}: Expected a paginated execution response with a content array.`
                );
            }

            const result = {
                content: data.content,
                totalElements: data.totalElements ?? 0,
                totalPages: data.totalPages ?? 0,
                number: data.number ?? 0,
                size: data.size ?? params.size ?? 15,
                first: data.first ?? true,
                last: data.last ?? true,
                empty: data.empty ?? data.content.length === 0,
            };

            logger.debug(`${PREFIX} Execution page retrieved`, {
                returned: result.content.length,
                totalElements: result.totalElements,
                totalPages: result.totalPages,
                page: result.number,
                size: result.size,
            });

            return result;

        } catch (error) {

            logger.error(`${PREFIX} Failed to fetch scheduled-job executions`, {
                url,
                params,
                message: error?.message,
                status: error?.response?.status,
                responseData: error?.response?.data,
            });

            throw error;
        }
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

    async getExecutionStatistics() {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.getExecutionStatistics,
            {},
            "getExecutionStatistics",
            SERVICE_NAME
        );

        logger.debug(`${PREFIX} Fetching execution statistics`, {
            url,
        });

        const response = await api.get(url);

        return extractData(response);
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