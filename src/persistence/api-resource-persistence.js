
import logger from "../logger";
import { getApi, getNamedApi } from "../api/client/api";

/**
 * Creates a generic API-backed resource persistence implementation.
 *
 * This adapter translates the ResourcePersistence contract into HTTP
 * requests using the configured API client.
 *
 * The implementation is intentionally independent of resource-specific
 * models, allowing it to be reused across different resource types.
 *
 * Required endpoints:
 * {
 *     create: "/api/resources",
 *     getAll: "/api/resources",
 *     getById: "/api/resources/:id",
 *     update: "/api/resources/:id",
 *     remove: "/api/resources/:id"
 * }
 *
 * Optional endpoints:
 * {
 *     clear: "/api/resources"
 * }
 *
 * Endpoint values may be strings. Resource-specific IDs are substituted
 * using the ":id" placeholder.
 *
 * Return conventions:
 * - create: Returns the created resource.
 * - getAll: Always returns a ResourcePage.
 * - getById: Returns the resource or null when not found.
 * - update: Returns the updated resource or null when not found.
 * - remove: Returns true when removed, false when not found.
 * - clear: Returns true when successfully cleared.
 *
 * Errors other than expected not-found responses are logged and rethrown.
 *
 * @param {Object} endpoints
 * @param {string|null} apiName
 *
 * @returns {ResourcePersistence}
 */
export const ApiResourcePersistence = (
    endpoints = {},
    apiName = null
) => {

    const PREFIX = "[ApiResourcePersistence]";

    /*
     * Resolve the API client.
     *
     * Named clients allow resources to communicate with different
     * backend services while retaining the same persistence contract.
     */
    const api = apiName
        ? getNamedApi(apiName)
        : getApi();

    /*
     * Extract endpoint configuration.
     */
    const {
        create,
        getAll,
        getById,
        update,
        remove,
        clear
    } = endpoints;

    /*
     * Validate required endpoint configuration immediately.
     *
     * Failing during construction is preferable to discovering a
     * missing endpoint after a resource operation has been initiated.
     */
    const requiredEndpoints = {
        create,
        getAll,
        getById,
        update,
        remove
    };

    logger.debug(`${PREFIX} Validating required endpoints`, {
        endpoints: Object.fromEntries(
            Object.entries(requiredEndpoints).map(([name, endpoint]) => [
                name,
                {
                    value: endpoint,
                    type: typeof endpoint,
                    valid: typeof endpoint === "string" && endpoint.trim().length > 0
                }
            ])
        )
    });

    for (const [name, endpoint] of Object.entries(requiredEndpoints)) {

        const valid =
            typeof endpoint === "string" &&
            endpoint.trim().length > 0;

        logger.debug(`${PREFIX} Validating endpoint "${name}"`, {
            value: endpoint,
            type: typeof endpoint,
            valid
        });

        if (!valid) {

            logger.error(`${PREFIX} Invalid required endpoint`, {
                name,
                value: endpoint,
                type: typeof endpoint
            });

            throw new Error(
                `${PREFIX} Missing or invalid required endpoint: ${name}`
            );
        }
    }

    logger.debug(`${PREFIX} All required endpoints validated successfully`);

    /*
     * Validate the optional clear endpoint when supplied.
     */
    if (
        clear !== undefined &&
        clear !== null &&
        (
            typeof clear !== "string" ||
            !clear.trim()
        )
    ) {
        throw new Error(
            `${PREFIX} Invalid clear endpoint configuration`
        );
    }

    /*
     * Determine whether an error represents a resource that does
     * not exist.
     *
     * Only HTTP 404 is treated as a normal not-found condition.
     * Other errors must propagate to the caller.
     *
     * @param {Error} err
     * @returns {boolean}
     */
    const isNotFound = (err) =>
        err?.response?.status === 404;

    /*
     * Resolve a resource endpoint, optionally substituting an ID.
     *
     * Supports both resource-oriented endpoints containing an ":id"
     * placeholder and singleton endpoints that do not require an ID.
     *
     * Examples:
     *
     * 1. Resource endpoint:
     *    resolveId("/api/users/:id", "123")
     *    => "/api/users/123"
     *
     * 2. Singleton endpoint:
     *    resolveId("/api/user/me")
     *    => "/api/user/me"
     *
     * 3. Singleton endpoint with an unused ID:
     *    resolveId("/api/user/me", "123")
     *    => "/api/user/me"
     *
     * IDs are URL-encoded to prevent reserved URL characters from
     * interfering with the endpoint path.
     *
     * If an endpoint contains ":id", a valid ID must be provided.
     *
     * @param {string} endpoint
     * @param {string|number|null} [id]
     * @returns {string}
     * @throws {Error} If the endpoint is invalid or a required ID is missing.
     */
    const resolveId = (endpoint, id = null) => {

        if (
            typeof endpoint !== "string" ||
            !endpoint.trim()
        ) {
            throw new Error(
                `${PREFIX} Invalid resource endpoint`
            );
        }

        /*
         * Endpoints without an ID placeholder represent singleton
         * resources and can be used without supplying an ID.
         */
        if (!endpoint.includes(":id")) {
            return endpoint;
        }

        /*
         * Resource endpoints containing ":id" require a valid ID.
         */
        if (
            id === undefined ||
            id === null ||
            String(id).trim() === ""
        ) {
            throw new Error(
                `${PREFIX} Resource ID is required for endpoint: ${endpoint}`
            );
        }

        /*
         * Substitute the ID after URL encoding it.
         */
        return endpoint.replace(
            ":id",
            encodeURIComponent(String(id))
        );
    };

    /*
     * Normalize API collection responses into the ResourcePage
     * contract.
     *
     * Supported API response formats:
     *
     * 1. A plain array:
     *    [{ id: "1" }, { id: "2" }]
     *
     * 2. A paginated response:
     *    {
     *        items: [],
     *        total: 100,
     *        page: 0,
     *        size: 20,
     *        totalPages: 5
     *    }
     *
     * This keeps API-specific response differences isolated from
     * resource consumers.
     *
     * IMPORTANT:
     * The property names below should match your canonical
     * ResourcePage definition.
     *
     * @param {Object|Array} data
     * @param {ResourceQueryOptions} options
     * @returns {ResourcePage}
     */
    const normalizePage = (data, options = {}) => {

        /*
         * Normalize unpaginated array responses.
         */
        if (Array.isArray(data)) {

            return {
                items: data,
                total: data.length,
                page: options.page ?? 0,
                size: data.length,
                totalPages: data.length > 0 ? 1 : 0
            };
        }

        /*
        * Reject unexpected response shapes rather than silently
        * presenting malformed data as an empty collection.
        */
        if (!data) {
            logger.error(`${PREFIX} API returned an empty response`);
            throw new Error(`${PREFIX} API returned an empty response`);
        }

        if (typeof data !== "object") {
            logger.error(
                `${PREFIX} API returned an invalid response type: ${typeof data}`
            );
            throw new Error(`${PREFIX} API response must be an object`);
        }

        logger.debug(data);
        if (!Array.isArray(data.content) && !Array.isArray(data.items)) {
            logger.error(
                `${PREFIX} API response is missing a valid items array`,
                data
            );
            throw new Error(`${PREFIX} Invalid ResourcePage response from API`);
        }

        const items = data.content ?? data.items ?? [];

        const total = data.total ?? items.length;

        const page = data.page ?? options.page ?? 0;

        const size = data.size ?? items.length;

        /*
         * Derive totalPages when the backend does not provide it.
         *
         * An empty collection has zero pages.
         */
        const totalPages = data.totalPages ??
            (size > 0
                ? Math.ceil(total / size)
                : 0);

        /*
         * Validate pagination metadata.
         */
        if (
            !Number.isFinite(total) ||
            total < 0 ||
            !Number.isInteger(total) ||
            !Number.isFinite(page) ||
            page < 0 ||
            !Number.isInteger(page) ||
            !Number.isFinite(size) ||
            size < 0 ||
            !Number.isInteger(size) ||
            !Number.isFinite(totalPages) ||
            totalPages < 0 ||
            !Number.isInteger(totalPages)
        ) {
            throw new Error(
                `${PREFIX} Invalid pagination metadata returned by API`
            );
        }

        return {
            ...data,
            items,
            total,
            page,
            size,
            totalPages
        };
    };

    /*
     * Log an unexpected operation failure.
     *
     * Logging is centralized to keep individual methods concise
     * and ensure consistent diagnostic messages.
     *
     * @param {string} operation
     * @param {Error} err
     */
    const logError = (operation, err) => {
        logger.error(
            `${PREFIX} ${operation} failed`,
            err
        );
    };

    /*
     * Return the ResourcePersistence implementation.
     */
    return {

        /**
         * Create a resource.
         *
         * @param {Object} data
         * @returns {Promise<Object>}
         */
        async create(data) {

            try {

                const response = await api.post(
                    create,
                    data
                );

                return response.data;

            } catch (err) {

                logError("create", err);
                throw err;
            }
        },

        /**
         * Retrieve a collection of resources.
         *
         * Query options are passed to the backend as query parameters.
         *
         * The returned collection is normalized to ResourcePage,
         * regardless of whether the backend returns a plain array
         * or a paginated response.
         *
         * @param {ResourceQueryOptions} options
         * @returns {Promise<ResourcePage>}
         */
        async getAll(options = {}) {

            try {

                const response = await api.get(
                    getAll,
                    {
                        params: options
                    }
                );

                return normalizePage(
                    response.data,
                    options
                );

            } catch (err) {

                logError("getAll", err);
                throw err;
            }
        },

        /**
         * Retrieve a resource by ID.
         *
         * A 404 response is treated as a normal not-found result.
         * All other failures are propagated.
         *
         * @param {string} id
         * @returns {Promise<Object|null>}
         */
        async getById(id) {

            try {

                const response = await api.get(
                    resolveId(getById, id)
                );

                return response.data;

            } catch (err) {

                if (isNotFound(err)) {
                    return null;
                }

                logError("getById", err);
                throw err;
            }
        },

        /**
         * Update an existing resource.
         *
         * PATCH is used to support partial resource updates.
         *
         * A 404 response returns null.
         *
         * @param {string} id
         * @param {Object} data
         * @returns {Promise<Object|null>}
         */
        async update(id, data) {

            try {

                const response = await api.patch(
                    resolveId(update, id),
                    data
                );

                return response.data;

            } catch (err) {

                if (isNotFound(err)) {
                    return null;
                }

                logError("update", err);
                throw err;
            }
        },

        /**
         * Remove a resource by ID.
         *
         * A 404 response returns false because the resource
         * did not exist.
         *
         * @param {string} id
         * @returns {Promise<boolean>}
         */
        async remove(id) {

            try {

                await api.delete(
                    resolveId(remove, id)
                );

                return true;

            } catch (err) {

                if (isNotFound(err)) {
                    return false;
                }

                logError("remove", err);
                throw err;
            }
        },

        /*
         * Expose clear only when an endpoint is configured.
         *
         * This preserves the optional-capability semantics of
         * ResourcePersistence.
         */
        ...(clear ? {

            /**
             * Remove all resources managed by this persistence instance.
             *
             * This is a potentially destructive operation and should
             * only be configured when the backend explicitly supports it.
             *
             * @returns {Promise<boolean>}
             */
            async clear() {

                try {

                    await api.delete(clear);

                    return true;

                } catch (err) {

                    logError("clear", err);
                    throw err;
                }
            }

        } : {})
    };
};
