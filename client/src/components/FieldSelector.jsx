import React, { useEffect, useState } from 'react';

const MIN_FIELDS = 5;
const MAX_FIELDS = 10;

export default function FieldSelector({
  allFields,
  selectedFields,
  defaultFields,
  onApply,
  onClose
}) {
  const [draft, setDraft] = useState(selectedFields);
  const [search, setSearch] = useState('');

  useEffect(() => {
    setDraft(selectedFields);
  }, [selectedFields]);

  const selectableFields = allFields.filter((f) => f.name !== 'Id');
  const filteredFields = selectableFields.filter((f) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return f.label.toLowerCase().includes(q) || f.name.toLowerCase().includes(q);
  });

  const toggleField = (fieldName) => {
    setDraft((prev) => {
      if (prev.includes(fieldName)) {
        return prev.filter((name) => name !== fieldName);
      }
      if (prev.length >= MAX_FIELDS) {
        return prev;
      }
      return [...prev, fieldName];
    });
  };

  const isValidCount = draft.length >= MIN_FIELDS && draft.length <= MAX_FIELDS;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>Select Object Fields</h2>
            <p className="modal-subtitle">
              Choose between {MIN_FIELDS} and {MAX_FIELDS} fields to display ({draft.length}/
              {MAX_FIELDS} selected).
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <input
            type="text"
            className="input"
            placeholder="Search fields by label or API name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="field-picker-list">
            {filteredFields.map((field) => {
              const checked = draft.includes(field.name);
              const disabled = !checked && draft.length >= MAX_FIELDS;
              return (
                <label
                  key={field.name}
                  className={`field-picker-item ${checked ? 'is-selected' : ''} ${
                    disabled ? 'is-disabled' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleField(field.name)}
                  />
                  <div className="field-picker-meta">
                    <span className="field-picker-label">
                      {field.label}
                      {field.requiredOnCreate && <span className="req-star">*</span>}
                    </span>
                    <span className="field-picker-api">
                      {field.name} · {field.type}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          {!isValidCount && (
            <div className="alert alert-warning">
              Please select at least {MIN_FIELDS} and at most {MAX_FIELDS} fields.
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setDraft(defaultFields)}
          >
            Reset Defaults
          </button>
          <div className="modal-footer-right">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!isValidCount}
              onClick={() => onApply(draft)}
            >
              Apply Fields ({draft.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
