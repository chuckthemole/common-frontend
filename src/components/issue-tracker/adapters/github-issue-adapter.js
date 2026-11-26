
import { getApi } from '../../../api/client/api';

/**
 * This adapter translates between the generic Rumpus issue model
 * and the GitHub integration API. It does not manage UI state.
 */
export default class GitHubIssueAdapter {

    constructor(config = {}) {
        this.config = {
            endpoint: '/integrations/github/issues',
            ...config
        };

        this.capabilities = {
            create: true,
            list: true,
            update: true,
            delete: true,
            assignees: true,
            labels: true
        };
    }

    /**
     * Creates a GitHub issue.
     *
     * @param {Object} issue
     * @param {Object} options
     * @param {AbortSignal} options.signal
     */
    async create(issue, { signal } = {}) {
        const api = getApi();

        const payload = {
            title: issue.title,
            body: issue.description,
            labels: issue.fields?.labels ?? []
        };

        const response = await api.post(
            this.config.endpoint,
            payload,
            { signal }
        );

        return response.data;
    }

    /**
     * Retrieves GitHub issues.
     *
     * @param {Object} filters
     * @param {Object} options
     * @param {AbortSignal} options.signal
     */
    async list(filters = {}, { signal } = {}) {
        const api = getApi();

        const response = await api.get(
            this.config.endpoint,
            {
                params: filters,
                signal
            }
        );

        return response.data;
    }

    /**
     * Updates an existing GitHub issue.
     *
     * @param {string|number} id
     * @param {Object} changes
     * @param {Object} options
     * @param {AbortSignal} options.signal
     */
    async update(id, changes, { signal } = {}) {
        const api = getApi();

        const response = await api.patch(
            `${this.config.endpoint}/${id}`,
            changes,
            { signal }
        );

        return response.data;
    }

    /**
     * Deletes an existing GitHub issue.
     *
     * @param {string|number} id
     * @param {Object} options
     * @param {AbortSignal} options.signal
     */
    async delete(id, { signal } = {}) {
        const api = getApi();

        const response = await api.delete(
            `${this.config.endpoint}/${id}`,
            { signal }
        );

        return response.data;
    }
}
