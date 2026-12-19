import express from 'express';
import crypto from 'crypto';
import {
  buildAuthorizationUrl,
  exchangeCodeForToken,
  fetchUserIdentity,
  generatePkcePair
} from '../services/salesforce.js';

const router = express.Router();

function getRedirectTarget() {
  if (process.env.CLIENT_URL && process.env.NODE_ENV !== 'production') {
    return process.env.CLIENT_URL;
  }
  return '/';
}

/**
 * Initiates OAuth 2.0 Web Server Flow (with PKCE) via Salesforce External Client App.
 */
router.get('/login', (req, res) => {
  if (!process.env.SF_CLIENT_ID || !process.env.SF_CALLBACK_URL) {
    return res
      .status(500)
      .send('Missing SF_CLIENT_ID or SF_CALLBACK_URL in server environment configuration.');
  }

  const state = crypto.randomBytes(16).toString('hex');
  const { codeVerifier, codeChallenge } = generatePkcePair();

  req.session.oauthState = state;
  req.session.codeVerifier = codeVerifier;

  req.session.save((err) => {
    if (err) {
      return res.status(500).send('Failed to initialize login session.');
    }
    const authUrl = buildAuthorizationUrl({ state, codeChallenge });
    return res.redirect(authUrl);
  });
});

/**
 * Handles Salesforce OAuth 2.0 callback, exchanges authorization code for tokens,
 * and stores tokens inside the server-side HTTP-only session.
 */
router.get('/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;
  const redirectBase = getRedirectTarget();

  if (error) {
    const msg = encodeURIComponent(error_description || error);
    return res.redirect(`${redirectBase}?auth_error=${msg}`);
  }

  if (!code || !state || state !== req.session.oauthState) {
    const msg = encodeURIComponent('Invalid or expired OAuth state. Please try logging in again.');
    return res.redirect(`${redirectBase}?auth_error=${msg}`);
  }

  try {
    const codeVerifier = req.session.codeVerifier;
    delete req.session.oauthState;
    delete req.session.codeVerifier;

    const tokenData = await exchangeCodeForToken(String(code), codeVerifier);

    req.session.sfAuth = {
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || null,
      instanceUrl: tokenData.instance_url,
      idUrl: tokenData.id || null,
      issuedAt: tokenData.issued_at || Date.now()
    };

    try {
      const identity = await fetchUserIdentity(req.session.sfAuth);
      if (identity) {
        req.session.sfUser = {
          displayName: identity.display_name || identity.username,
          username: identity.username,
          email: identity.email,
          organizationId: identity.organization_id
        };
      }
    } catch {
      // Identity scope is optional; proceed even if openid/id scope was omitted
      req.session.sfUser = null;
    }

    return req.session.save((saveErr) => {
      if (saveErr) {
        return res.redirect(`${redirectBase}?auth_error=${encodeURIComponent('Session save failed')}`);
      }
      return res.redirect(redirectBase);
    });
  } catch (err) {
    const msg = encodeURIComponent(err.message || 'OAuth token exchange failed');
    return res.redirect(`${redirectBase}?auth_error=${msg}`);
  }
});

/**
 * Returns current OAuth authentication status and basic user metadata (never exposes tokens).
 */
router.get('/status', (req, res) => {
  const isAuthenticated = Boolean(req.session?.sfAuth?.accessToken);
  res.json({
    authenticated: isAuthenticated,
    instanceUrl: isAuthenticated ? req.session.sfAuth.instanceUrl : null,
    user: isAuthenticated ? req.session.sfUser || null : null
  });
});

/**
 * Logs out by destroying the server session.
 */
router.post('/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to log out cleanly.' });
    }
    res.clearCookie('sf.sid');
    return res.json({ ok: true });
  });
});

export default router;
