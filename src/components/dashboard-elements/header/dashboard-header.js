
import React from "react";
import PropTypes from "prop-types";

/**
 * Reusable dashboard page header.
 *
 * Supports a title, multiple subtitles, and configurable action groups.
 */
export default function DashboardHeader({
    title,
    titleSize = "is-4",
    subtitles = [],
    actionGroups = [],
    className = "",
}) {
    return (
        <div className={`dashboard-header ${className}`.trim()}>
            <div className="level mb-4">
                <div className="level-left">
                    <div className="dashboard-heading">
                        <div className="level-item">
                            <h2 className={`title ${titleSize} mb-0`}>
                                {title}
                            </h2>
                        </div>

                        {subtitles.map((subtitle, index) => (
                            <div
                                className="level-item"
                                key={index}
                            >
                                <p className="subtitle is-6 has-text-grey mb-0">
                                    {subtitle}
                                </p>
                            </div>
                        ))}
                    </div>
                </div>

                {actionGroups.length > 0 && (
                    <div className="level-right">
                        {actionGroups.map((group) => (
                            <div
                                className={`dashboard-action-group is-${group.layout}`}
                                key={group.key}
                            >
                                {group.actions.map((action) => (
                                    <div
                                        className="level-item"
                                        key={action.key}
                                    >
                                        {action.component}
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

DashboardHeader.propTypes = {
    title: PropTypes.node.isRequired,
    titleSize: PropTypes.string,
    subtitles: PropTypes.arrayOf(PropTypes.node),
    actionGroups: PropTypes.arrayOf(
        PropTypes.shape({
            key: PropTypes.string.isRequired,
            layout: PropTypes.oneOf(["horizontal", "vertical"]),
            actions: PropTypes.arrayOf(
                PropTypes.shape({
                    key: PropTypes.string.isRequired,
                    component: PropTypes.node.isRequired,
                })
            ).isRequired,
        })
    ),
    className: PropTypes.string,
};
