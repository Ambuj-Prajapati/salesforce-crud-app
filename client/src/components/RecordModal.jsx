import React, { useEffect, useMemo, useState } from 'react';
import { fetchSingleRecord } from '../api.js';
import { formatCurrency, getCurrencyOption } from '../currency.js';

function toInputValue(value, fieldMeta) {
  if (value === null || value === undefined) {
    return fieldMeta.type === 'boolean' ? false : '';
  }
  if (fieldMeta.type === 'boolean') {
    return Boolean(value);
  }
  if (fieldMeta.type === 'datetime') {
    // Convert ISO timestamp to yyyy-MM-ddTHH:mm for datetime-local input
    const dt = new Date(value);
    if (!Number.isNaN(dt.getTime())) {
      const pad = (n) => String(n).padStart(2, '0');
      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
        dt.getHours()
      )}:${pad(dt.getMinutes())}`;
    }
  }
  return String(value);
}

function fromInputValue(value, fieldMeta) {
  if (fieldMeta.type === 'boolean') {
    return Boolean(value);
  }
  if (value === '' || value === null || value === undefined) {
    return null;
  }
  if (fieldMeta.type === 'datetime') {
    const dt = new Date(value);
    return Number.isNaN(dt.getTime()) ? value : dt.toISOString();
  }
  if (['int', 'double', 'currency', 'percent'].includes(fieldMeta.type)) {
    const num = Number(value);
    return Number.isNaN(num) ? null : num;
  }
  return value;
}

export default function RecordModal({
  mode, // 'view' | 'create' | 'edit'
  objectName,
  record,
  allFields,
  selectedFields,
  currency,
  saving,
  error,
  onSwitchToEdit,
  onSave,
  onClose
}) {
  const [formValues, setFormValues] = useState({});
  const [viewRecord, setViewRecord] = useState(record || null);
  const [loadingView, setLoadingView] = useState(false);

  const fieldMap = useMemo(
    () => new Map((allFields || []).map((f) => [f.name, f])),
    [allFields]
  );
  const currencyOpt = useMemo(() => getCurrencyOption(currency), [currency]);

  // Determine fields rendered in the modal
  const modalFields = useMemo(() => {
    const orderedNames = [...selectedFields];
    if (mode === 'create') {
      // Include required createable fields so Salesforce Create always succeeds cleanly
      for (const f of allFields || []) {
        if (f.requiredOnCreate && !orderedNames.includes(f.name)) {
          orderedNames.push(f.name);
        }
      }
    }
    return orderedNames
      .map((name) => fieldMap.get(name))
      .filter(Boolean)
      .filter((f) => {
        if (mode === 'create') return f.createable;
        if (mode === 'edit') return f.updateable;
        return true;
      });
  }, [allFields, fieldMap, mode, selectedFields]);

  useEffect(() => {
    let cancelled = false;
    if (mode === 'view' && record?.Id) {
      setLoadingView(true);
      fetchSingleRecord(objectName, record.Id)
        .then((res) => {
          if (!cancelled && res?.record) {
            setViewRecord(res.record);
          }
        })
        .catch(() => {
          if (!cancelled) setViewRecord(record);
        })
        .finally(() => {
          if (!cancelled) setLoadingView(false);
        });
    } else {
      setViewRecord(record || null);
    }
    return () => {
      cancelled = true;
    };
  }, [mode, objectName, record]);

  useEffect(() => {
    const initial = {};
    for (const f of modalFields) {
      if (mode === 'edit' && record) {
        initial[f.name] = toInputValue(record[f.name], f);
      } else {
        initial[f.name] = f.type === 'boolean' ? false : '';
      }
    }
    setFormValues(initial);
  }, [mode, modalFields, record]);

  const handleChange = (fieldName, value) => {
    setFormValues((prev) => ({ ...prev, [fieldName]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {};
    for (const f of modalFields) {
      const converted = fromInputValue(formValues[f.name], f);
      if (mode === 'edit' && record) {
        const original = fromInputValue(toInputValue(record[f.name], f), f);
        if (converted !== original) {
          payload[f.name] = converted;
        }
      } else if (converted !== null && converted !== '') {
        payload[f.name] = converted;
      } else if (f.type === 'boolean') {
        payload[f.name] = Boolean(converted);
      }
    }
    onSave(payload);
  };

  const title =
    mode === 'create'
      ? `New ${objectName}`
      : mode === 'edit'
      ? `Update ${objectName}`
      : `${objectName} Details`;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{title}</h2>
            {record?.Id && <p className="modal-subtitle">Record ID: {record.Id}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        {mode === 'view' ? (
          <>
            <div className="modal-body">
              {loadingView ? (
                <div className="state-inline">
                  <div className="spinner spinner-sm" />
                  <span>Loading full record…</span>
                </div>
              ) : (
                <div className="detail-grid">
                  {modalFields.map((f) => {
                    const val = viewRecord?.[f.name];
                    return (
                      <div key={f.name} className="detail-item">
                        <span className="detail-label">{f.label}</span>
                        <span className="detail-value">
                          {val === null || val === undefined || val === ''
                            ? '—'
                            : typeof val === 'boolean'
                            ? val
                              ? 'Yes'
                              : 'No'
                            : f.type === 'currency'
                            ? formatCurrency(val, currency)
                            : String(val)}
                        </span>
                      </div>
                    );
                  })}
                  {viewRecord?.CreatedDate && (
                    <div className="detail-item">
                      <span className="detail-label">Created Date</span>
                      <span className="detail-value">
                        {new Date(viewRecord.CreatedDate).toLocaleString()}
                      </span>
                    </div>
                  )}
                  {viewRecord?.LastModifiedDate && (
                    <div className="detail-item">
                      <span className="detail-label">Last Modified</span>
                      <span className="detail-value">
                        {new Date(viewRecord.LastModifiedDate).toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="modal-footer">
              <div />
              <div className="modal-footer-right">
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onSwitchToEdit(viewRecord || record)}
                >
                  Update Record
                </button>
              </div>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="modal-body">
              {error && (
                <div className="alert alert-error" role="alert">
                  {error}
                </div>
              )}

              <div className="form-grid">
                {modalFields.map((field) => {
                  const val = formValues[field.name] ?? '';
                  const isRequired = mode === 'create' && field.requiredOnCreate;

                  return (
                    <div
                      key={field.name}
                      className={`form-field ${field.type === 'textarea' ? 'form-field-full' : ''}`}
                    >
                      <label htmlFor={`sf-${field.name}`}>
                        {field.label}
                        {field.type === 'currency' && (
                          <span className="muted"> ({currencyOpt.symbol} {currencyOpt.code})</span>
                        )}
                        {isRequired && <span className="req-star">*</span>}
                      </label>

                      {field.type === 'picklist' ? (
                        <select
                          id={`sf-${field.name}`}
                          className="input"
                          value={val}
                          required={isRequired}
                          onChange={(e) => handleChange(field.name, e.target.value)}
                        >
                          <option value="">-- Select {field.label} --</option>
                          {field.picklistValues.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : field.type === 'boolean' ? (
                        <label className="checkbox-inline">
                          <input
                            id={`sf-${field.name}`}
                            type="checkbox"
                            checked={Boolean(val)}
                            onChange={(e) => handleChange(field.name, e.target.checked)}
                          />
                          <span>Enabled</span>
                        </label>
                      ) : field.type === 'textarea' ? (
                        <textarea
                          id={`sf-${field.name}`}
                          className="input textarea"
                          rows={3}
                          value={val}
                          required={isRequired}
                          onChange={(e) => handleChange(field.name, e.target.value)}
                        />
                      ) : (
                        <input
                          id={`sf-${field.name}`}
                          className="input"
                          type={
                            field.type === 'date'
                              ? 'date'
                              : field.type === 'datetime'
                              ? 'datetime-local'
                              : ['int', 'double', 'currency', 'percent'].includes(field.type)
                              ? 'number'
                              : field.type === 'email'
                              ? 'email'
                              : field.type === 'url'
                              ? 'url'
                              : field.type === 'phone'
                              ? 'tel'
                              : 'text'
                          }
                          step={
                            ['double', 'currency', 'percent'].includes(field.type) ? 'any' : undefined
                          }
                          value={val}
                          required={isRequired}
                          onChange={(e) => handleChange(field.name, e.target.value)}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="modal-footer">
              <span className="muted required-hint">* Required by Salesforce</span>
              <div className="modal-footer-right">
                <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving
                    ? 'Saving…'
                    : mode === 'create'
                    ? `Create ${objectName}`
                    : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
