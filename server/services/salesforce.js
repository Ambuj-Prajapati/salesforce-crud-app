import crypto from 'crypto';
import { getObjectConfig, MAX_SELECTED_FIELDS, MIN_SELECTED_FIELDS } from '../config/objects.js';

const API_VERSION = process.env.SF_API_VERSION || 'v60.0';
const LOGIN_URL = (process.env.SF_LOGIN_URL || 'https://login.salesforce.com').replace(/\/+$/, '');

// Cache describe metadata in memory per org + object for 5 minutes to speed up pagination & forms
const describeCache = new Map();
const DESCRIBE_TTL_MS = 5 * 60 * 1000;

/**
 * Generates PKCE verifier and S256 challenge so OAuth works whether
 * "Require PKCE" is enabled or disabled on the External Client App.
 */
export function generatePkcePair() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildAuthorizationUrl({ state, codeChallenge }) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.SF_CLIENT_ID || '',
    redirect_uri: process.env.SF_CALLBACK_URL || '',
    scope: 'api refresh_token openid profile email',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'login'
  });
  return `${LOGIN_URL}/services/oauth2/authorize?${params.toString()}`;
}

async function postOAuthToken(paramsObj) {
  const body = new URLSearchParams(paramsObj);
  const response = await fetch(`${LOGIN_URL}/services/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body: body.toString()
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error_description || data.error || 'Salesforce OAuth token request failed';
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }
  return data;
}

export async function exchangeCodeForToken(code, codeVerifier) {
  const params = {
    grant_type: 'authorization_code',
    code,
    client_id: process.env.SF_CLIENT_ID || '',
    client_secret: process.env.SF_CLIENT_SECRET || '',
    redirect_uri: process.env.SF_CALLBACK_URL || ''
  };
  if (codeVerifier) {
    params.code_verifier = codeVerifier;
  }
  return postOAuthToken(params);
}

export async function refreshAccessToken(refreshToken) {
  return postOAuthToken({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: process.env.SF_CLIENT_ID || '',
    client_secret: process.env.SF_CLIENT_SECRET || ''
  });
}

export async function fetchUserIdentity(sessionAuth) {
  if (!sessionAuth?.idUrl) return null;
  const res = await salesforceRequest(sessionAuth, sessionAuth.idUrl, { isAbsoluteUrl: true });
  return res;
}

/**
 * Executes a Salesforce REST API request using the session's OAuth token,
 * automatically refreshing the access token once if Salesforce returns 401.
 */
export async function salesforceRequest(sessionAuth, pathOrUrl, options = {}) {
  if (!sessionAuth?.accessToken || !sessionAuth?.instanceUrl) {
    const err = new Error('Not authenticated with Salesforce');
    err.status = 401;
    throw err;
  }

  const targetUrl = options.isAbsoluteUrl
    ? pathOrUrl
    : `${sessionAuth.instanceUrl.replace(/\/+$/, '')}/services/data/${API_VERSION}${pathOrUrl}`;

  const execute = async (token) => {
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    };

    return fetch(targetUrl, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
  };

  let response = await execute(sessionAuth.accessToken);

  if (response.status === 401 && sessionAuth.refreshToken) {
    const refreshed = await refreshAccessToken(sessionAuth.refreshToken);
    sessionAuth.accessToken = refreshed.access_token;
    if (refreshed.instance_url) {
      sessionAuth.instanceUrl = refreshed.instance_url;
    }
    response = await execute(sessionAuth.accessToken);
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    let message = 'Salesforce API error';
    if (Array.isArray(data) && data[0]?.message) {
      message = data[0].message;
    } else if (data?.message) {
      message = data.message;
    } else if (data?.error_description) {
      message = data.error_description;
    }
    const err = new Error(message);
    err.status = response.status;
    err.details = data;
    throw err;
  }

  return data;
}

const SUPPORTED_FIELD_TYPES = new Set([
  'string',
  'textarea',
  'picklist',
  'multipicklist',
  'boolean',
  'int',
  'double',
  'currency',
  'percent',
  'date',
  'datetime',
  'email',
  'phone',
  'url',
  'id',
  'reference'
]);

/**
 * Retrieves and normalizes SObject describe metadata so the UI can render
 * dynamic columns (5-10 fields) and dynamic Create/Edit inputs.
 */
export async function getObjectDescribe(sessionAuth, objectName) {
  const cacheKey = `${sessionAuth.instanceUrl}:${objectName}`;
  const cached = describeCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < DESCRIBE_TTL_MS) {
    return cached.data;
  }

  const raw = await salesforceRequest(sessionAuth, `/sobjects/${objectName}/describe`);
  const config = getObjectConfig(objectName);

  const fields = raw.fields
    .filter((f) => SUPPORTED_FIELD_TYPES.has(f.type))
    .map((f) => ({
      name: f.name,
      label: f.label,
      type: f.type,
      length: f.length,
      createable: Boolean(f.createable),
      updateable: Boolean(f.updateable),
      nillable: Boolean(f.nillable),
      defaultedOnCreate: Boolean(f.defaultedOnCreate),
      requiredOnCreate: Boolean(f.createable && !f.nillable && !f.defaultedOnCreate),
      sortable: Boolean(f.sortable),
      picklistValues: Array.isArray(f.picklistValues)
        ? f.picklistValues
            .filter((p) => p.active)
            .map((p) => ({ label: p.label, value: p.value }))
        : []
    }));

  const fieldMap = new Map(fields.map((f) => [f.name, f]));

  // Build default 5-10 fields from curated config, keeping only fields present in org
  let defaultFields = (config?.defaultFields || []).filter((name) => fieldMap.has(name));
  if (defaultFields.length < MIN_SELECTED_FIELDS) {
    for (const f of fields) {
      if (!defaultFields.includes(f.name) && f.name !== 'Id') {
        defaultFields.push(f.name);
      }
      if (defaultFields.length >= MIN_SELECTED_FIELDS) break;
    }
  }
  defaultFields = defaultFields.slice(0, MAX_SELECTED_FIELDS);

  const normalized = {
    name: raw.name,
    label: raw.label,
    labelPlural: raw.labelPlural,
    createable: Boolean(raw.createable),
    updateable: Boolean(raw.updateable),
    deletable: Boolean(raw.deletable),
    fields,
    defaultFields
  };

  describeCache.set(cacheKey, { timestamp: Date.now(), data: normalized });
  return normalized;
}

/**
 * Validates requested fields against SObject describe metadata and ensures 5-10 fields.
 */
export function resolveSelectedFields(describeData, requestedFieldsParam) {
  const validFieldNames = new Set(describeData.fields.map((f) => f.name));
  let selected = [];

  if (requestedFieldsParam) {
    selected = String(requestedFieldsParam)
      .split(',')
      .map((s) => s.trim())
      .filter((name) => name && name !== 'Id' && validFieldNames.has(name));
  }

  // Deduplicate while preserving order
  selected = [...new Set(selected)];

  if (selected.length < MIN_SELECTED_FIELDS || selected.length > MAX_SELECTED_FIELDS) {
    selected = [...describeData.defaultFields];
  }

  return selected;
}

/**
 * Queries 20 records at a time with SOQL LIMIT + OFFSET for smooth infinite scroll,
 * plus exact total record count.
 */
export async function queryObjectRecords(sessionAuth, objectName, selectedFields, offset = 0, limit = 20) {
  const safeOffset = Math.max(0, Math.min(2000, Number.parseInt(offset, 10) || 0));
  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 20));

  const queryFields = [...new Set(['Id', ...selectedFields])];
  const soql = `SELECT ${queryFields.join(', ')} FROM ${objectName} ORDER BY CreatedDate DESC, Id DESC LIMIT ${safeLimit} OFFSET ${safeOffset}`;
  const countSoql = `SELECT COUNT() FROM ${objectName}`;

  const [recordsRes, countRes] = await Promise.all([
    salesforceRequest(sessionAuth, `/query?q=${encodeURIComponent(soql)}`),
    salesforceRequest(sessionAuth, `/query?q=${encodeURIComponent(countSoql)}`)
  ]);

  const records = (recordsRes?.records || []).map(({ attributes, ...rest }) => rest);
  const totalSize = countRes?.totalSize ?? records.length;
  const hasMore = records.length === safeLimit && safeOffset + records.length < Math.min(totalSize, 2000 + safeLimit);

  return {
    records,
    totalSize,
    offset: safeOffset,
    limit: safeLimit,
    hasMore
  };
}
