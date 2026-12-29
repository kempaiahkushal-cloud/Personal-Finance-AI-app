// Thin API client for the Express backend. Uses the Vite proxy (/api -> :5000)
// and attaches the JWT from localStorage to every request.

const BASE = '/api';
const TOKEN_KEY = 'finance.token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

// Broadcast a forced logout (expired/invalid token) so the AuthProvider reacts.
function forceLogout() {
  setToken(null);
  window.dispatchEvent(new Event('auth:logout'));
}

async function req(path, opts = {}) {
  const token = getToken();
  const res = await fetch(BASE + path, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...opts,
  });
  if (res.status === 401) {
    forceLogout();
    throw new Error('Your session expired. Please sign in again.');
  }
  if (!res.ok) {
    let detail;
    try { detail = (await res.json()).error; } catch { detail = res.statusText; }
    throw new Error(detail || `Request failed: ${res.status}`);
  }
  // 204 / empty bodies
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // ---- auth ----
  signup: (body) => req('/auth/signup', { method: 'POST', body: JSON.stringify(body) }),
  login: (body) => req('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  me: () => req('/auth/me'),
  updateMe: (body) => req('/auth/me', { method: 'PATCH', body: JSON.stringify(body) }),

  // ---- categories ----
  listCategories: () => req('/categories'),
  createCategory: (body) => req('/categories', { method: 'POST', body: JSON.stringify(body) }),
  deleteCategory: (id) => req(`/categories/${id}`, { method: 'DELETE' }),

  // ---- transactions (scoped to the authed user server-side) ----
  listTransactions: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return req(`/transactions${qs ? `?${qs}` : ''}`);
  },
  createTransaction: (body) => req('/transactions', { method: 'POST', body: JSON.stringify(body) }),
  updateTransaction: (id, body) =>
    req(`/transactions/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteTransaction: (id) => req(`/transactions/${id}`, { method: 'DELETE' }),
  summary: () => req('/transactions/summary'),

  // ---- accounts ----
  listAccounts: () => req('/accounts'),
  createAccount: (body) => req('/accounts', { method: 'POST', body: JSON.stringify(body) }),
  updateAccount: (id, body) => req(`/accounts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteAccount: (id) => req(`/accounts/${id}`, { method: 'DELETE' }),

  // ---- anomalies + recurring ----
  anomalies: () => req('/transactions/anomalies'),
  runRecurring: () => req('/transactions/run-recurring', { method: 'POST', body: '{}' }),

  // ---- budgets ----
  listBudgets: (month) => req(`/budgets${month ? `?month=${month}` : ''}`),
  upsertBudget: (body) => req('/budgets', { method: 'POST', body: JSON.stringify(body) }),
  updateBudget: (id, body) => req(`/budgets/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteBudget: (id) => req(`/budgets/${id}`, { method: 'DELETE' }),

  // ---- goals ----
  listGoals: () => req('/goals'),
  createGoal: (body) => req('/goals', { method: 'POST', body: JSON.stringify(body) }),
  updateGoal: (id, body) => req(`/goals/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteGoal: (id) => req(`/goals/${id}`, { method: 'DELETE' }),

  // ---- insights ----
  forecast: () => req('/insights/forecast', { method: 'POST', body: JSON.stringify({}) }),
  latestInsight: () => req('/insights/latest'),
  mlModel: () => req('/insights/model'),
};
