import { createContext } from "react";

/**
 * Shared context for scheduled-job definitions and executions.
 *
 * The provider supplies the actual implementation.
 * Consumers should access this through useScheduledJob().
 */
const ScheduledJobContext = createContext(null);

export default ScheduledJobContext;