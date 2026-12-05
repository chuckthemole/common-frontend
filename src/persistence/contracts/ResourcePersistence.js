/**
 * ResourcePersistence
 *
 * Contract for resource-oriented persistence implementations.
 *
 * Implementations may use an API, localStorage, IndexedDB, memory,
 * or another persistence mechanism.
 *
 * All implementations must follow the same method signatures and
 * return-value conventions.
 *
 * Implementations are responsible for translating the standardized
 * query options into operations supported by their underlying storage.
 *
 * Errors should be rejected (thrown), not silently swallowed.
 *
 * @typedef {Object} ResourcePersistence
 *
 * @property {(data: Object) => Promise<Object>} create
 * Creates a resource.
 *
 * @returns {Object} The newly created resource.
 *
 * @property {(options?: ResourceQueryOptions) => Promise<ResourcePage>} getAll
 * Retrieves resources using optional filtering, sorting, and pagination.
 *
 * Always returns a ResourcePage, regardless of the underlying storage
 * mechanism or whether pagination is supported natively.
 *
 * @property {(id: string) => Promise<Object|null>} getById
 * Retrieves a resource by its unique identifier.
 *
 * @returns {Object|null} The matching resource, or null if it does not exist.
 *
 * @property {(id: string, data: Object) => Promise<Object|null>} update
 * Updates an existing resource.
 *
 * @returns {Object|null} The updated resource, or null if it does not exist.
 *
 * @property {(id: string) => Promise<boolean>} remove
 * Removes a resource by its unique identifier.
 *
 * @returns {boolean} True if a resource was removed; false if it did not exist.
 *
 * Optional capabilities:
 *
 * @property {() => Promise<boolean>} [clear]
 * Removes all resources managed by this persistence instance.
 *
 * @returns {boolean} True when the collection was successfully cleared.
 *
 * This is a potentially destructive operation and should not be assumed
 * to be supported by every implementation.
 */
