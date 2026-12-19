import React, { useEffect, useRef } from 'react';
import { formatCurrency } from '../currency.js';

function formatCellValue(value, fieldMeta, currency) {
  if (value === null || value === undefined || value === '') {
    return <span className="muted">—</span>;
  }

  if (fieldMeta?.type === 'boolean') {
    return (
      <span className={`pill ${value ? 'pill-green' : 'pill-gray'}`}>
        {value ? 'Yes' : 'No'}
      </span>
    );
  }

  if (fieldMeta?.type === 'currency') {
    const num = Number(value);
    if (!Number.isNaN(num)) {
      return formatCurrency(num, currency);
    }
  }

  if (fieldMeta?.type === 'percent') {
    return `${value}%`;
  }

  if (fieldMeta?.type === 'datetime') {
    const dt = new Date(value);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleString();
    }
  }

  const text = String(value);
  return text.length > 70 ? `${text.slice(0, 70)}…` : text;
}

export default function RecordTable({
  objectName,
  fieldsMeta,
  selectedFields,
  records,
  totalSize,
  hasMore,
  loadingInitial,
  loadingMore,
  currency,
  onLoadMore,
  onView,
  onEdit,
  onDelete
}) {
  const sentinelRef = useRef(null);
  const fieldMap = new Map((fieldsMeta || []).map((f) => [f.name, f]));

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loadingInitial || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { root: null, rootMargin: '120px', threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadingInitial, loadingMore, onLoadMore, records.length]);

  if (loadingInitial) {
    return (
      <div className="table-card state-card">
        <div className="spinner" />
        <p>Loading {objectName} fields and first 20 records…</p>
      </div>
    );
  }

  if (!records.length) {
    return (
      <div className="table-card state-card">
        <p className="empty-title">No {objectName} records found</p>
        <p className="muted">Use the &ldquo;+ New {objectName}&rdquo; button above to create one.</p>
      </div>
    );
  }

  return (
    <div className="table-card">
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              {selectedFields.map((fieldName) => {
                const meta = fieldMap.get(fieldName);
                return (
                  <th key={fieldName} title={`${meta?.label || fieldName} (${fieldName})`}>
                    {meta?.label || fieldName}
                  </th>
                );
              })}
              <th className="actions-col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {records.map((rec, idx) => (
              <tr key={rec.Id}>
                <td className="row-index">{idx + 1}</td>
                {selectedFields.map((fieldName) => (
                  <td key={fieldName}>
                    {formatCellValue(rec[fieldName], fieldMap.get(fieldName), currency)}
                  </td>
                ))}
                <td className="actions-col">
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => onView(rec)}
                    >
                      View
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => onEdit(rec)}
                    >
                      Update
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger-outline"
                      onClick={() => onDelete(rec)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div ref={sentinelRef} className="pagination-footer">
        {loadingMore ? (
          <div className="loading-more">
            <div className="spinner spinner-sm" />
            <span>Loading next 20 records…</span>
          </div>
        ) : hasMore ? (
          <div className="load-more-prompt">
            <span>
              Showing {records.length} of {totalSize} records — scroll down to load more
            </span>
            <button type="button" className="btn btn-sm btn-secondary" onClick={onLoadMore}>
              Load Next 20
            </button>
          </div>
        ) : (
          <span className="muted">
            All {records.length} of {totalSize} records loaded
          </span>
        )}
      </div>
    </div>
  );
}
