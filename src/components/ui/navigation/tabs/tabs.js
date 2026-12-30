
import React, { useMemo } from "react";
import PropTypes from "prop-types";

/**
 * -----------------------------------------------------------------------------
 * Tabs
 * -----------------------------------------------------------------------------
 *
 * Generic controlled tab UI component.
 *
 * Features:
 *  - horizontal or vertical layout
 *  - controlled state (activeTab is external)
 *  - renders only the active tab panel
 *  - reusable across admin, settings, dashboards, etc.
 *
 * -----------------------------------------------------------------------------
 */

export default function Tabs({
    tabs = [],
    activeTab,
    onChange,
    size,
    alignment,
    layout = "horizontal",
    variant = "is-boxed",
}) {
    const isVertical = layout === "vertical";

    // Resolve the active tab, falling back to the first available tab.
    const activeTabConfig = useMemo(() => {
        return (
            tabs.find((tab) => tab.key === activeTab) ??
            tabs[0] ??
            null
        );
    }, [tabs, activeTab]);

    if (!tabs.length) {
        return null;
    }

    const activeKey = activeTabConfig.key;

    return (
        <div
            style={{
                display: isVertical ? "flex" : "block",
                gap: isVertical ? "1rem" : undefined,
            }}
        >
            {/* Tab List */}

            <div
                className={`tabs ${variant} ${size ?? ""} ${alignment ?? ""} ${isVertical ? "is-vertical" : ""
                    }`}
            >
                <ul
                    role="tablist"
                    aria-orientation={isVertical ? "vertical" : "horizontal"}
                >
                    {tabs.map((tab) => {
                        const isActive = tab.key === activeKey;

                        return (
                            <li key={tab.key} role="presentation">
                                <button
                                    type="button"
                                    role="tab"
                                    id={`tab-${tab.key}`}
                                    aria-selected={isActive}
                                    aria-controls={`tab-panel-${tab.key}`}
                                    tabIndex={isActive ? 0 : -1}
                                    onClick={() => onChange?.(tab.key)}
                                >
                                    {tab.icon && (
                                        <span style={{ marginRight: 6 }}>
                                            {tab.icon}
                                        </span>
                                    )}

                                    <span>{tab.label}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>

            {/* Active Tab Panel */}

            <div
                role="tabpanel"
                id={`tab-panel-${activeKey}`}
                aria-labelledby={`tab-${activeKey}`}
                tabIndex={0}
                style={{ flex: 1 }}
            >
                {activeTabConfig.component ?? null}
            </div>
        </div>
    );
}

Tabs.propTypes = {
    tabs: PropTypes.arrayOf(
        PropTypes.shape({
            key: PropTypes.string.isRequired,
            label: PropTypes.string.isRequired,
            component: PropTypes.node,
            icon: PropTypes.node,
        })
    ).isRequired,
    activeTab: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired,
    layout: PropTypes.oneOf(["horizontal", "vertical"]),
    variant: PropTypes.oneOf([
        "is-boxed",
        "is-toggle",
        "is-toggle-rounded",
    ]),
    size: PropTypes.oneOf([
        "is-small",
        "is-medium",
        "is-large",
    ]),
    alignment: PropTypes.oneOf([
        "is-centered",
        "is-right",
    ]),
};
