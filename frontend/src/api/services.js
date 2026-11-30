// ─────────────────────────────────────────────────────────────────────────────
// src/api/services.js – Live REST API client (Zero mock/fallback data)
// ─────────────────────────────────────────────────────────────────────────────

const BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'hydrawash_token';
const ROLE_KEY = 'hydrawash_role';

export function getAuthToken() {
  return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
}

export function getAuthRole() {
  if (typeof localStorage === 'undefined') return 'customer';
  return localStorage.getItem(ROLE_KEY) || 'customer';
}

export function setAuthToken(token, role = 'customer') {
  if (typeof localStorage === 'undefined') return;
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(ROLE_KEY, role);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(ROLE_KEY);
  }
}

async function apiRequest(path, { method = 'GET', body, auth = false, timeout = 8000 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getAuthToken();
  const currentRole = getAuthRole();
  const shouldAttachAuth = auth === true ? Boolean(token) : auth === 'customer' ? Boolean(token && currentRole === 'customer') : false;
  if (shouldAttachAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
  } catch (networkErr) {
    const msg = networkErr?.name === 'TimeoutError'
      ? 'Server request timed out. Make sure MySQL and the HydraWash backend server are running.'
      : 'Cannot reach the HydraWash backend API. Start the backend server with "npm start" or "npm run dev".';
    const err = new Error(msg);
    err.status = 0;
    throw err;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const fallbackMsg = res.status === 500 && !data
      ? 'Cannot reach the HydraWash backend API on port 3000. Start it with "npm start" or "npm run dev".'
      : `Request failed (${res.status})`;
    const err = new Error(data?.error || fallbackMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function fetchServices() {
  return apiRequest('/api/services');
}

export function fetchStats() {
  return apiRequest('/api/stats');
}

export function fetchTrackOrder(id) {
  return apiRequest(`/api/track/${encodeURIComponent(id)}`);
}

export function fetchMetaCampuses() {
  return apiRequest('/api/meta/campuses');
}

export function fetchMetaItems() {
  return apiRequest('/api/meta/items');
}

export function fetchMetaPlans() {
  return apiRequest('/api/meta/plans');
}

export function registerStudent(payload) {
  return apiRequest('/api/register', { method: 'POST', body: payload });
}

export function loginStudent(payload) {
  return apiRequest('/api/auth/login', { method: 'POST', body: payload });
}

export function loginStaff(payload) {
  return apiRequest('/api/auth/staff/login', { method: 'POST', body: payload });
}

export function fetchMe() {
  return apiRequest('/api/me', { auth: true });
}

export function fetchMyHome() {
  return apiRequest('/api/me/home', { auth: true });
}

export function fetchMyOrders({ status = '', q = '', page = 1, limit = 15 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status) params.set('status', status);
  if (q) params.set('q', q);
  return apiRequest(`/api/orders?${params.toString()}`, { auth: true });
}

export function fetchMyOrderDetail(code) {
  return apiRequest(`/api/orders/${encodeURIComponent(code)}`, { auth: true });
}

export function fetchMyNotifications() {
  return apiRequest('/api/notifications', { auth: true });
}

export function markAllNotificationsRead() {
  return apiRequest('/api/notifications/read-all', { method: 'PATCH', auth: true });
}

export function fetchMyComplaints() {
  return apiRequest('/api/complaints', { auth: true });
}

export function updateMyProfile(payload) {
  return apiRequest('/api/me', { method: 'PATCH', body: payload, auth: true });
}

export function requestAccountDeletion(reason) {
  return apiRequest('/api/me/deletion-request', { method: 'POST', body: { reason }, auth: true });
}

export function bookDropoff(payload) {
  return apiRequest('/api/book', { method: 'POST', body: payload, auth: 'customer' });
}

export function fileComplaint(payload) {
  return apiRequest('/api/complaints', { method: 'POST', body: payload, auth: 'customer' });
}

export function fetchAdminOrders({ status = '', q = '', page = 1, limit = 25 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status) params.set('status', status);
  if (q) params.set('q', q);
  return apiRequest(`/api/admin/orders?${params.toString()}`, { auth: true });
}

export function fetchAdminOrderDetail(code) {
  return apiRequest(`/api/admin/orders/${encodeURIComponent(code)}`, { auth: true });
}

export function updateAdminOrderStatus(code, payload) {
  return apiRequest(`/api/admin/orders/${encodeURIComponent(code)}/status`, {
    method: 'PATCH',
    body: payload,
    auth: true,
  });
}

export function deleteAdminOrder(code) {
  return apiRequest(`/api/admin/orders/${encodeURIComponent(code)}`, {
    method: 'DELETE',
    auth: true,
  });
}

export function scanAdminOrderQr(qrData) {
  return apiRequest('/api/admin/orders/scan-qr', {
    method: 'POST',
    body: { qr_data: qrData },
    auth: true,
  });
}

export function fetchAdminCustomers({ q = '', page = 1, limit = 50 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (q) params.set('q', q);
  return apiRequest(`/api/admin/customers?${params.toString()}`, { auth: true });
}

export function fetchAdminComplaints() {
  return apiRequest('/api/admin/complaints', { auth: true });
}

export function updateAdminComplaintStatus(id, payload) {
  return apiRequest(`/api/admin/complaints/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
    auth: true,
  });
}
