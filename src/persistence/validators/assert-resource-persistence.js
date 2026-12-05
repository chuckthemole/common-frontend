const REQUIRED_METHODS = [
    "create",
    "getAll",
    "getById",
    "update",
    "remove",
];

/**
 * Validates a ResourcePersistence implementation.
 *
 * @param {ResourcePersistence} persistence
 * @throws {TypeError} When required methods are missing.
 * @returns {ResourcePersistence} The validated persistence instance.
 */
export const assertResourcePersistence = (persistence) => {
    if (!persistence || typeof persistence !== "object") {
        throw new TypeError(
            "[ResourcePersistence] A persistence implementation is required."
        );
    }

    const missingMethods = REQUIRED_METHODS.filter(
        (method) => typeof persistence[method] !== "function"
    );

    if (missingMethods.length > 0) {
        throw new TypeError(
            `[ResourcePersistence] Missing required methods: ${missingMethods.join(", ")}`
        );
    }

    if (
        persistence.clear !== undefined &&
        typeof persistence.clear !== "function"
    ) {
        throw new TypeError(
            "[ResourcePersistence] clear must be a function when provided."
        );
    }

    return persistence;
};
