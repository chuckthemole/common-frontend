/**
 * Supported persistence implementations.
 */
export const PersistenceType = Object.freeze({
    LOCAL_STORAGE: "localStorage",
    INDEXED_DB: "indexedDB",
    API: "api",
    MEMORY: "memory"
});