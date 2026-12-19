import React from 'react';

export default function LoginView({ authError }) {
  const handleLogin = () => {
    window.location.href = '/auth/login';
  };

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="brand-badge">Salesforce OAuth 2.0</div>
        <h1>Salesforce CRUD Explorer</h1>
        <p className="login-subtitle">
          Connect your Salesforce Developer Org via External Client App OAuth 2.0 to
          browse, create, update, and delete standard object records.
        </p>

        {authError && (
          <div className="alert alert-error" role="alert">
            <strong>Authentication failed:</strong> {authError}
          </div>
        )}

        <button type="button" className="btn btn-primary btn-lg" onClick={handleLogin}>
          Login to Salesforce
        </button>

        <div className="login-features">
          <div className="feature-item">
            <span className="feature-dot" />
            <span>Supports Account, Opportunity, Lead, Contact &amp; Case</span>
          </div>
          <div className="feature-item">
            <span className="feature-dot" />
            <span>Dynamic 5–10 fields via Salesforce SObject Describe API</span>
          </div>
          <div className="feature-item">
            <span className="feature-dot" />
            <span>20-record infinite scroll pagination &amp; full CRUD modals</span>
          </div>
        </div>
      </div>
    </div>
  );
}
