import React from 'react';

export default function DeleteConfirmModal({
  objectName,
  record,
  deleting,
  error,
  onConfirm,
  onClose
}) {
  const displayName =
    record?.Name || record?.Subject || record?.CaseNumber || record?.LastName || record?.Id;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Delete {objectName}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <p>
            Are you sure you want to permanently delete{' '}
            <strong>{displayName}</strong>? This will remove the record from Salesforce.
          </p>
          {error && (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="modal-footer">
          <div />
          <div className="modal-footer-right">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={deleting}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete Record'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
