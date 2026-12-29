import { useContext } from "react";

import ScheduledJobContext from "./scheduled-job-context";

/**
 * Access scheduled-job state and operations.
 *
 * Must be used within ScheduledJobProvider.
 *
 * @returns {Object} Scheduled-job context.
 */
export default function useScheduledJob() {

    const context = useContext(ScheduledJobContext);

    if (!context) {
        throw new Error(
            "useScheduledJob must be used within a ScheduledJobProvider."
        );
    }

    return context;
}