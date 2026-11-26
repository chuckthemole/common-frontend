
import React, { useEffect, useMemo, useRef, useState } from 'react';

import useIssues from './useIssues';

import logger from '../../logger';
import RumpusQuill from '../ui/editors/rumpus_quill';
import RumpusQuillForm from '../ui/editors/rumpus_quill_form';

/**
 * Builds the initial values for dynamically configured fields.
 */
function buildInitialFieldValues(fields = []) {
    return fields.reduce((values, field) => {
        if (!field?.name) return values;

        values[field.name] = field.defaultValue ??
            (field.type === 'multi-select' ? [] : '');

        return values;
    }, {});
}

/**
 * Normalizes an option into a consistent { value, label } structure.
 *
 * Supports:
 * - "High"
 * - { value: "high", label: "High" }
 * - { id: "123", name: "Jane Smith" }
 */
function normalizeOption(option) {
    if (typeof option === 'string' || typeof option === 'number') {
        return {
            value: String(option),
            label: String(option)
        };
    }

    if (!option || typeof option !== 'object') {
        return null;
    }

    const value = option.value ?? option.id ?? option.name;
    const label = option.label ?? option.name ?? option.title ?? value;

    if (value == null) return null;

    return {
        value: String(value),
        label: String(label)
    };
}

/**
 * Converts an error into a displayable message.
 */
function getErrorMessage(error, fallback = 'Something went wrong.') {
    if (typeof error === 'string') return error;

    return (
        error?.response?.data?.message ??
        error?.message ??
        fallback
    );
}

/**
 * Generic IssueForm.
 *
 * Collects issue information and submits it through the
 * currently configured IssueProvider.
 *
 * The form has no knowledge of GitHub, Notion, or other
 * issue-tracking providers.
 *
 * Expected submission:
 *
 * {
 *   title: "Example issue",
 *   description: "Description of the issue",
 *   fields: {
 *     priority: "High",
 *     state: "Open"
 *   }
 * }
 */
export default function IssueForm({
    fields = [],
    onSuccess,
    onError,
    titlePlaceholder = 'Issue Title',
    bodyPlaceholder = 'Describe the issue in detail...',
    submitLabel = 'Submit',
    submittingLabel = 'Submitting...'
}) {
    const {
        createIssue,
        loadOptions,
        loading: providerLoading,
        loadingStates = {},
        errors = {},
        lastError,
        options = {},
        optionLoading = {},
        optionErrors = {}
    } = useIssues();

    const [title, setTitle] = useState('');
    const [body, setBody] = useState('');

    const [fieldValues, setFieldValues] = useState(
        () => buildInitialFieldValues(fields)
    );

    const [submitError, setSubmitError] = useState(null);

    const editorRef = useRef(null);

    // Prefer the create-specific loading state over aggregate loading.
    const loading = loadingStates.create ?? providerLoading ?? false;

    // Prefer the provider's create error, then its general error.
    const providerError = errors.create ?? lastError;

    const error = submitError ?? providerError;

    /**
     * Reset field values if the configured field schema changes.
     *
     * A serialized schema key avoids resetting user input simply
     * because a parent creates a new fields array during rendering.
     */
    const fieldSchemaKey = useMemo(() => {
        return JSON.stringify(
            fields.map((field) => ({
                name: field.name,
                type: field.type,
                defaultValue: field.defaultValue
            }))
        );
    }, [fields]);

    useEffect(() => {
        setFieldValues(buildInitialFieldValues(fields));
    }, [fieldSchemaKey]);

    /**
     * Load provider-specific options for fields that request them.
     *
     * Example:
     * {
     *   name: 'assignedTo',
     *   label: 'Assigned To',
     *   type: 'select',
     *   optionsSource: 'assignees'
     * }
     *
     * The adapter determines how those options are retrieved.
     */
    const optionRequestKey = useMemo(() => {
        return JSON.stringify(
            fields
                .filter((field) => field.optionsSource)
                .map((field) => ({
                    source: field.optionsSource,
                    params: field.optionsParams ?? {}
                }))
        );
    }, [fields]);

    useEffect(() => {
        if (!loadOptions) return;

        const requestedOptions = fields.filter(
            (field) => field.optionsSource
        );

        requestedOptions.forEach((field) => {
            loadOptions(
                field.optionsSource,
                field.optionsParams ?? {}
            ).catch((err) => {
                logger.error(
                    `[IssueForm] Failed to load options for "${field.name}":`,
                    err
                );
            });
        });
    }, [optionRequestKey, loadOptions]);

    /**
     * Update a dynamic field value.
     */
    const handleFieldChange = (name, value) => {
        setFieldValues((previous) => ({
            ...previous,
            [name]: value
        }));
    };

    /**
     * Reset the form after a successful submission.
     */
    const resetForm = () => {
        setTitle('');
        setBody('');
        setFieldValues(buildInitialFieldValues(fields));
        setSubmitError(null);

        if (editorRef.current?.getEditor) {
            editorRef.current.getEditor().setContents('');
        }
    };

    /**
     * Submit the generic issue model.
     *
     * Provider-specific payload conversion belongs in the adapter,
     * not in this component.
     */
    const handleSubmit = async (event) => {
        event.preventDefault();

        setSubmitError(null);

        const normalizedTitle = title.trim();

        if (!normalizedTitle) {
            setSubmitError('Please enter an issue title.');
            return;
        }

        const submission = {
            title: normalizedTitle,
            description: body,
            fields: { ...fieldValues }
        };

        logger.info('[IssueForm] Submitting issue.');
        logger.debug('[IssueForm] Issue submission:', submission);

        let result;

        try {
            result = await createIssue(submission);

            logger.info('[IssueForm] Issue submitted successfully:', result);

            resetForm();

        } catch (err) {
            logger.error('[IssueForm] Issue submission failed:', err);

            setSubmitError(
                getErrorMessage(
                    err,
                    'Failed to submit issue. Please try again.'
                )
            );

            if (onError) {
                try {
                    onError(err);
                } catch (callbackError) {
                    logger.error(
                        '[IssueForm] onError callback failed:',
                        callbackError
                    );
                }
            }

            return;
        }

        // Keep consumer callback failures separate from submission failures.
        if (onSuccess) {
            try {
                onSuccess(result);
            } catch (callbackError) {
                logger.error(
                    '[IssueForm] onSuccess callback failed:',
                    callbackError
                );
            }
        }
    };

    /**
     * Render a dynamically configured field.
     */
    const renderField = (field) => {
        if (!field?.name) {
            logger.warn('[IssueForm] Skipping field without a name:', field);
            return null;
        }

        const {
            name,
            label = name,
            type = 'text',
            placeholder = '',
            required = false,
            disabled = false,
            options: configuredOptions = [],
            optionsSource
        } = field;

        const value = fieldValues[name] ?? '';

        const providerOptions = optionsSource
            ? options[optionsSource] ?? []
            : [];

        const availableOptions = (
            configuredOptions.length > 0
                ? configuredOptions
                : providerOptions
        )
            .map(normalizeOption)
            .filter(Boolean);

        const isLoadingOptions = optionsSource
            ? Boolean(optionLoading[optionsSource])
            : false;

        const optionError = optionsSource
            ? optionErrors[optionsSource]
            : null;

        const isMultiSelect = type === 'multi-select';

        // Checkbox
        if (type === 'checkbox') {
            return (
                <div className="field" key={name}>
                    <div className="control">
                        <label className="checkbox">
                            <input
                                type="checkbox"
                                checked={Boolean(value)}
                                onChange={(event) =>
                                    handleFieldChange(name, event.target.checked)
                                }
                                disabled={disabled}
                            />
                            {' '}{label}
                        </label>
                    </div>
                </div>
            );
        }

        // Select and multi-select
        if (type === 'select' || isMultiSelect) {
            return (
                <div className="field" key={name}>
                    <label className="label">
                        {label}
                        {required && ' *'}
                    </label>

                    <div className="control">
                        {isLoadingOptions ? (
                            <p className="help">Loading options...</p>
                        ) : optionError ? (
                            <p className="help is-danger">
                                {getErrorMessage(optionError, 'Failed to load options.')}
                            </p>
                        ) : (
                            <div className={`select is-fullwidth ${isMultiSelect ? 'is-multiple' : ''}`}>
                                <select
                                    multiple={isMultiSelect}
                                    value={value}
                                    onChange={(event) => {
                                        if (isMultiSelect) {
                                            handleFieldChange(
                                                name,
                                                Array.from(
                                                    event.target.selectedOptions,
                                                    (option) => option.value
                                                )
                                            );
                                        } else {
                                            handleFieldChange(
                                                name,
                                                event.target.value
                                            );
                                        }
                                    }}
                                    required={required}
                                    disabled={disabled}
                                >
                                    {!isMultiSelect && (
                                        <option value="">
                                            {placeholder || 'Select...'}
                                        </option>
                                    )}

                                    {availableOptions.map((option) => (
                                        <option
                                            key={option.value}
                                            value={option.value}
                                        >
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        // Textarea
        if (type === 'textarea') {
            return (
                <div className="field" key={name}>
                    <label className="label">
                        {label}
                        {required && ' *'}
                    </label>

                    <div className="control">
                        <textarea
                            className="textarea"
                            placeholder={placeholder}
                            value={value}
                            onChange={(event) =>
                                handleFieldChange(name, event.target.value)
                            }
                            required={required}
                            disabled={disabled}
                        />
                    </div>
                </div>
            );
        }

        // Standard input: text, number, date, email, URL, etc.
        return (
            <div className="field" key={name}>
                <label className="label">
                    {label}
                    {required && ' *'}
                </label>

                <div className="control">
                    <input
                        className="input"
                        type={type}
                        placeholder={placeholder}
                        value={value}
                        onChange={(event) =>
                            handleFieldChange(name, event.target.value)
                        }
                        required={required}
                        disabled={disabled}
                    />
                </div>
            </div>
        );
    };

    return (
        <RumpusQuillForm>
            <form onSubmit={handleSubmit}>

                {/* Issue title */}
                <div className="field">
                    <label className="label">
                        {titlePlaceholder}
                    </label>

                    <div className="control">
                        <input
                            className="input"
                            type="text"
                            placeholder={titlePlaceholder}
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                            required
                            disabled={loading}
                        />
                    </div>
                </div>

                {/* Issue description */}
                <div className="field">
                    <label className="label">
                        Description
                    </label>

                    <div className="control">
                        <RumpusQuill
                            value={body}
                            setValue={setBody}
                            editor_ref={editorRef}
                            placeholder={bodyPlaceholder}
                        />
                    </div>
                </div>

                {/* Configurable additional fields */}
                {fields.map(renderField)}

                {/* Submit button */}
                <div className="field">
                    <div className="control">
                        <button
                            className="button is-link"
                            type="submit"
                            disabled={loading}
                        >
                            {loading ? submittingLabel : submitLabel}
                        </button>
                    </div>
                </div>

                {/* Inline error display */}
                {error && (
                    <p className="help is-danger" role="alert">
                        {getErrorMessage(
                            error,
                            'Failed to submit issue. Please try again.'
                        )}
                    </p>
                )}

            </form>
        </RumpusQuillForm>
    );
}
