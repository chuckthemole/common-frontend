
/**
 * ResourcePage
 *
 * Standardized paginated result returned by ResourcePersistence.getAll().
 *
 * All persistence implementations must return this structure,
 * regardless of the underlying storage mechanism.
 *
 * @typedef {Object} ResourcePage
 *
 * @property {Object[]} items
 * Resources returned for the requested page.
 *
 * @property {number} total
 * Total number of matching resources after filtering,
 * but before pagination.
 *
 * @property {number} page
 * Current page number (1-based).
 *
 * @property {number} pageSize
 * Maximum number of resources requested per page.
 *
 * Example:
 *
 * {
 *     items: [],
 *     total: 100,
 *     page: 1,
 *     pageSize: 20
 * }
 */
