import logger from '../logger';

const PREFIX = "[TransportDispatcher]";

/**
 * Creates a dispatcher for multiple independent transports.
 *
 * Each transport must implement:
 * {
 *     name: string,
 *     execute: (payload) => Promise<any> | any
 * }
 *
 * All transports execute independently and concurrently.
 * All transports settle before failures are reported.
 *
 * @param {Array<Object>} transports
 * @param {Object} [options]
 * @param {string} [options.loggerPrefix]
 * @returns {Function|null}
 */
export function createTransportDispatcher(
    transports = [],
    {
        loggerPrefix = PREFIX
    } = {}
) {

    if (!Array.isArray(transports)) {
        throw new TypeError(
            `${loggerPrefix} Expected transports to be an array`
        );
    }

    // Validate and normalize transport definitions.
    const configuredTransports = transports.map((transport) => {

        if (!transport || typeof transport !== "object") {
            throw new TypeError(
                `${loggerPrefix} Invalid transport definition`
            );
        }

        if (!transport.name || typeof transport.name !== "string") {
            throw new TypeError(
                `${loggerPrefix} Transport requires a name`
            );
        }

        if (typeof transport.execute !== "function") {
            throw new TypeError(
                `${loggerPrefix} Transport '${transport.name}' requires an execute(payload) method`
            );
        }

        return transport;
    });

    if (configuredTransports.length === 0) {
        logger.debug(`${loggerPrefix} No transports configured`);
        return null;
    }

    logger.debug(`${loggerPrefix} Transports configured`, {
        transports: configuredTransports.map(({ name }) => name)
    });

    /**
     * Dispatches a payload to all configured transports.
     *
     * @param {*} payload
     * @returns {Promise<Array>}
     * @throws {AggregateError}
     */
    return async (payload) => {

        logger.debug(`${loggerPrefix} Dispatching payload`, {
            transportCount: configuredTransports.length
        });

        const results = await Promise.allSettled(
            configuredTransports.map(({ execute }) =>
                Promise.resolve().then(() => execute(payload))
            )
        );

        const failures = [];
        const successfulResults = [];

        results.forEach((result, index) => {

            const transportName = configuredTransports[index].name;

            if (result.status === "rejected") {

                const error = result.reason instanceof Error
                    ? result.reason
                    : new Error(String(result.reason));

                error.transport = transportName;
                failures.push(error);

                logger.error(
                    `${loggerPrefix} Transport failed: ${transportName}`,
                    error
                );

            } else {

                successfulResults.push(result.value);

                logger.debug(
                    `${loggerPrefix} Transport completed: ${transportName}`
                );

            }
        });

        if (failures.length > 0) {

            throw new AggregateError(
                failures,
                `${loggerPrefix} One or more transports failed`
            );
        }

        logger.debug(`${loggerPrefix} Dispatch completed`, {
            transportCount: configuredTransports.length
        });

        return successfulResults;
    };
}
