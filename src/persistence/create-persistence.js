
import { PersistenceType } from "./persistence-type";
import { LocalPersistence } from "./persistence";
import { ApiResourcePersistence } from "./api-resource-persistence";
import { MemoryResourcePersistence } from "./memory-resource-persistence";
import logger from "../logger";

const PREFIX = "[PersistenceFactory]";

/**
 * Creates a persistence implementation based on the requested type.
 *
 * @param {Object} options
 * @param {string} options.type
 * @returns {Object}
 */
export const createPersistence = ({
    type,
    ...config
} = {}) => {

    logger.debug(`${PREFIX} Creating persistence implementation`, {
        type
    });

    let persistence;

    switch (type) {

        case PersistenceType.LOCAL_STORAGE:
            // LocalPersistence is currently a singleton object, not a factory.
            persistence = LocalPersistence;
            break;

        case PersistenceType.API:
            persistence = ApiResourcePersistence(
                config.endpoints,
                config.apiName
            );
            break;

        case PersistenceType.MEMORY:
            persistence = MemoryResourcePersistence(config);
            break;

        default:
            logger.error(`${PREFIX} Unsupported persistence type: ${type}`);

            throw new Error(
                `${PREFIX} Unsupported persistence type: ${type}`
            );
    }

    logger.debug(`${PREFIX} Successfully created persistence implementation`, {
        type
    });

    return persistence;
};
