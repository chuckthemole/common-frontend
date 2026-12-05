
/**
 * ResourceQueryOptions
 *
 * Standardized options for querying resources through a
 * ResourcePersistence implementation.
 *
 * All implementations should support the same pagination and sorting
 * conventions. Filtering and searching should follow the documented
 * query structures.
 *
 * @typedef {Object} ResourceQueryOptions
 *
 * @property {number} [page=1]
 * Requested page number (1-based).
 *
 * @property {number} [pageSize=20]
 * Maximum number of resources returned per page.
 *
 * @property {ResourceFilter[]} [filters]
 * Filters applied before pagination.
 * Multiple filters are combined using AND semantics.
 *
 * @property {ResourceSort[]} [sort]
 * Sort rules applied to matching resources.
 * Sort rules are applied in the order provided.
 *
 * @property {string} [search]
 * Optional search term.
 * The fields searched are resource-specific.
 */

/**
 * ResourceFilter
 *
 * A single condition used to filter resources.
 *
 * @typedef {Object} ResourceFilter
 *
 * @property {string} field
 * Resource property to evaluate.
 *
 * @property {ResourceFilterOperator} operator
 * Comparison operation to perform.
 *
 * @property {*} [value]
 * Value compared against the resource property.
 * Not required for isNull or isNotNull.
 */

/**
 * Supported resource filter operators.
 *
 * @typedef {
 *   "eq" |
 *   "neq" |
 *   "gt" |
 *   "gte" |
 *   "lt" |
 *   "lte" |
 *   "contains" |
 *   "startsWith" |
 *   "endsWith" |
 *   "in" |
 *   "notIn" |
 *   "isNull" |
 *   "isNotNull"
 * } ResourceFilterOperator
 */

/**
 * ResourceSort
 *
 * A sorting rule applied to a resource property.
 *
 * @typedef {Object} ResourceSort
 *
 * @property {string} field
 * Resource property used for sorting.
 *
 * @property {"asc"|"desc"} direction
 * Sort direction.
 */

/**
 * Example usage:
const options = {
    page: 1,
    pageSize: 20,

    filters: [
        {
            field: "event",
            operator: "eq",
            value: "USER_LOGIN",
        },
        {
            field: "timestamp",
            operator: "gte",
            value: "2026-12-01T00:00:00.000Z",
        },
    ],

    sort: [
        {
            field: "timestamp",
            direction: "desc",
        },
    ],

    search: "chuck",
};

const result = await eventStore.getAll(options);
 */