import React, { useMemo } from "react";

import IssueProvider from '../issue-provider';
import GitHubIssueAdapter from '../adapters/github-issue-adapter';

/**
 * Configures the generic IssueProvider for GitHub.
 */
export default function GitHubProvider({
    children,
    config = {}
}) {
    const adapter = useMemo(() => {
        return new GitHubIssueAdapter(config);
    }, [
        config.owner,
        config.repository,
        config.endpoint
    ]);

    return (
        <IssueProvider adapter={adapter}>
            {children}
        </IssueProvider>
    );
}