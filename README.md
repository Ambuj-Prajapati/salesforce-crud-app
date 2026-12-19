# Salesforce CRUD Explorer (Assignment #1)

Full-stack web application built with **React (Webpack)** and **Node.js (Express)** that authenticates with Salesforce via **OAuth 2.0 (External Client App + PKCE)** and executes full **CRUD** operations across 5 Salesforce Standard Objects (`Account`, `Opportunity`, `Lead`, `Contact`, and `Case`).

## Features
- **Salesforce OAuth 2.0 Login**: Uses External Client App Web Server Flow (with PKCE and automatic refresh token handling) stored securely in HTTP-only server sessions.
- **Central Object Selector**: Switch between `Account`, `Opportunity`, `Lead`, `Contact`, and `Case`.
- **Dynamic Fields (5–10)**: Fetches object schema dynamically via the Salesforce SObject Describe REST API and lets you customize between **5 and 10** displayed fields.
- **Infinite Scroll Pagination**: Loads **20 records at a time** via SOQL `LIMIT 20 OFFSET` and automatically loads the next 20 records on scroll end.
- **Full CRUD UI**: Create, View, Update, and Delete records directly from dynamic modals generated from Salesforce field metadata (`picklist`, `date`, `datetime`, `currency`, `boolean`, `textarea`, etc.).

---

## Prerequisites
- **Node.js 18+** and **npm**
- A **Salesforce Developer Org** with an **External Client App** (OAuth enabled)

---

## Local Setup

1. **Install dependencies** (from the project root):
   ```bash
   npm run render-build
   ```
   *(Or install separately: `npm install` and `npm --prefix client install`.)*

2. **Configure environment variables**:
   Open `.env` (copied from `.env.example`) and replace the two Salesforce values with your External Client App's **Consumer Key** and **Consumer Secret**:
   ```env
   PORT=5000
   NODE_ENV=development
   CLIENT_URL=http://localhost:5173
   SESSION_SECRET=replace_with_a_long_random_secret_string
   SF_CLIENT_ID=your_salesforce_consumer_key
   SF_CLIENT_SECRET=your_salesforce_consumer_secret
   SF_CALLBACK_URL=http://localhost:5000/auth/callback
   SF_LOGIN_URL=https://login.salesforce.com
   SF_API_VERSION=v60.0
   ```

3. **Run in development mode**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API & OAuth Callback: `http://localhost:5000`
   - Open **`http://localhost:5173`** and click **Login to Salesforce**.

---

## Free Deployment on Render

1. Push this repository to **GitHub** (`.gitignore` already excludes `.env` and `node_modules`).
2. In [Render](https://render.com), click **New + → Web Service** (or **Blueprint** using `render.yaml`) and connect your GitHub repo.
3. Configure:
   - **Build Command:** `npm run render-build`
   - **Start Command:** `npm start`
4. Add Environment Variables in Render:
   - `NODE_ENV` = `production`
   - `SESSION_SECRET` = *(any long random string)*
   - `SF_CLIENT_ID` = *(your Salesforce Consumer Key)*
   - `SF_CLIENT_SECRET` = *(your Salesforce Consumer Secret)*
   - `SF_CALLBACK_URL` = `https://<your-render-service>.onrender.com/auth/callback`
   - `SF_LOGIN_URL` = `https://login.salesforce.com`
   - `SF_API_VERSION` = `v60.0`
5. In Salesforce **Setup → External Client App Manager → your app → Edit Settings → OAuth Settings**, add `https://<your-render-service>.onrender.com/auth/callback` on a new line under **Callback URL** and save.
