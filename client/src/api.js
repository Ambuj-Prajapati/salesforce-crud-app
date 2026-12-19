async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed with status ${response.status}`);
    error.status = response.status;
    error.details = data.details;
    throw error;
  }
  return data;
}

export function getAuthStatus() {
  return requestJson('/auth/status');
}

export function logoutSalesforce() {
  return requestJson('/auth/logout', { method: 'POST' });
}

export function fetchObjects() {
  return requestJson('/api/objects');
}

export function fetchObjectFields(objectName) {
  return requestJson(`/api/objects/${encodeURIComponent(objectName)}/fields`);
}

export function fetchObjectRecords(objectName, { fields, offset = 0, limit = 20 }) {
  const params = new URLSearchParams({
    offset: String(offset),
    limit: String(limit)
  });
  if (fields?.length) {
    params.set('fields', fields.join(','));
  }
  return requestJson(`/api/objects/${encodeURIComponent(objectName)}/records?${params.toString()}`);
}

export function fetchSingleRecord(objectName, id) {
  return requestJson(
    `/api/objects/${encodeURIComponent(objectName)}/records/${encodeURIComponent(id)}`
  );
}

export function createRecord(objectName, payload) {
  return requestJson(`/api/objects/${encodeURIComponent(objectName)}/records`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateRecord(objectName, id, payload) {
  return requestJson(
    `/api/objects/${encodeURIComponent(objectName)}/records/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }
  );
}

export function deleteRecord(objectName, id) {
  return requestJson(
    `/api/objects/${encodeURIComponent(objectName)}/records/${encodeURIComponent(id)}`,
    {
      method: 'DELETE'
    }
  );
}
