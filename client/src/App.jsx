import React, { useCallback, useEffect, useState } from 'react';
import {
  createRecord,
  deleteRecord,
  fetchObjectFields,
  fetchObjectRecords,
  fetchObjects,
  getAuthStatus,
  logoutSalesforce,
  updateRecord
} from './api.js';
import LoginView from './components/LoginView.jsx';
import FieldSelector from './components/FieldSelector.jsx';
import RecordTable from './components/RecordTable.jsx';
import RecordModal from './components/RecordModal.jsx';
import DeleteConfirmModal from './components/DeleteConfirmModal.jsx';
import { CURRENCY_OPTIONS } from './currency.js';

const PAGE_SIZE = 20;
const CURRENCY_STORAGE_KEY = 'sf_crud_currency';

export default function App() {
  const [auth, setAuth] = useState({ loading: true, authenticated: false, user: null, instanceUrl: null });
  const [authError, setAuthError] = useState('');

  const [objects, setObjects] = useState([]);
  const [selectedObject, setSelectedObject] = useState('Account');
  const [currency, setCurrency] = useState(() => {
    try {
      const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
      if (saved && CURRENCY_OPTIONS.some((c) => c.code === saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'INR';
  });

  const [describe, setDescribe] = useState(null);
  const [selectedFields, setSelectedFields] = useState([]);
  const [showFieldPicker, setShowFieldPicker] = useState(false);

  const [records, setRecords] = useState([]);
  const [totalSize, setTotalSize] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [pageError, setPageError] = useState('');
  const [toast, setToast] = useState('');

  // Modal state
  const [recordModal, setRecordModal] = useState(null); // { mode: 'view' | 'create' | 'edit', record }
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const showToast = useCallback((message) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? '' : prev));
    }, 3500);
  }, []);

  // Check authentication status on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get('auth_error');
    if (errParam) {
      setAuthError(errParam);
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    getAuthStatus()
      .then((res) => {
        setAuth({
          loading: false,
          authenticated: Boolean(res.authenticated),
          user: res.user || null,
          instanceUrl: res.instanceUrl || null
        });
      })
      .catch(() => {
        setAuth({ loading: false, authenticated: false, user: null, instanceUrl: null });
      });
  }, []);

  // Load allowed objects when authenticated
  useEffect(() => {
    if (!auth.authenticated) return;
    fetchObjects()
      .then((res) => {
        if (res.objects?.length) {
          setObjects(res.objects);
        }
      })
      .catch((err) => setPageError(err.message));
  }, [auth.authenticated]);

  const loadObjectAndFirstPage = useCallback(
    async (objectName, customFields = null) => {
      setLoadingInitial(true);
      setPageError('');
      setRecords([]);
      setOffset(0);
      setHasMore(false);

      try {
        const describeRes = await fetchObjectFields(objectName);
        setDescribe(describeRes);

        const activeFields =
          customFields && customFields.length >= 5 && customFields.length <= 10
            ? customFields
            : describeRes.defaultFields;

        setSelectedFields(activeFields);

        const pageRes = await fetchObjectRecords(objectName, {
          fields: activeFields,
          offset: 0,
          limit: PAGE_SIZE
        });

        setRecords(pageRes.records || []);
        setTotalSize(pageRes.totalSize ?? 0);
        setOffset((pageRes.records || []).length);
        setHasMore(Boolean(pageRes.hasMore));
      } catch (err) {
        if (err.status === 401) {
          setAuth({ loading: false, authenticated: false, user: null, instanceUrl: null });
        } else {
          setPageError(err.message || 'Failed to load Salesforce object data.');
        }
      } finally {
        setLoadingInitial(false);
      }
    },
    []
  );

  // Trigger load whenever authenticated or selectedObject changes
  useEffect(() => {
    if (!auth.authenticated || !selectedObject) return;
    loadObjectAndFirstPage(selectedObject);
  }, [auth.authenticated, selectedObject, loadObjectAndFirstPage]);

  const handleLoadMore = useCallback(async () => {
    if (loadingInitial || loadingMore || !hasMore) return;
    setLoadingMore(true);

    try {
      const pageRes = await fetchObjectRecords(selectedObject, {
        fields: selectedFields,
        offset,
        limit: PAGE_SIZE
      });

      const incoming = pageRes.records || [];
      setRecords((prev) => {
        const seen = new Set(prev.map((r) => r.Id));
        const uniqueIncoming = incoming.filter((r) => !seen.has(r.Id));
        return [...prev, ...uniqueIncoming];
      });
      setTotalSize(pageRes.totalSize ?? totalSize);
      setOffset((prev) => prev + incoming.length);
      setHasMore(Boolean(pageRes.hasMore));
    } catch (err) {
      setPageError(err.message || 'Failed to load more records.');
    } finally {
      setLoadingMore(false);
    }
  }, [loadingInitial, loadingMore, hasMore, selectedObject, selectedFields, offset, totalSize]);

  const handleCurrencyChange = (nextCurrency) => {
    setCurrency(nextCurrency);
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, nextCurrency);
    } catch {
      // Ignore storage access errors
    }
  };

  const handleApplyFields = (newFields) => {
    setShowFieldPicker(false);
    loadObjectAndFirstPage(selectedObject, newFields);
  };

  const handleSaveRecord = async (payload) => {
    setModalSaving(true);
    setModalError('');

    try {
      if (recordModal.mode === 'create') {
        const res = await createRecord(selectedObject, payload);
        if (res.record) {
          setRecords((prev) => [res.record, ...prev]);
          setTotalSize((prev) => prev + 1);
          setOffset((prev) => prev + 1);
        }
        showToast(`${selectedObject} created successfully.`);
      } else if (recordModal.mode === 'edit' && recordModal.record?.Id) {
        if (Object.keys(payload).length === 0) {
          setRecordModal(null);
          return;
        }
        const res = await updateRecord(selectedObject, recordModal.record.Id, payload);
        if (res.record) {
          setRecords((prev) => prev.map((r) => (r.Id === res.record.Id ? res.record : r)));
        }
        showToast(`${selectedObject} updated successfully.`);
      }
      setRecordModal(null);
    } catch (err) {
      setModalError(err.message || 'Failed to save record.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.Id) return;
    setDeleting(true);
    setDeleteError('');

    try {
      await deleteRecord(selectedObject, deleteTarget.Id);
      setRecords((prev) => prev.filter((r) => r.Id !== deleteTarget.Id));
      setTotalSize((prev) => Math.max(0, prev - 1));
      setOffset((prev) => Math.max(0, prev - 1));
      setDeleteTarget(null);
      showToast(`${selectedObject} deleted.`);
    } catch (err) {
      setDeleteError(err.message || 'Failed to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  const handleLogout = async () => {
    await logoutSalesforce().catch(() => {});
    setAuth({ loading: false, authenticated: false, user: null, instanceUrl: null });
    setRecords([]);
    setDescribe(null);
  };

  if (auth.loading) {
    return (
      <div className="login-page">
        <div className="spinner" />
      </div>
    );
  }

  if (!auth.authenticated) {
    return <LoginView authError={authError} />;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <span className="logo-mark">SF</span>
          <div>
            <h1 className="app-title">Salesforce CRUD Explorer</h1>
            <p className="app-subtitle">
              {auth.user?.displayName ? `${auth.user.displayName} · ` : ''}
              {auth.instanceUrl}
            </p>
          </div>
        </div>

        <button type="button" className="btn btn-secondary" onClick={handleLogout}>
          Logout
        </button>
      </header>

      <main className="main-content">
        <section className="toolbar-card">
          <div className="toolbar-left-controls">
            <div className="toolbar-object-group">
              <label htmlFor="object-select" className="toolbar-label">
                Salesforce Standard Object
              </label>
              <select
                id="object-select"
                className="input select-object"
                value={selectedObject}
                onChange={(e) => setSelectedObject(e.target.value)}
              >
                {(objects.length
                  ? objects
                  : [
                      { name: 'Account', label: 'Account' },
                      { name: 'Opportunity', label: 'Opportunity' },
                      { name: 'Lead', label: 'Lead' },
                      { name: 'Contact', label: 'Contact' },
                      { name: 'Case', label: 'Case' }
                    ]
                ).map((obj) => (
                  <option key={obj.name} value={obj.name}>
                    {obj.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="toolbar-currency-group">
              <label htmlFor="currency-select" className="toolbar-label">
                Currency
              </label>
              <select
                id="currency-select"
                className="input select-currency"
                value={currency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="toolbar-actions">
            <span className="record-counter">
              {records.length} / {totalSize} loaded · {selectedFields.length} fields
            </span>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={!describe || loadingInitial}
              onClick={() => setShowFieldPicker(true)}
            >
              Fields ({selectedFields.length})
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={loadingInitial}
              onClick={() => loadObjectAndFirstPage(selectedObject, selectedFields)}
            >
              Refresh
            </button>

            <button
              type="button"
              className="btn btn-primary"
              disabled={!describe || loadingInitial}
              onClick={() => {
                setModalError('');
                setRecordModal({ mode: 'create', record: null });
              }}
            >
              + New {selectedObject}
            </button>
          </div>
        </section>

        {pageError && (
          <div className="alert alert-error" role="alert">
            {pageError}
          </div>
        )}

        <RecordTable
          objectName={selectedObject}
          fieldsMeta={describe?.fields || []}
          selectedFields={selectedFields}
          records={records}
          totalSize={totalSize}
          hasMore={hasMore}
          loadingInitial={loadingInitial}
          loadingMore={loadingMore}
          currency={currency}
          onLoadMore={handleLoadMore}
          onView={(rec) => {
            setModalError('');
            setRecordModal({ mode: 'view', record: rec });
          }}
          onEdit={(rec) => {
            setModalError('');
            setRecordModal({ mode: 'edit', record: rec });
          }}
          onDelete={(rec) => {
            setDeleteError('');
            setDeleteTarget(rec);
          }}
        />
      </main>

      {showFieldPicker && describe && (
        <FieldSelector
          allFields={describe.fields}
          selectedFields={selectedFields}
          defaultFields={describe.defaultFields}
          onApply={handleApplyFields}
          onClose={() => setShowFieldPicker(false)}
        />
      )}

      {recordModal && describe && (
        <RecordModal
          mode={recordModal.mode}
          objectName={selectedObject}
          record={recordModal.record}
          allFields={describe.fields}
          selectedFields={selectedFields}
          currency={currency}
          saving={modalSaving}
          error={modalError}
          onSwitchToEdit={(rec) => {
            setModalError('');
            setRecordModal({ mode: 'edit', record: rec });
          }}
          onSave={handleSaveRecord}
          onClose={() => !modalSaving && setRecordModal(null)}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          objectName={selectedObject}
          record={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onConfirm={handleConfirmDelete}
          onClose={() => !deleting && setDeleteTarget(null)}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
