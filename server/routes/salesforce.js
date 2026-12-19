import express from 'express';
import {
  ALLOWED_OBJECT_NAMES,
  ALLOWED_OBJECTS,
  PAGE_SIZE
} from '../config/objects.js';
import {
  getObjectDescribe,
  queryObjectRecords,
  resolveSelectedFields,
  salesforceRequest
} from '../services/salesforce.js';

const router = express.Router();

function requireSalesforceAuth(req, res, next) {
  if (!req.session?.sfAuth?.accessToken) {
    return res.status(401).json({ error: 'Authentication required. Please log in to Salesforce.' });
  }
  return next();
}

function validateObjectName(req, res, next) {
  const { objectName } = req.params;
  if (!ALLOWED_OBJECT_NAMES.has(objectName)) {
    return res.status(400).json({
      error: `Unsupported object "${objectName}". Allowed objects: ${[...ALLOWED_OBJECT_NAMES].join(', ')}`
    });
  }
  return next();
}

/**
 * Sanitizes create/update payloads against Describe metadata and converts empty strings to null.
 */
function buildWritePayload(describeData, rawBody, mode) {
  const fieldMap = new Map(describeData.fields.map((f) => [f.name, f]));
  const payload = {};

  for (const [key, rawValue] of Object.entries(rawBody || {})) {
    const meta = fieldMap.get(key);
    if (!meta) continue;
    if (mode === 'create' && !meta.createable) continue;
    if (mode === 'update' && !meta.updateable) continue;

    if (rawValue === '' || rawValue === undefined) {
      payload[key] = null;
    } else if (meta.type === 'boolean') {
      payload[key] = Boolean(rawValue);
    } else if (['int', 'double', 'currency', 'percent'].includes(meta.type)) {
      const num = Number(rawValue);
      payload[key] = Number.isNaN(num) ? null : num;
    } else {
      payload[key] = rawValue;
    }
  }

  return payload;
}

router.use(requireSalesforceAuth);

/**
 * GET /api/objects - Returns the 5 required Salesforce standard objects.
 */
router.get('/objects', (req, res) => {
  res.json({
    objects: ALLOWED_OBJECTS.map(({ name, label }) => ({ name, label }))
  });
});

/**
 * GET /api/objects/:objectName/fields - Returns dynamic field metadata from Salesforce Describe API.
 */
router.get('/objects/:objectName/fields', validateObjectName, async (req, res, next) => {
  try {
    const describe = await getObjectDescribe(req.session.sfAuth, req.params.objectName);
    return req.session.save(() => res.json(describe));
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/objects/:objectName/records - Paginated query (20 records per page).
 */
router.get('/objects/:objectName/records', validateObjectName, async (req, res, next) => {
  try {
    const { objectName } = req.params;
    const offset = Number.parseInt(req.query.offset, 10) || 0;
    const limit = Number.parseInt(req.query.limit, 10) || PAGE_SIZE;

    const describe = await getObjectDescribe(req.session.sfAuth, objectName);
    const selectedFields = resolveSelectedFields(describe, req.query.fields);

    const result = await queryObjectRecords(
      req.session.sfAuth,
      objectName,
      selectedFields,
      offset,
      limit
    );

    return req.session.save(() =>
      res.json({
        ...result,
        selectedFields
      })
    );
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/objects/:objectName/records/:id - View a single record by Id.
 */
router.get('/objects/:objectName/records/:id', validateObjectName, async (req, res, next) => {
  try {
    const { objectName, id } = req.params;
    const record = await salesforceRequest(req.session.sfAuth, `/sobjects/${objectName}/${encodeURIComponent(id)}`);
    const { attributes, ...cleanRecord } = record || {};
    return req.session.save(() => res.json({ record: cleanRecord }));
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/objects/:objectName/records - Create a new Salesforce record.
 */
router.post('/objects/:objectName/records', validateObjectName, async (req, res, next) => {
  try {
    const { objectName } = req.params;
    const describe = await getObjectDescribe(req.session.sfAuth, objectName);
    const payload = buildWritePayload(describe, req.body, 'create');

    const created = await salesforceRequest(req.session.sfAuth, `/sobjects/${objectName}`, {
      method: 'POST',
      body: payload
    });

    const record = await salesforceRequest(
      req.session.sfAuth,
      `/sobjects/${objectName}/${encodeURIComponent(created.id)}`
    );
    const { attributes, ...cleanRecord } = record || {};

    return req.session.save(() => res.status(201).json({ id: created.id, record: cleanRecord }));
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/objects/:objectName/records/:id - Update an existing Salesforce record.
 */
router.patch('/objects/:objectName/records/:id', validateObjectName, async (req, res, next) => {
  try {
    const { objectName, id } = req.params;
    const describe = await getObjectDescribe(req.session.sfAuth, objectName);
    const payload = buildWritePayload(describe, req.body, 'update');

    await salesforceRequest(req.session.sfAuth, `/sobjects/${objectName}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload
    });

    const record = await salesforceRequest(
      req.session.sfAuth,
      `/sobjects/${objectName}/${encodeURIComponent(id)}`
    );
    const { attributes, ...cleanRecord } = record || {};

    return req.session.save(() => res.json({ record: cleanRecord }));
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/objects/:objectName/records/:id - Delete a Salesforce record.
 */
router.delete('/objects/:objectName/records/:id', validateObjectName, async (req, res, next) => {
  try {
    const { objectName, id } = req.params;
    await salesforceRequest(req.session.sfAuth, `/sobjects/${objectName}/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return req.session.save(() => res.json({ ok: true, id }));
  } catch (err) {
    return next(err);
  }
});

export default router;
