import { useContext } from "react";

import { EventLoggerContext } from "./event-logger-context";

export default function useEventLogger() {

    const context = useContext(EventLoggerContext);

    if (!context) {
        throw new Error(
            "useEventLogger must be used within an EventLoggerProvider"
        );
    }

    return context;
}