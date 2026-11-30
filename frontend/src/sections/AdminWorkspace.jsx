import { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
  Users,
  Package,
  Pencil,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Lock,
  RefreshCw,
  ArrowLeftRight,
  MessageSquareWarning,
  Search,
  Shirt,
  UserCheck,
} from 'lucide-react';
import QrScannerPanel from '../components/QrScannerPanel';
import {
  loginStaff,
  getStaffSession,
  setStaffAuthToken,
  fetchAdminOrders,
  fetchAdminOrderDetail,
  updateAdminOrderStatus,
  deleteAdminOrder,
  scanAdminOrderQr,
  fetchAdminCustomers,
  fetchAdminComplaints,
  updateAdminComplaintStatus,
} from '../api/services';

const STATUS_BADGE = {
  Created: 'bg-[#F4F1EA]/10 text-[#F4F1EA] border-[#F4F1EA]/25',
  Pending: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  Accepted: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  Ready: 'bg-[#FF7A1A]/20 text-[#FF7A1A] border-[#FF7A1A]/45',
  Delivered: 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/40',
  Reverted: 'bg-red-500/15 text-red-400 border-red-500/35',
};

const EDIT_STATUS_RANK = {
  Created: 0,
  Pending: 1,
  Accepted: 2,
  Ready: 3,
  Delivered: 4,
};

export default function AdminWorkspace({
  stats,
  onSwitchToUser,
  onRefreshStats,
}) {
  const [staffSession, setStaffSession] = useState(() => getStaffSession());
  const [adminTab, setAdminTab] = useState('orders'); // 'orders' | 'people' | 'complaints'
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [actionSuccess, setActionSuccess] = useState(null);

  const [orderFilter, setOrderFilter] = useState({ status: '', q: '' });
  const [peopleSearch, setPeopleSearch] = useState('');

  // Selected order details drawer
  const [selectedOrderCode, setSelectedOrderCode] = useState(null);
  const [selectedOrderDetail, setSelectedOrderDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Edit / Delete inline row states
  const [editingOrderCode, setEditingOrderCode] = useState(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState(null);
  const [busyOrderCode, setBusyOrderCode] = useState(null);

  // QR Scanner modal/panel state
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanningBusy, setScanningBusy] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [scanError, setScanError] = useState(null);

  // Inline Staff Login Form when not signed in
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [loginError, setLoginError] = useState(null);

  const handleStaffLogout = useCallback(() => {
    setStaffAuthToken(null);
    setStaffSession(null);
    setOrders([]);
    setCustomers([]);
    setComplaints([]);
    setSelectedOrderCode(null);
    setSelectedOrderDetail(null);
    setEditingOrderCode(null);
    setConfirmDeleteCode(null);
    setScannerOpen(false);
    setScanResult(null);
    setScanError(null);
    setActionError(null);
    setActionSuccess(null);
    setLoginForm({ email: '', password: '' });
    setLoginError(null);
  }, []);

  const loadAllAdminData = useCallback(async (filters = orderFilter, qPeople = peopleSearch) => {
    if (!staffSession) return;
    setLoading(true);
    setActionError(null);
    try {
      const [ordRes, custRes, compRes] = await Promise.all([
        fetchAdminOrders({ status: filters.status, q: filters.q, limit: 50 }),
        fetchAdminCustomers({ q: qPeople, limit: 50 }).catch(() => []),
        fetchAdminComplaints().catch(() => []),
      ]);
      setOrders(Array.isArray(ordRes?.orders) ? ordRes.orders : []);
      setCustomers(Array.isArray(custRes) ? custRes : []);
      setComplaints(Array.isArray(compRes) ? compRes : []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        handleStaffLogout();
      } else {
        setActionError(err.message || 'Could not load admin workspace data.');
      }
    } finally {
      setLoading(false);
    }
  }, [staffSession, orderFilter, peopleSearch, handleStaffLogout]);

  useEffect(() => {
    if (staffSession) {
      loadAllAdminData(orderFilter, peopleSearch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffSession]);

  useEffect(() => {
    const onStorageSync = (e) => {
      if (e.key === 'hydrawash_staff_token' || e.key === 'hydrawash_staff' || e.key === null) {
        setStaffSession(getStaffSession());
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  const handleSelectOrder = async (orderCode) => {
    setSelectedOrderCode(orderCode);
    setDetailLoading(true);
    setActionError(null);
    try {
      const detail = await fetchAdminOrderDetail(orderCode);
      setSelectedOrderDetail(detail);
    } catch (err) {
      setActionError(err.message || 'Could not load order details.');
      setSelectedOrderDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleEditStatus = async (orderCode, nextStatus) => {
    setBusyOrderCode(orderCode);
    setActionError(null);
    setActionSuccess(null);
    try {
      let note = `Updated to ${nextStatus} from Admin Console`;
      if (nextStatus === 'Reverted') {
        const reason = window.prompt(`Reason for reverting Order #${orderCode}:`);
        if (!reason || !reason.trim()) {
          setBusyOrderCode(null);
          return;
        }
        note = reason.trim();
      }
      await updateAdminOrderStatus(orderCode, {
        status: nextStatus,
        note,
        cascade: true,
      });
      setEditingOrderCode(null);
      setActionSuccess(`Order #${orderCode} updated to ${nextStatus}.`);
      await loadAllAdminData(orderFilter, peopleSearch);
      if (selectedOrderCode === orderCode) {
        await handleSelectOrder(orderCode);
      }
      onRefreshStats?.();
    } catch (err) {
      setActionError(err.message || 'Could not update order status.');
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleDeleteOrder = async (orderCode) => {
    setBusyOrderCode(orderCode);
    setActionError(null);
    setActionSuccess(null);
    try {
      await deleteAdminOrder(orderCode);
      setConfirmDeleteCode(null);
      if (editingOrderCode === orderCode) setEditingOrderCode(null);
      if (selectedOrderCode === orderCode) {
        setSelectedOrderCode(null);
        setSelectedOrderDetail(null);
      }
      setActionSuccess(`Order #${orderCode} deleted.`);
      await loadAllAdminData(orderFilter, peopleSearch);
      onRefreshStats?.();
    } catch (err) {
      setActionError(err.message || 'Could not delete order.');
    } finally {
      setBusyOrderCode(null);
    }
  };

  const handleQrDetected = async (qrData) => {
    setScanningBusy(true);
    setScanError(null);
    setScanResult(null);
    try {
      const res = await scanAdminOrderQr(qrData);
      setScanResult(res);
      setActionSuccess(res.message || `Order #${res.order_code} marked Delivered.`);
      if (res.order) {
        setSelectedOrderCode(res.order.order_code);
        setSelectedOrderDetail(res.order);
      }
      await loadAllAdminData(orderFilter, peopleSearch);
      onRefreshStats?.();
    } catch (err) {
      setScanError(err.message || 'QR verification failed.');
    } finally {
      setScanningBusy(false);
    }
  };

  const handleStaffSignIn = async (e) => {
    e.preventDefault();
    const email = loginForm.email.trim().toLowerCase();
    const password = loginForm.password;
    if (!email || !password) {
      setLoginError('Please enter staff email and password.');
      return;
    }
    setLoginError(null);
    setLoginSubmitting(true);
    try {
      const data = await loginStaff({ email, password });
      const staffInfo = { name: data.name, role: data.role, email };
      setStaffAuthToken(data.token, staffInfo);
      setLoginForm({ email: '', password: '' });
      setStaffSession(staffInfo);
    } catch (err) {
      setLoginError(err.message || 'Invalid staff email or password.');
    } finally {
      setLoginSubmitting(false);
    }
  };

  const canTargetStatus = (currentStatus, targetStatus) => {
    if (currentStatus === 'Delivered' || currentStatus === 'Reverted') return false;
    const curRank = EDIT_STATUS_RANK[currentStatus] ?? -1;
    const dstRank = EDIT_STATUS_RANK[targetStatus] ?? -1;
    return dstRank > curRank;
  };

  return (
    <div data-admin-workspace="true" className="min-h-screen bg-black text-[#F4F1EA] font-body selection:bg-[#FF7A1A] selection:text-black">
      {/* Top Bar synced with website theme (No 3D models) */}
      <header className="sticky top-0 z-40 border-b border-[#F4F1EA]/12 bg-[#09090B]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="HydraWash" className="h-9 w-auto object-contain" />
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-extrabold text-base tracking-tight text-[#F4F1EA]">
                  Admin Interface
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#FF7A1A]/15 border border-[#FF7A1A]/35 text-[#FF7A1A]">
                  {stats ? 'DB Synced' : 'Live'}
                </span>
              </div>
              {staffSession && (
                <p className="text-[11px] font-mono text-[#A89F91]">
                  {staffSession.name} · {staffSession.role}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Hero / Mode Toggle Switch */}
            <div
              className="inline-flex items-center p-1 rounded-full bg-black border border-[#F4F1EA]/15"
              role="group"
              aria-label="Switch interface mode"
            >
              <button
                type="button"
                onClick={onSwitchToUser}
                className="px-3.5 py-1.5 rounded-full text-xs font-mono text-[#DCD2C4] hover:text-[#F4F1EA] transition cursor-pointer"
              >
                User Interface
              </button>
              <button
                type="button"
                aria-pressed="true"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold bg-[#FF7A1A] text-black shadow-sm cursor-default"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Admin Interface</span>
              </button>
            </div>

            {staffSession && (
              <button
                type="button"
                onClick={handleStaffLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-red-500/35 text-red-400 text-xs font-mono hover:bg-red-500/10 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
        {!staffSession ? (
          <div className="max-w-md mx-auto mt-8 p-7 rounded-3xl bg-[#09090B] border border-[#F4F1EA]/15 shadow-2xl">
            <div className="mb-5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF7A1A]/15 border border-[#FF7A1A]/35 text-[11px] font-mono text-[#FF7A1A] mb-3">
                <Lock className="w-3 h-3" />
                <span>Staff Authentication Required</span>
              </span>
              <h1 className="text-2xl font-display font-extrabold text-[#F4F1EA]">
                Sign in to Admin Console
              </h1>
              <p className="text-xs text-[#A89F91] mt-1">
                Authenticate with your HydraWash staff credentials to manage live orders, registered accounts, and QR delivery verification.
              </p>
            </div>

            {loginError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleStaffSignIn} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                  Staff Email *
                </label>
                <input
                  type="email"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  placeholder="Enter staff email"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs font-mono placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                  Password *
                </label>
                <input
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A]"
                />
              </div>

              <button
                type="submit"
                disabled={loginSubmitting}
                className="w-full py-3 rounded-full bg-[#FF7A1A] hover:bg-[#ff8c38] text-black text-xs font-display font-bold transition cursor-pointer disabled:opacity-50"
              >
                {loginSubmitting ? 'Verifying...' : 'Enter Admin Interface'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* ── ABOVE ORDERS LIST: Registered People + Scan QR Controls ─── */}
            <section aria-label="Admin Quick Controls" className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => setAdminTab('people')}
                className={`text-left p-5 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                  adminTab === 'people'
                    ? 'bg-[#FF7A1A]/15 border-[#FF7A1A] text-[#F4F1EA]'
                    : 'bg-[#09090B] border-[#F4F1EA]/15 hover:border-[#FF7A1A]/50'
                }`}
              >
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#A89F91]">
                    Registered People
                  </p>
                  <p className="text-3xl font-display font-extrabold text-[#F4F1EA] mt-1">
                    {customers.length}
                  </p>
                  <p className="text-[11px] font-mono text-[#FF7A1A] mt-1">
                    Click to view registered directory
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-[#FF7A1A]/15 border border-[#FF7A1A]/35 flex items-center justify-center text-[#FF7A1A]">
                  <Users className="w-6 h-6" />
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAdminTab('orders')}
                className={`text-left p-5 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                  adminTab === 'orders'
                    ? 'bg-[#FF7A1A]/15 border-[#FF7A1A] text-[#F4F1EA]'
                    : 'bg-[#09090B] border-[#F4F1EA]/15 hover:border-[#FF7A1A]/50'
                }`}
              >
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-[#A89F91]">
                    Orders List & Queue
                  </p>
                  <p className="text-3xl font-display font-extrabold text-[#F4F1EA] mt-1">
                    {orders.length}
                  </p>
                  <p className="text-[11px] font-mono text-[#DCD2C4]/70 mt-1">
                    {orders.filter((o) => ['Created', 'Pending', 'Accepted', 'Ready'].includes(o.status)).length} active in queue
                  </p>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-[#F4F1EA]/10 border border-[#F4F1EA]/20 flex items-center justify-center text-[#F4F1EA]">
                  <Package className="w-6 h-6" />
                </div>
              </button>

              <div className="p-5 rounded-2xl bg-[#09090B] border border-[#FF7A1A]/40 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-mono uppercase tracking-wider text-[#FF7A1A]">
                      QR Handover Desk
                    </p>
                    <p className="text-xs text-[#DCD2C4]/80 mt-0.5">
                      Scan customer drop-off QR to mark order Delivered
                    </p>
                  </div>
                  <QrCode className="w-6 h-6 text-[#FF7A1A] flex-shrink-0" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setScanError(null);
                    setScanResult(null);
                    setScannerOpen((prev) => !prev);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#FF7A1A] hover:bg-[#ff8c38] text-black text-xs font-display font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>{scannerOpen ? 'Hide Scan QR' : 'Scan QR'}</span>
                </button>
              </div>
            </section>

            {/* ── QR SCANNER PANEL ─────────────────────────────────────────── */}
            {scannerOpen && (
              <QrScannerPanel
                onDetected={handleQrDetected}
                onClose={() => setScannerOpen(false)}
                scanningBusy={scanningBusy}
                scanResult={scanResult}
                scanError={scanError}
              />
            )}

            {/* ── BANNERS ──────────────────────────────────────────────────── */}
            {actionError && (
              <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/35 text-red-400 text-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{actionError}</span>
                </span>
                <button type="button" onClick={() => setActionError(null)} className="text-red-300 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {actionSuccess && (
              <div className="px-4 py-3 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/35 text-[#22C55E] text-xs flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>{actionSuccess}</span>
                </span>
                <button type="button" onClick={() => setActionSuccess(null)} className="text-[#22C55E] hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* ── SUB-NAVIGATION TABS ──────────────────────────────────────── */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F4F1EA]/12 pb-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'orders', label: `Orders (${orders.length})` },
                  { id: 'people', label: `Registered People (${customers.length})` },
                  { id: 'complaints', label: `Complaints (${complaints.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdminTab(t.id)}
                    className={`px-4 py-2 rounded-full text-xs font-mono transition cursor-pointer ${
                      adminTab === t.id
                        ? 'bg-[#FF7A1A] text-black font-bold'
                        : 'bg-[#09090B] border border-[#F4F1EA]/15 text-[#DCD2C4] hover:border-[#FF7A1A]/50'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => loadAllAdminData(orderFilter, peopleSearch)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#09090B] border border-[#F4F1EA]/15 text-xs font-mono text-[#DCD2C4] hover:border-[#FF7A1A]/60 hover:text-[#F4F1EA] transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {/* ── ORDERS LIST + DETAIL PANEL ───────────────────────────────── */}
            {adminTab === 'orders' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="relative flex items-center">
                      <Search className="w-3.5 h-3.5 text-[#A89F91] absolute left-3" />
                      <input
                        type="text"
                        value={orderFilter.q}
                        onChange={(e) => {
                          const next = { ...orderFilter, q: e.target.value };
                          setOrderFilter(next);
                          loadAllAdminData(next, peopleSearch);
                        }}
                        placeholder="Search Reg ID, Bag ID, or Order Code..."
                        className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#09090B] border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs font-mono placeholder-[#A89F91]/60 focus:outline-none focus:border-[#FF7A1A]"
                      />
                    </div>

                    <select
                      value={orderFilter.status}
                      onChange={(e) => {
                        const next = { ...orderFilter, status: e.target.value };
                        setOrderFilter(next);
                        loadAllAdminData(next, peopleSearch);
                      }}
                      className="px-3 py-2.5 rounded-xl bg-[#09090B] border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs font-mono focus:outline-none focus:border-[#FF7A1A] cursor-pointer"
                    >
                      <option value="">All Statuses</option>
                      {['Created', 'Pending', 'Accepted', 'Ready', 'Delivered', 'Reverted'].map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>

                  {orders.length === 0 ? (
                    <div className="p-8 rounded-2xl bg-[#09090B] border border-[#F4F1EA]/12 text-center text-xs font-mono text-[#A89F91]">
                      No orders found matching the current filter.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {orders.map((ord) => {
                        const inQueue = ['Created', 'Pending', 'Accepted', 'Ready'].includes(ord.status);
                        const isSelected = selectedOrderCode === ord.order_code;
                        const isEditing = editingOrderCode === ord.order_code;
                        const isConfirmDelete = confirmDeleteCode === ord.order_code;
                        const isBusy = busyOrderCode === ord.order_code;

                        return (
                          <div
                            key={ord.order_code}
                            className={`rounded-2xl border transition ${
                              isSelected
                                ? 'bg-[#121216] border-[#FF7A1A]'
                                : 'bg-[#09090B] border-[#F4F1EA]/12 hover:border-[#F4F1EA]/30'
                            }`}
                          >
                            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                              {/* Clickable Order Identity Row: Queue shows ONLY Registered ID & Bag ID */}
                              <button
                                type="button"
                                onClick={() => handleSelectOrder(ord.order_code)}
                                className="flex-1 min-w-[200px] text-left flex flex-wrap items-center gap-3 cursor-pointer"
                              >
                                <span className="px-2.5 py-1 rounded-lg bg-black border border-[#F4F1EA]/15 font-mono text-xs font-bold text-[#F4F1EA]">
                                  Reg ID #{ord.registered_id}
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-[#FF7A1A]/15 border border-[#FF7A1A]/35 font-mono text-xs font-bold text-[#FF7A1A]">
                                  {ord.bag_id}
                                </span>
                                {!inQueue && (
                                  <span className="font-mono text-xs text-[#A89F91]">
                                    #{ord.order_code} · {ord.customer} ({ord.total_count} pcs)
                                  </span>
                                )}
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono border ${
                                    STATUS_BADGE[ord.status] || STATUS_BADGE.Created
                                  }`}
                                >
                                  {ord.status}
                                </span>
                              </button>

                              {/* Right Side: Edit & Delete Controls */}
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy || ord.status === 'Delivered' || ord.status === 'Reverted'}
                                  onClick={() => {
                                    setConfirmDeleteCode(null);
                                    setEditingOrderCode(isEditing ? null : ord.order_code);
                                  }}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-mono hover:border-[#FF7A1A] hover:text-[#FF7A1A] transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>

                                {isConfirmDelete ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleDeleteOrder(ord.order_code)}
                                      className="px-2.5 py-1.5 rounded-xl bg-red-500 text-white text-[11px] font-mono font-bold hover:bg-red-600 transition cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setConfirmDeleteCode(null)}
                                      className="px-2.5 py-1.5 rounded-xl border border-[#F4F1EA]/15 text-[#A89F91] text-[11px] font-mono hover:text-[#F4F1EA] transition cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setEditingOrderCode(null);
                                      setConfirmDeleteCode(ord.order_code);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-500/35 bg-red-500/10 text-red-400 text-xs font-mono hover:bg-red-500/20 transition cursor-pointer disabled:opacity-40"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Inline Edit Status Editor (Accepted / Ready / Delivered) */}
                            {isEditing && (
                              <div className="px-4 pb-4 pt-2 border-t border-[#F4F1EA]/10 flex flex-wrap items-center justify-between gap-2 bg-black/40 rounded-b-2xl">
                                <span className="text-[11px] font-mono text-[#A89F91]">
                                  Set Order #{ord.order_code} status:
                                </span>
                                <div className="flex flex-wrap items-center gap-2">
                                  {['Accepted', 'Ready', 'Delivered'].map((target) => {
                                    const enabled = canTargetStatus(ord.status, target);
                                    return (
                                      <button
                                        key={target}
                                        type="button"
                                        disabled={!enabled || isBusy}
                                        onClick={() => handleEditStatus(ord.order_code, target)}
                                        className={`px-3 py-1.5 rounded-full text-xs font-mono font-bold transition cursor-pointer ${
                                          enabled
                                            ? 'bg-[#FF7A1A] text-black hover:bg-[#ff8c38]'
                                            : 'bg-[#141416] text-[#A89F91]/40 border border-[#F4F1EA]/10 cursor-not-allowed'
                                        }`}
                                      >
                                        {target}
                                      </button>
                                    );
                                  })}
                                  {['Created', 'Pending', 'Accepted'].includes(ord.status) && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleEditStatus(ord.order_code, 'Reverted')}
                                      className="px-3 py-1.5 rounded-full border border-red-500/40 text-red-400 text-xs font-mono hover:bg-red-500/10 transition cursor-pointer"
                                    >
                                      Revert
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Pane: Clicked Order Details (User Details + Clothes Selected) */}
                <aside className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-[#09090B] border border-[#F4F1EA]/15 sticky top-24">
                  {detailLoading ? (
                    <div className="py-12 text-center text-xs font-mono text-[#A89F91]">
                      Loading full order details...
                    </div>
                  ) : !selectedOrderDetail ? (
                    <div className="py-12 text-center space-y-2">
                      <Package className="w-8 h-8 text-[#FF7A1A]/70 mx-auto" />
                      <p className="text-sm font-display font-bold text-[#F4F1EA]">
                        Select an order from the list
                      </p>
                      <p className="text-xs text-[#A89F91]">
                        Click any order row to inspect registered student details, exact number of clothes, and selected garment types.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex items-start justify-between gap-3 border-b border-[#F4F1EA]/10 pb-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-xl font-display font-extrabold text-[#F4F1EA]">
                              Order #{selectedOrderDetail.order_code}
                            </h2>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono border ${
                                STATUS_BADGE[selectedOrderDetail.status] || STATUS_BADGE.Created
                              }`}
                            >
                              {selectedOrderDetail.status}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-[#A89F91] mt-1">
                            {String(selectedOrderDetail.order_date).slice(0, 16)}
                            {selectedOrderDetail.remarks ? ` · ${selectedOrderDetail.remarks}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrderCode(null);
                            setSelectedOrderDetail(null);
                          }}
                          className="p-1.5 rounded-full text-[#A89F91] hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 cursor-pointer"
                          aria-label="Close order details"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* User Details */}
                      <div className="p-4 rounded-xl bg-black/60 border border-[#F4F1EA]/10 space-y-2 text-xs">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#FF7A1A] mb-1">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>User Details</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[#A89F91] block text-[10px] font-mono">Registered ID</span>
                            <span className="font-mono font-bold text-[#F4F1EA]">#{selectedOrderDetail.registered_id}</span>
                          </div>
                          <div>
                            <span className="text-[#A89F91] block text-[10px] font-mono">Bag ID</span>
                            <span className="font-mono font-bold text-[#22C55E]">{selectedOrderDetail.bag_id}</span>
                          </div>
                          <div>
                            <span className="text-[#A89F91] block text-[10px] font-mono">Full Name</span>
                            <span className="font-semibold text-[#F4F1EA]">{selectedOrderDetail.customer}</span>
                          </div>
                          <div>
                            <span className="text-[#A89F91] block text-[10px] font-mono">Phone</span>
                            <span className="font-mono text-[#F4F1EA]">{selectedOrderDetail.phone}</span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-[#A89F91] block text-[10px] font-mono">Email</span>
                            <span className="font-mono text-[#DCD2C4] break-all">{selectedOrderDetail.email}</span>
                          </div>
                          <div>
                            <span className="text-[#A89F91] block text-[10px] font-mono">Campus & Residence</span>
                            <span className="text-[#F4F1EA]">
                              {selectedOrderDetail.campus_name} · {selectedOrderDetail.residence_name}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#A89F91] block text-[10px] font-mono">Room No. / Roll No.</span>
                            <span className="font-mono text-[#F4F1EA]">
                              {selectedOrderDetail.room_number || '—'} / {selectedOrderDetail.roll_number || '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Clothes Details (Number + Types selected in Book Drop-off) */}
                      <div className="p-4 rounded-xl bg-black/60 border border-[#FF7A1A]/30 space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#FF7A1A]">
                            <Shirt className="w-3.5 h-3.5" />
                            <span>Clothes Selected</span>
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FF7A1A]/15 text-[#FF7A1A] font-mono font-bold">
                            Total: {selectedOrderDetail.total_count} pcs
                          </span>
                        </div>

                        {Array.isArray(selectedOrderDetail.items) && selectedOrderDetail.items.length > 0 ? (
                          <div className="space-y-1.5">
                            {selectedOrderDetail.items.map((it, idx) => (
                              <div
                                key={`${it.item_name}-${idx}`}
                                className="flex items-center justify-between p-2.5 rounded-lg bg-[#09090B] border border-[#F4F1EA]/10"
                              >
                                <div>
                                  <p className="font-semibold text-[#F4F1EA]">
                                    {it.item_name}{' '}
                                    <span className="text-[10px] font-mono text-[#A89F91]">({it.category})</span>
                                  </p>
                                  <p className="text-[11px] font-mono text-[#FF7A1A]">{it.service_name}</p>
                                </div>
                                <div className="text-right font-mono">
                                  <p className="font-bold text-[#F4F1EA]">{it.quantity} pcs</p>
                                  <p className="text-[10px] text-[#A89F91]">₹{it.subtotal}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[#A89F91] font-mono">No line items recorded.</p>
                        )}
                      </div>

                      {/* Timeline */}
                      {Array.isArray(selectedOrderDetail.timeline) && selectedOrderDetail.timeline.length > 0 && (
                        <div className="space-y-2 text-xs">
                          <p className="text-[11px] font-mono uppercase tracking-wider text-[#A89F91]">
                            Status Timeline
                          </p>
                          <div className="space-y-1.5">
                            {selectedOrderDetail.timeline.map((h, i) => (
                              <div
                                key={`${h.status}-${i}`}
                                className="flex items-center justify-between px-3 py-2 rounded-lg bg-black/50 border border-[#F4F1EA]/10"
                              >
                                <div>
                                  <span className="font-mono font-bold text-[#FF7A1A]">{h.status}</span>
                                  {h.note && <span className="text-[#A89F91] ml-2">· {h.note}</span>}
                                </div>
                                <span className="text-[10px] font-mono text-[#A89F91]">
                                  {String(h.changed_at).slice(0, 16)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </aside>
              </div>
            )}

            {/* ── REGISTERED PEOPLE DIRECTORY ──────────────────────────────── */}
            {adminTab === 'people' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[240px] max-w-md flex items-center">
                    <Search className="w-3.5 h-3.5 text-[#A89F91] absolute left-3" />
                    <input
                      type="text"
                      value={peopleSearch}
                      onChange={(e) => {
                        const q = e.target.value;
                        setPeopleSearch(q);
                        loadAllAdminData(orderFilter, q);
                      }}
                      placeholder="Filter registered people by Reg ID, Name, Email, or Bag ID..."
                      className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#09090B] border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs font-mono placeholder-[#A89F91]/60 focus:outline-none focus:border-[#FF7A1A]"
                    />
                  </div>
                </div>

                {customers.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#09090B] border border-[#F4F1EA]/12 text-center text-xs font-mono text-[#A89F91]">
                    No registered users found yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {customers.map((c) => (
                      <div
                        key={c.customer_id}
                        className="p-4 rounded-2xl bg-[#09090B] border border-[#F4F1EA]/12 space-y-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#F4F1EA]">Reg ID #{c.registered_id}</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FF7A1A]/15 border border-[#FF7A1A]/35 font-mono text-[10px] font-bold text-[#FF7A1A]">
                            {c.bag_id}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-display font-bold text-[#F4F1EA]">{c.name}</p>
                          <p className="text-[11px] font-mono text-[#DCD2C4]/75 break-all">{c.email}</p>
                        </div>
                        <div className="pt-2 border-t border-[#F4F1EA]/10 space-y-1 text-[11px] text-[#A89F91] font-mono">
                          <p>Phone: {c.phone}</p>
                          <p>
                            Location: {c.campus_name} · {c.residence_name}
                            {c.room_number ? ` (${c.room_number})` : ''}
                          </p>
                          <p>
                            Plan: {c.plan_name || 'No active plan'}
                            {c.plan_name
                              ? c.cycles_total === null
                                ? ' · Unlimited'
                                : ` · ${c.cycles_left ?? 0}/${c.cycles_total} left`
                              : ''}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── COMPLAINTS TAB ───────────────────────────────────────────── */}
            {adminTab === 'complaints' && (
              <div className="space-y-3">
                {complaints.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#09090B] border border-[#F4F1EA]/12 text-center text-xs font-mono text-[#A89F91]">
                    No complaints recorded.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {complaints.map((cp) => (
                      <div
                        key={cp.complaint_id}
                        className="p-4 rounded-2xl bg-[#09090B] border border-[#F4F1EA]/12 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#FF7A1A]">
                            <MessageSquareWarning className="w-3.5 h-3.5" />
                            <span>{cp.ticket_code}</span>
                          </span>
                          <select
                            value={cp.status}
                            onChange={async (e) => {
                              try {
                                await updateAdminComplaintStatus(cp.complaint_id, { status: e.target.value });
                                await loadAllAdminData(orderFilter, peopleSearch);
                              } catch (err) {
                                setActionError(err.message || 'Could not update complaint.');
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-black border border-[#F4F1EA]/15 text-[11px] font-mono text-[#F4F1EA] cursor-pointer"
                          >
                            {['Pending', 'In Review', 'Resolved', 'Closed'].map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                        </div>
                        <p className="font-semibold text-[#F4F1EA]">{cp.issue_type}</p>
                        <p className="text-[#DCD2C4]/80">{cp.description}</p>
                        <p className="text-[10px] font-mono text-[#A89F91]">
                          {cp.customer_name || 'Guest'} {cp.bag_id ? `(${cp.bag_id})` : ''}
                          {cp.residence_name ? ` · ${cp.residence_name}` : ''}
                          {cp.order_code ? ` · Order #${cp.order_code}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
