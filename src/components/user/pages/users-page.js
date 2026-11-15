
import React, { useState } from "react";

import { useUsers } from "../hooks/useUsers";

import logger from "../../../logger";

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

import {
    faEye,
    faPen,
    faPlus,
    faTrash,
    faRotateRight,
} from "@fortawesome/free-solid-svg-icons";
import { useSort } from "../../hooks/use-sort";
import {
    ChipInput,
    ComponentLoading,
    RumpusModal,
    Tooltip,
    TruncatedCell,
    useRumpusModal,
    useToast,
    ConfirmModal,
} from "../../ui";
import { CHIP_COLOR_CONFIG } from "./chip-color.config";
import UserProfileEditor from "./user-profile-editor";
import { formatTimestamp, TimestampFormat } from "../../../utils";
import UserCreationTrigger from "../triggers/user-creation-trigger";
import useRolesDefinitions from "../../auth/authority-roles/user-roles-definitions/useRolesDefinitions";
import { useRolesAssignment } from "../../auth/authority-roles";

/**
 * -----------------------------------------------------------------------------
 * UsersPage
 * -----------------------------------------------------------------------------
 */

export default function UsersPage() {

    const {
        sortConfig,
        toggleSort,
        isSortedBy,
        sortIndicator,
    } = useSort("USERNAME", "asc");

    const {
        users,
        loading,
        error,
        refresh: refreshUsers,
    } = useUsers({
        sort: sortConfig.key,
        direction: sortConfig.direction.toUpperCase(),
    });

    const {
        grantRole,
        revokeRole,
        loading: assignmentsLoading,
        assignmentsError,
    } = useRolesAssignment();

    logger.debug(
        "[UsersPage] render",
        {
            usersCount:
                users?.length,

            loading,
            error,
        }
    );

    const {
        roles: roleDefinitions = [],
        rolesLoading,
        rolesError,
    } = useRolesDefinitions();

    const availableRoles = roleDefinitions.map((role) => ({
        value: role.authority,
        label: role.authority,
    }));

    const { activeModal, openModal, closeModal } = useRumpusModal();
    const toast = useToast();
    const [selectedRoleToRevoke, setSelectedRoleToRevoke] = useState(null);
    const userProfileEditorModalId = "user-profile-editor-modal";
    const userProfileEditorModalIsOpen = activeModal === userProfileEditorModalId;
    const [selectedUserId, setSelectedUserId] = useState('');
    const [isReadOnly, setIsReadOnly] = useState(true);

    /**
     * -------------------------------------------------------------------------
     * Actions
     * -------------------------------------------------------------------------
     */

    const handleViewUser = (id) => {

        logger.debug(
            "[UsersPage] view user clicked",
            id
        );
        setSelectedUserId(id);
        setIsReadOnly(true);
        openModal(userProfileEditorModalId)
    };

    const handleUpdateUser = (id) => {

        logger.debug(
            "[UsersPage] update user clicked",
            id
        );
        setSelectedUserId(id);
        setIsReadOnly(false);
        openModal(userProfileEditorModalId)
    };

    const handleDeleteUser = (
        user
    ) => {

        logger.debug(
            "[UsersPage] delete user clicked",
            user
        );

        /**
         * TODO:
         * Open delete confirmation modal
         */
    };

    const handleAddRoleToUser = async (userId, role) => {
        logger.debug("[UsersPage] add role to user clicked", {
            userId,
            role,
        });

        try {
            const result = await grantRole({
                targetUserId: userId,
                authority: role,
                expiresAt: null,
            });

            logger.info("[UsersPage] role added successfully", {
                userId,
                role,
                result,
            });

            toast.success(
                `Role ${role} added successfully.`,
                {
                    position: "bottom-center",
                    width: "full",
                }
            );

            // Refresh the user list so the displayed roles are up to date.
            try {
                await refreshUsers();
            } catch (refreshError) {
                logger.error(
                    "[UsersPage] role added, but failed to refresh users",
                    { userId, role, error: refreshError }
                );

                toast.error(
                    "Role was added, but the user list could not be refreshed.",
                    {
                        position: "bottom-center",
                        width: "full",
                    }
                );
            }

        } catch (error) {
            logger.error("[UsersPage] failed to add role", {
                userId,
                role,
                error,
            });

            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Failed to add role.",
                {
                    position: "bottom-center",
                    width: "full",
                }
            );
        }
    };

    const handleRemoveRoleFromUserModal = (userId, role, username) => {
        // ChipInput may return either a string or an option object.
        const authority =
            typeof role === "string"
                ? role
                : role?.value ?? role?.label;

        if (!userId || !authority) {
            logger.warn("[UsersPage] Cannot open revoke modal: missing user ID or role", {
                userId,
                role,
            });
            return;
        }

        logger.debug("[UsersPage] Opening role revocation confirmation", {
            userId,
            authority,
            username,
        });

        setSelectedRoleToRevoke({
            userId,
            role: authority,
            username,
        });

        openModal("revokeRoleModal");
    };

    const handleRemoveRoleFromUser = async (userId, role) => {
        logger.debug("[UsersPage] remove role from user clicked", {
            userId,
            role,
        });

        try {
            const result = await revokeRole({
                targetUserId: userId,
                authority: role,
            });

            logger.info("[UsersPage] role revoked successfully", {
                userId,
                role,
                result,
            });

            toast.success(
                `Role ${role} removed successfully.`,
                {
                    position: "bottom-center",
                    width: "full",
                }
            );

            // Refresh the user list so the displayed roles are up to date.
            try {
                await refreshUsers();
            } catch (refreshError) {
                logger.error(
                    "[UsersPage] role revoked, but failed to refresh users",
                    { userId, role, error: refreshError }
                );

                toast.error(
                    "Role was removed, but the user list could not be refreshed.",
                    {
                        position: "bottom-center",
                        width: "full",
                    }
                );
            }

        } catch (error) {
            logger.error("[UsersPage] failed to revoke role", {
                userId,
                role,
                error,
            });

            toast.error(
                error.response?.data?.message ||
                error.message ||
                "Failed to remove role.",
                {
                    position: "bottom-center",
                    width: "full",
                }
            );
        }
    };

    const handleCancelRoleRevocation = () => {
        closeModal("revokeRoleModal");
        setSelectedRoleToRevoke(null);
    };

    /**
     * -------------------------------------------------------------------------
     * Error
     * -------------------------------------------------------------------------
     */

    if (error) {

        return (
            <div
                className="
                    m-6
                    notification
                    is-danger
                    is-light
                "
            >
                Failed to load users:
                {" "}
                {error.message}
            </div>
        );
    }

    const tableContent = loading ? (
        <ComponentLoading />
    ) : (
        <div className="table-container">

            <table
                className="
                        table
                        is-hoverable
                        is-fullwidth
                        is-bordered
                        m-6
                    "
            >

                <thead>

                    <tr>
                        <th>#</th>
                        <th onClick={() => toggleSort("USERNAME")} style={{ cursor: "pointer" }}>
                            User {isSortedBy("USERNAME") && sortIndicator("USERNAME")}
                        </th>
                        <th onClick={() => toggleSort("EMAIL")} style={{ cursor: "pointer" }}>
                            Email {isSortedBy("EMAIL") && sortIndicator("EMAIL")}
                        </th>
                        <th>Roles</th>
                        <th onClick={() => toggleSort("CREATED")} style={{ cursor: "pointer" }}>
                            Created {isSortedBy("CREATED") && sortIndicator("CREATED")}
                        </th>
                        <th onClick={() => toggleSort("ID")} style={{ cursor: "pointer" }}>
                            ID {isSortedBy("ID") && sortIndicator("ID")}
                        </th>
                        <th>View</th>
                        <th>Delete</th>
                        <th>Update</th>
                    </tr>

                </thead>

                <tbody>

                    {
                        users.map(
                            (
                                user,
                                index
                            ) => (
                                <tr
                                    key={
                                        user.id
                                    }
                                >

                                    {/* INDEX */}

                                    <th>
                                        {
                                            index + 1
                                        }
                                    </th>

                                    {/* USERNAME */}
                                    <td>
                                        <Tooltip
                                            copyable
                                            rotatable
                                            copyText={user.username}
                                            text={user.username}
                                        >
                                            {user.username}
                                        </Tooltip>
                                    </td>

                                    {/* EMAIL */}
                                    <td>
                                        <Tooltip
                                            copyable
                                            rotatable
                                            copyText={user.email}
                                            text={user.email}
                                        >
                                            <TruncatedCell
                                                value={user.email}
                                            />
                                        </Tooltip>
                                    </td>

                                    {/* ROLES */}
                                    <td>
                                        {
                                            user.roles?.length ? (
                                                <ChipInput
                                                    editable
                                                    addable
                                                    removable
                                                    placeholder="Add role..."
                                                    addLabel="Add"
                                                    options={availableRoles}
                                                    // assignColors
                                                    // colorPalette={CHIP_COLOR_PALETTE}
                                                    colorMap={CHIP_COLOR_CONFIG.roles}
                                                    items={
                                                        user.roles.map((role) => ({
                                                            label: role,
                                                        }))
                                                    }
                                                    onAdd={(role) => {
                                                        handleAddRoleToUser(user.id, role);
                                                    }}
                                                    onRemove={(role) => {
                                                        // handleRemoveRoleFromUser(user.id, role.value);
                                                        // openModal("revokeRoleModal");
                                                        handleRemoveRoleFromUserModal(user.id, role, user.username);

                                                    }}
                                                />
                                            ) : (
                                                "—"
                                            )
                                        }
                                    </td>
                                    {/* CREATED */}

                                    <td
                                        title={
                                            user.createdAt
                                        }
                                    >

                                        <Tooltip
                                            copyable
                                            rotatable
                                            copyText={formatTimestamp(user.createdAt, TimestampFormat.ISO)}
                                            text={formatTimestamp(user.createdAt, TimestampFormat.ISO)}
                                        >
                                            <TruncatedCell
                                                value={formatTimestamp(user.createdAt, TimestampFormat.ISO)}
                                            />
                                        </Tooltip>

                                    </td>

                                    {/* ID */}
                                    <td>
                                        <Tooltip
                                            copyable
                                            rotatable
                                            copyText={user.id}
                                            text={user.id}
                                        >
                                            <TruncatedCell
                                                value={user.id}
                                            />
                                        </Tooltip>
                                    </td>

                                    {/* VIEW */}

                                    <td>

                                        <Tooltip text={"View user"}>
                                            <button
                                                className="
                                                    button
                                                    is-small
                                                    is-info
                                                    is-light
                                                "
                                                onClick={() =>
                                                    handleViewUser(user.id)
                                                }
                                            >

                                                <span className="icon">

                                                    <FontAwesomeIcon
                                                        icon={faEye}
                                                    />

                                                </span>

                                            </button>
                                        </Tooltip>

                                    </td>

                                    {/* DELETE */}

                                    <td>

                                        <Tooltip text={"Delete user"}>
                                            <button
                                                className="
                                                    button
                                                    is-small
                                                    is-danger
                                                    is-light
                                                "
                                                onClick={() =>
                                                    handleDeleteUser(
                                                        user
                                                    )
                                                }
                                            >

                                                <span className="icon">

                                                    <FontAwesomeIcon
                                                        icon={faTrash}
                                                    />

                                                </span>

                                            </button>
                                        </Tooltip>

                                    </td>

                                    {/* UPDATE */}

                                    <td>

                                        <Tooltip text={"Update user"}>
                                            <button
                                                className="
                                                    button
                                                    is-small
                                                    is-warning
                                                    is-light
                                                "
                                                onClick={() =>
                                                    handleUpdateUser(user.id)
                                                }
                                            >

                                                <span className="icon">

                                                    <FontAwesomeIcon
                                                        icon={faPen}
                                                    />

                                                </span>

                                            </button>
                                        </Tooltip>

                                    </td>

                                </tr>
                            )
                        )
                    }

                </tbody>

                <tfoot>

                    <tr>
                        <th>#</th>
                        <th onClick={() => toggleSort("USERNAME")} style={{ cursor: "pointer" }}>
                            User {isSortedBy("USERNAME") && sortIndicator("USERNAME")}
                        </th>
                        <th onClick={() => toggleSort("EMAIL")} style={{ cursor: "pointer" }}>
                            Email {isSortedBy("EMAIL") && sortIndicator("EMAIL")}
                        </th>
                        <th>Roles</th>
                        <th onClick={() => toggleSort("CREATED")} style={{ cursor: "pointer" }}>
                            Created {isSortedBy("CREATED") && sortIndicator("CREATED")}
                        </th>
                        <th onClick={() => toggleSort("ID")} style={{ cursor: "pointer" }}>
                            ID {isSortedBy("ID") && sortIndicator("ID")}
                        </th>
                        <th>View</th>
                        <th>Delete</th>
                        <th>Update</th>
                    </tr>

                </tfoot>

            </table>

        </div>
    );

    /**
     * -------------------------------------------------------------------------
     * Render
     * -------------------------------------------------------------------------
     */

    return (
        <>

            {/* -----------------------------------------------------------------
                HEADER / CONTROLS
            ------------------------------------------------------------------ */}

            <div className="m-6">

                <div
                    className="
                        level
                        mb-4
                    "
                >

                    <div className="level-left">

                        <div className="level-item">

                            <h1 className="title is-3">
                                Users
                            </h1>

                        </div>

                    </div>

                    <div className="level-right">

                        <div className="level-item">
                            <button
                                className="button is-light"
                                onClick={refreshUsers}
                                disabled={loading}
                            >
                                <span className="icon">
                                    <FontAwesomeIcon icon={faRotateRight} />
                                </span>

                                <span>
                                    Refresh Users
                                </span>
                            </button>
                        </div>

                        <div className="level-item">
                            <UserCreationTrigger
                                triggerLabel={
                                    <>
                                        <span className="icon">

                                            <FontAwesomeIcon
                                                icon={faPlus}
                                            />

                                        </span>

                                        <span>
                                            Add User
                                        </span>
                                    </>
                                }
                            />
                        </div>

                    </div>

                </div>

                <div className="columns">

                    <div
                        className="
                            column
                            is-one-third
                        "
                    >

                        <input
                            className="input"
                            type="text"
                            placeholder="Search users..."
                        />

                    </div>

                </div>

            </div>

            {tableContent}

            <RumpusModal
                isOpen={userProfileEditorModalIsOpen}
                onRequestClose={() => {
                    setSelectedUserId('');
                    closeModal(userProfileEditorModalId);
                }}
                title="Font Settings"
                draggable
                maxWidth="800px"
            >
                {isReadOnly ?
                    <UserProfileEditor
                        readonly
                        userId={selectedUserId}
                    /> :
                    <UserProfileEditor
                        userId={selectedUserId}
                    />
                }

            </RumpusModal>

            {/* -----------------------------------------------------------------
                REVOKE ROLE CONFIRMATION
            ------------------------------------------------------------------ */}

            <ConfirmModal
                modalId="revokeRoleModal"
                title="Revoke User Role?"
                message={
                    selectedRoleToRevoke
                        ? `Are you sure you want to revoke the ${selectedRoleToRevoke?.role} role from this ${selectedRoleToRevoke?.username}?`
                        : "Are you sure you want to revoke this user role?"
                }
                confirmText="Revoke Role"
                cancelText="Cancel"
                danger
                onConfirm={() =>
                    handleRemoveRoleFromUser(
                        selectedRoleToRevoke?.userId,
                        selectedRoleToRevoke?.role
                    )
                }
                onCancel={handleCancelRoleRevocation}
            />

        </>
    );
}