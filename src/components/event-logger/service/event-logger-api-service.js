
import logger from "../../../logger";
import { ApiResourcePersistence } from '../../../persistence/api-resource-persistence';

const PREFIX = "[EventLoggerApiService]";

/**
 * EventLoggerApiService
 *
 * Event-specific service for managing persisted event logs.
 *
 * This service translates event-log operations into the generic
 * ResourcePersistence contract. It deliberately contains no HTTP
 * implementation details.
 *
 * ApiResourcePersistence is responsible for:
 * - Executing API requests.
 * - Normalizing collection responses into ResourcePage.
 * - Handling expected 404 responses.
 * - Logging and propagating unexpected persistence errors.
 *
 * Required endpoint configuration:
 *
 * {
 *     createEvent: "/api/events",
 *     getAllEvents: "/api/events",
 *     getEvent: "/api/events/:id",
 *     updateEvent: "/api/events/:id",
 *     deleteEvent: "/api/events/:id"
 * }
 *
 * @param {Object} config
 * @param {Object} config.endpoints
 * @param {string|null} [config.apiName]
 */
export class EventLoggerApiService {

    /**
     * Initialize the event-log persistence service.
     *
     * @param {Object} config
     * @param {Object} config.endpoints
     * @param {string|null} [config.apiName]
     */
    constructor({
        endpoints = {},
        apiName = null
    } = {}) {

        logger.debug(`${PREFIX} Initializing service`, {
            apiName
        });

        /*
         * Translate event-specific endpoint names into the
         * standardized ResourcePersistence endpoint configuration.
         */
        const persistenceEndpoints = {
            create: endpoints.createEvent,
            getAll: endpoints.getAllEvents,
            getById: endpoints.getEvent,
            update: endpoints.updateEvent,
            remove: endpoints.deleteEvent
        };

        /*
         * Construct the API-backed persistence implementation.
         *
         * ApiResourcePersistence validates required endpoints
         * during construction, so invalid configuration fails early.
         */
        try {

            this.persistence = ApiResourcePersistence(
                persistenceEndpoints,
                apiName
            );

        } catch (err) {

            logger.error(
                `${PREFIX} Failed to initialize persistence`,
                err
            );

            throw err;
        }

        logger.debug(`${PREFIX} Service initialized successfully`);
    }

    /**
     * Execute an event-log operation with consistent diagnostic logging.
     *
     * Errors are intentionally not caught here. The underlying
     * persistence implementation logs unexpected API failures and
     * rejects the operation so callers can handle them appropriately.
     *
     * @param {string} operation
     * @param {Function} callback
     * @returns {Promise<*>}
     * @private
     */
    async execute(operation, callback) {

        logger.debug(`${PREFIX} ${operation} started`);

        const result = await callback();

        logger.debug(`${PREFIX} ${operation} completed`);

        return result;
    }

    /**
     * Create an event log.
     *
     * @param {Object} event
     * @returns {Promise<Object>}
     */
    async createEvent(event) {

        return this.execute(
            "createEvent",
            () => this.persistence.create(event)
        );
    }

    /**
     * Retrieve event logs using standardized query options.
     *
     * Returns a ResourcePage containing items and pagination metadata.
     *
     * @param {ResourceQueryOptions} [options]
     * @returns {Promise<ResourcePage>}
     */
    async getAll(options = {}) {

        return this.execute(
            "getAll",
            () => this.persistence.getAll(options)
        );
    }

    /**
     * Retrieve an event log by ID.
     *
     * Returns null when the event does not exist.
     *
     * The ID may be omitted when the configured endpoint represents
     * a singleton resource without an ":id" placeholder.
     *
     * @param {string|number|null} id
     * @returns {Promise<Object|null>}
     */
    async getEvent(id = null) {

        return this.execute(
            "getEvent",
            () => this.persistence.getById(id)
        );
    }

    /**
     * Update an existing event log.
     *
     * Returns null when the event does not exist.
     *
     * @param {string|number|null} id
     * @param {Object} data
     * @returns {Promise<Object|null>}
     */
    async updateEvent(id, data) {

        return this.execute(
            "updateEvent",
            () => this.persistence.update(id, data)
        );
    }

    /**
     * Delete an event log.
     *
     * Returns false when the event does not exist.
     *
     * @param {string|number|null} id
     * @returns {Promise<boolean>}
     */
    async deleteEvent(id) {

        return this.execute(
            "deleteEvent",
            () => this.persistence.remove(id)
        );
    }
}
