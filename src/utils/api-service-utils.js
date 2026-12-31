/**
 * Shared utilities for API services.
 */

/**
 * Resolve an API endpoint using supplied parameters.
 *
 * Supports:
 * - Static strings: "/api/jobs"
 * - String templates: "/api/jobs/:id"
 * - Function endpoints: ({ id }) => `/api/jobs/${id}`
 *
 * @param {string|Function} endpoint
 * @param {Object} params
 * @param {string} endpointName
 * @param {string} serviceName
 * @returns {string}
 */
export function resolveEndpoint(
    endpoint,
    params = {},
    endpointName = "unknown",
    serviceName = "ApiService"
) {
    let url = null;

    if (typeof endpoint === "function") {
        url = endpoint(params);

    } else if (typeof endpoint === "string") {
        url = endpoint;

        // Replace URL path parameters such as :id and :jobId.
        url = url.replace(
            /:([a-zA-Z0-9_]+)/g,
            (match, key) => {
                const value = params[key];

                if (value === undefined || value === null) {
                    throw new Error(
                        `[${serviceName}] Missing parameter "${key}" for endpoint "${endpointName}".`
                    );
                }

                return encodeURIComponent(String(value));
            }
        );
    }

    if (typeof url === "string" && url.trim()) {
        return url;
    }

    throw new Error(
        `[${serviceName}] Endpoint "${endpointName}" is not configured or returned an invalid URL.`
    );
}

/**
 * Extract a collection from an API response.
 *
 * Supports:
 * - Direct arrays.
 * - Axios responses containing arrays.
 * - Objects containing named collection properties.
 *
 * @param {*} response
 * @param {string[]} keys
 * @param {string} serviceName
 * @returns {Array}
 */
export function extractArray(
    response,
    keys = [],
    serviceName = "ApiService"
) {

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
        `[${serviceName}] Expected an array response.`
    );
}

/**
 * Unwrap an Axios response.
 *
 * Returns response.data when available, otherwise the original response.
 *
 * @param {*} response
 * @returns {*}
 */
export function extractData(response) {
    return response?.data ?? response;
}