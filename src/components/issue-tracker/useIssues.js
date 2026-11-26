import { useContext } from "react";
import IssueContext from "./issue-context";

/**
 * Access issue management functionality.
 */
export default function useIssues() {
    const context = useContext(IssueContext);

    if (!context) {
        throw new Error(
            "useIssues must be used within an IssueProvider."
        );
    }

    return context;
}