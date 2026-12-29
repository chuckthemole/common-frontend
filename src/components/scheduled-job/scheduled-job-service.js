import logger from "../../logger";

import { getApi } from "../../api/client/api";

const PREFIX = "[ScheduledJobService]";

/**
 * Default scheduled-job endpoints.
 *
 * Supply endpoint URLs through ScheduledJobProvider.
 */
const DEFAULT_ENDPOINTS = Object.freeze({
    listJobs: null,
    getJob: null,
    createJob: null,
    updateJob: null,
    setJobEnabled: null,
    deleteJob: null,

    listExecutions: null,
    getExecution: null,
    createExecution: null,
});

/**
 * Resolve an endpoint URL.
 *
 * Endpoint values can be static strings or functions receiving
 * the operation's parameters.
 */
function resolveEndpoint(endpoint, params, endpointName) {

    if (typeof endpoint === "function") {
        const url = endpoint(params);

        if (typeof url === "string" && url.trim()) {
            return url;
        }
    } else if (
        typeof endpoint === "string" &&
        endpoint.trim()
    ) {
        return endpoint;
    }

    throw new Error(
        `${PREFIX} Endpoint "${endpointName}" is not configured.`
    );
}

/**
 * Extract a collection from an API response.
 */
function extractArray(response, keys = []) {

    const value = response?.data ?? response;

    if (Array.isArray(value)) {
        return value;
    }

    if (value && typeof value === "object") {

        for (const key of keys) {
            if (Array.isArray(value[key])) {
                return value[key];
            }
        }
    }

    throw new Error(
        `${PREFIX} Expected an array response.`
    );
}

/**
 * Unwrap an Axios response.
 */
function extractData(response) {
    return response?.data ?? response;
}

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
            "listJobs"
        );

        logger.debug(`${PREFIX} Fetching scheduled jobs`, { url });

        const response = await api.get(url, { params: options });

        return extractArray(
            response,
            ["jobs", "items", "content"]
        );
    }

    async getById(id) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.getJob,
            { id },
            "getJob"
        );

        logger.debug(`${PREFIX} Fetching scheduled job`, { id, url });

        return extractData(await api.get(url));
    }

    async create(data) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.createJob,
            { data },
            "createJob"
        );

        logger.debug(`${PREFIX} Creating scheduled job`, { url });

        return extractData(await api.post(url, data));
    }

    async update(id, data) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.updateJob,
            { id, data },
            "updateJob"
        );

        logger.debug(`${PREFIX} Updating scheduled job`, { id, url });

        return extractData(await api.put(url, data));
    }

    async setEnabled(id, enabled) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.setJobEnabled,
            { id, enabled },
            "setJobEnabled"
        );

        logger.debug(`${PREFIX} Changing scheduled-job enabled state`, {
            id,
            enabled,
            url,
        });

        return extractData(await api.patch(url, { enabled }));
    }

    async delete(id) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.deleteJob,
            { id },
            "deleteJob"
        );

        logger.debug(`${PREFIX} Deleting scheduled job`, { id, url });

        return extractData(await api.delete(url));
    }

    // =========================================================================
    // Scheduled Job Executions
    // =========================================================================

    async getAllExecutions(options = {}) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.listExecutions,
            { options },
            "listExecutions"
        );

        logger.debug(`${PREFIX} Fetching scheduled-job executions`, {
            url,
        });

        const response = await api.get(url, { params: options });

        return extractArray(
            response,
            ["executions", "items", "content"]
        );
    }

    async getExecution(id) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.getExecution,
            { id },
            "getExecution"
        );

        logger.debug(`${PREFIX} Fetching execution`, { id, url });

        return extractData(await api.get(url));
    }

    async createExecution(data) {

        const api = this.getApi();

        const url = resolveEndpoint(
            this.endpoints.createExecution,
            { data },
            "createExecution"
        );

        logger.debug(`${PREFIX} Creating scheduled-job execution`, {
            url,
        });

        return extractData(await api.post(url, data));
    }
}