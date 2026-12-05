export const MemoryResourcePersistence = (
    config = {}
) => {

    const records = new Map();

    return {

        async create(data) {
            const record = {
                ...data,
                id: data.id || crypto.randomUUID()
            };

            records.set(record.id, record);

            return record;
        },

        async getAll() {
            return Array.from(records.values());
        },

        async getById(id) {
            return records.get(id) || null;
        },

        async update(id, data) {
            const existing = records.get(id);

            if (!existing) return null;

            const updated = {
                ...existing,
                ...data,
                id
            };

            records.set(id, updated);

            return updated;
        },

        async remove(id) {
            return records.delete(id);
        },

        async clear() {
            records.clear();
            return true;
        }
    };
};