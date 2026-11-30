// ─────────────────────────────────────────────────────────────────────────────
// src/sections/HeroFactory.jsx
// Interactive 3D Laundry Interface + Live Database Operations & Modals
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion, useInView, AnimatePresence } from 'motion/react'
import {
  ArrowRight,
  Truck,
  Sparkles,
  Clock,
  Compass,
  Menu,
  X,
  ShieldCheck,
  Package,
  User,
  AlertCircle,
  CheckCircle2,
  ShoppingBag,
  MapPin,
  Phone,
  Mail,
  Lock,
  LogOut,
  Plus,
  Trash2,
  Bell,
  QrCode,
  ArrowLeftRight,
} from 'lucide-react'
import AgenticFactory3D from '../components/ui/agentic-factory-3d'
import TrackingWidget from '../components/TrackingWidget'
import QrCodeCard from '../components/QrCodeCard'
import AdminWorkspace from './AdminWorkspace'
import PushpinTearFooter from '../components/ui/pushpin-tear-footer'
import { RandomLetterSwap } from '@/components/ui/random-letter-swap'
import {
  getAuthToken,
  getAuthRole,
  setAuthToken,
  registerStudent,
  loginStudent,
  loginStaff,
  fetchMe,
  fetchMyHome,
  fetchMyOrders,
  fetchMyOrderDetail,
  fetchMyNotifications,
  markAllNotificationsRead,
  fetchMyComplaints,
  updateMyProfile,
  requestAccountDeletion,
  fetchMetaItems,
  fetchMetaPlans,
  bookDropoff,
  fileComplaint,
  fetchAdminOrders,
  updateAdminOrderStatus,
  fetchAdminComplaints,
  updateAdminComplaintStatus,
} from '../api/services'

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in',
  'hotmail.com', 'outlook.com', 'live.com', 'icloud.com',
  'me.com', 'aol.com', 'proton.me', 'protonmail.com',
  'rediffmail.com', 'zoho.com', 'yandex.com', 'mail.com',
])

const CAMPUS_OPTIONS = ['Main Campus', 'Off Campus', 'HSB', 'Staff']
const RESIDENCE_OPTIONS = ['Boys Hostel 1', 'Boys Hostel 2', 'Girls Hostel 1', 'Girls Hostel 2', '2BHK', '3BHK', 'MDC']
const ISSUE_REASONS = [
  'Wash Quality / Stains not removed',
  'Missing Garment / Item Count Mismatch',
  'Turnaround Delay (> 24 hours)',
  'Damaged Fabric or Button',
  'Locker / Counter Handover Issue',
  'Other Service Concern',
]
const DELIVERY_OPTIONS = [
  'Hostel Counter Desk',
  'Campus Smart Locker',
  'Hostel Room Drop',
]
const STAFF_NEXT_STATUS = {
  Created: ['Pending', 'Reverted'],
  Pending: ['Accepted', 'Reverted'],
  Accepted: ['Ready', 'Reverted'],
  Ready: ['Delivered'],
  Delivered: [],
  Reverted: [],
}

const DEFAULT_PLANS = [
  { plan_id: 'Student — 30 cycles per year', plan_name: 'Student — 30 cycles per year' },
  { plan_id: 'Staff — Free (Unlimited cycles)', plan_name: 'Staff — Free (Unlimited cycles)' },
]

const EMPTY_COMPLAINT_FORM = {
  orderCode: '',
  bagId: '',
  residenceName: '',
  issueType: '',
  description: '',
}

const EMPTY_BOOK_FORM = {
  serviceId: '',
  itemId: '',
  quantity: '',
  basket: [],
  bagId: '',
  paymentMode: '',
  deliveryType: '',
  notes: '',
}

const EMPTY_REGISTER_FORM = {
  name: '',
  rollNumber: '',
  phone: '',
  email: '',
  password: '',
  campusName: '',
  residenceName: '',
  roomNumber: '',
  planId: '',
}

function isUniversityEmail(email) {
  const normalized = String(email || '').trim().toLowerCase()
  const match = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(normalized)
  if (!match) return false
  const domain = match[1]
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return false
  return /(\.edu(\.[a-z]{2,})?$|\.ac\.[a-z]{2,}$|\.ernet\.[a-z]{2,}$|univ|college|campus|institute|hostel)/i.test(domain)
}

function isPhoneNumber(phone) {
  const trimmed = String(phone || '').trim()
  const digits = trimmed.replace(/\D/g, '')
  return /^[0-9+\-().\s]{7,25}$/.test(trimmed) && digits.length >= 7 && digits.length <= 15
}

function getInitials(name) {
  return String(name || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U'
}

export default function HeroFactory({ services = [], stats = null, onRefreshStats }) {
  const [interfaceMode, setInterfaceMode] = useState(() => (
    typeof window !== 'undefined' && window.location.hash === '#admin' ? 'admin' : 'user'
  )) // 'user' | 'admin'
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeModal, setActiveModal] = useState(null) // 'track' | 'complaint' | 'profile' | 'book' | 'register' | null
  const [trackOrderCode, setTrackOrderCode] = useState('')
  const [scrolled, setScrolled] = useState(false)
  const [hoveredBar, setHoveredBar] = useState(null)

  const switchInterfaceMode = (nextMode) => {
    setInterfaceMode(nextMode)
    setActiveModal(null)
    setMenuOpen(false)
    if (typeof window !== 'undefined') {
      const targetHash = nextMode === 'admin' ? '#admin' : ''
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash || window.location.pathname + window.location.search)
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  // Live multi-user session state (customer or staff)
  const [profileData, setProfileData] = useState(null)
  const [homeData, setHomeData] = useState(null)
  const [staffSession, setStaffSession] = useState(null) // { name, role, email }
  const [profileLoading, setProfileLoading] = useState(false)
  const [accountTab, setAccountTab] = useState('orders') // 'orders' | 'inbox' | 'settings'
  const [loginMode, setLoginMode] = useState('customer') // 'customer' | 'staff'
  const [loginForm, setLoginForm] = useState({ email: '', password: '' })
  const [loginSubmitting, setLoginSubmitting] = useState(false)
  const [loginError, setLoginError] = useState(null)

  // Customer portal live data
  const [myOrders, setMyOrders] = useState([])
  const [selectedMyOrder, setSelectedMyOrder] = useState(null)
  const [loadingMyOrder, setLoadingMyOrder] = useState(false)
  const [orderFilter, setOrderFilter] = useState({ status: '', q: '' })
  const [myNotifications, setMyNotifications] = useState([])
  const [myComplaints, setMyComplaints] = useState([])
  const [editProfileForm, setEditProfileForm] = useState({ name: '', phone: '', campusName: '', residenceName: '', roomNumber: '' })
  const [profileSaveMsg, setProfileSaveMsg] = useState(null)
  const [profileSaveErr, setProfileSaveErr] = useState(null)
  const [profileSaving, setProfileSaving] = useState(false)

  // Staff counter desk live data
  const [staffTab, setStaffTab] = useState('queue') // 'queue' | 'complaints'
  const [staffOrders, setStaffOrders] = useState([])
  const [staffOrderFilter, setStaffOrderFilter] = useState({ status: '', q: '' })
  const [staffComplaints, setStaffComplaints] = useState([])
  const [staffActionError, setStaffActionError] = useState(null)

  // Catalogue state loaded from backend /api/meta/*
  const [itemsCatalog, setItemsCatalog] = useState([])
  const [plansCatalog, setPlansCatalog] = useState(DEFAULT_PLANS)

  // Complaint form state (no prefilled dropdown values)
  const [complaintForm, setComplaintForm] = useState(EMPTY_COMPLAINT_FORM)
  const [complaintSubmitting, setComplaintSubmitting] = useState(false)
  const [complaintSuccess, setComplaintSuccess] = useState(null)
  const [complaintError, setComplaintError] = useState(null)

  // Book a drop-off form state (no prefilled menu selections)
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_FORM)
  const [bookSubmitting, setBookSubmitting] = useState(false)
  const [bookSuccess, setBookSuccess] = useState(null)
  const [bookError, setBookError] = useState(null)

  // Register form state (University Email only, no prefilled dropdowns)
  const [registerForm, setRegisterForm] = useState(EMPTY_REGISTER_FORM)
  const [registerSubmitting, setRegisterSubmitting] = useState(false)
  const [registerSuccess, setRegisterSuccess] = useState(null)
  const [registerError, setRegisterError] = useState(null)

  const heroRef = useRef(null)
  const heroInView = useInView(heroRef, { once: true, margin: '-60px 0px' })

  const loadCustomerPortalData = useCallback(async (filters = { status: '', q: '' }) => {
    try {
      const [ordData, notifData, compData] = await Promise.all([
        fetchMyOrders(filters).catch(() => ({ orders: [] })),
        fetchMyNotifications().catch(() => []),
        fetchMyComplaints().catch(() => []),
      ])
      setMyOrders(Array.isArray(ordData?.orders) ? ordData.orders : [])
      setMyNotifications(Array.isArray(notifData) ? notifData : [])
      setMyComplaints(Array.isArray(compData) ? compData : [])
    } catch {
      // ignore background list error
    }
  }, [])

  const loadStaffPortalData = useCallback(async (filters = { status: '', q: '' }) => {
    setStaffActionError(null)
    try {
      const [ordersData, compData] = await Promise.all([
        fetchAdminOrders(filters),
        fetchAdminComplaints().catch(() => []),
      ])
      setStaffOrders(Array.isArray(ordersData?.orders) ? ordersData.orders : [])
      setStaffComplaints(Array.isArray(compData) ? compData : [])
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        setAuthToken(null)
        setStaffSession(null)
        if (typeof localStorage !== 'undefined') localStorage.removeItem('hydrawash_staff')
      } else {
        setStaffActionError(err.message || 'Could not load counter queue.')
      }
    }
  }, [])

  const loadSession = useCallback(async () => {
    const token = getAuthToken()
    const role = getAuthRole()
    if (!token) {
      setProfileData(null)
      setHomeData(null)
      setStaffSession(null)
      setMyOrders([])
      setMyNotifications([])
      setMyComplaints([])
      setStaffOrders([])
      setStaffComplaints([])
      return
    }

    if (role === 'staff') {
      setProfileData(null)
      setHomeData(null)
      let savedStaff = null
      try {
        savedStaff = typeof localStorage !== 'undefined'
          ? JSON.parse(localStorage.getItem('hydrawash_staff') || 'null')
          : null
      } catch {
        savedStaff = null
      }
      setStaffSession(savedStaff || { name: 'Counter Staff', role: 'Staff' })
      setProfileLoading(true)
      try {
        await loadStaffPortalData(staffOrderFilter)
      } finally {
        setProfileLoading(false)
      }
      return
    }

    setStaffSession(null)
    setProfileLoading(true)
    try {
      const [me, home] = await Promise.all([fetchMe(), fetchMyHome()])
      setProfileData(me)
      setHomeData(home)
      setEditProfileForm({
        name: me?.name || '',
        phone: me?.phone || '',
        campusName: me?.campus || '',
        residenceName: me?.residence || '',
        roomNumber: me?.room_number || '',
      })
      setBookForm((prev) => ({ ...prev, bagId: me?.bag_id || '' }))
      setComplaintForm((prev) => ({ ...prev, bagId: me?.bag_id || '' }))
      await loadCustomerPortalData(orderFilter)
    } catch (err) {
      if (err.status === 401) {
        setAuthToken(null)
      }
      setProfileData(null)
      setHomeData(null)
    } finally {
      setProfileLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadCustomerPortalData, loadStaffPortalData])

  useEffect(() => {
    loadSession()
    fetchMetaItems()
      .then((rows) => {
        if (Array.isArray(rows) && rows.length) {
          setItemsCatalog(rows)
        }
      })
      .catch(() => {})

    fetchMetaPlans()
      .then((rows) => {
        if (Array.isArray(rows) && rows.length) {
          const uiPlans = rows.filter((p) => /student|staff/i.test(p.plan_name))
          if (uiPlans.length) {
            setPlansCatalog(uiPlans)
          }
        }
      })
      .catch(() => {})

    const onStorageSync = (e) => {
      if (e.key === 'hydrawash_token' || e.key === 'hydrawash_role' || e.key === null) {
        loadSession()
      }
    }
    window.addEventListener('storage', onStorageSync)
    return () => window.removeEventListener('storage', onStorageSync)
  }, [loadSession])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.openHydraModal = (modalName) => {
        if (['track', 'complaint', 'profile', 'book', 'register'].includes(modalName)) {
          setActiveModal(modalName)
        }
      }
    }

    const handleGlobalClick = (e) => {
      const target = e.target.closest('a, button, [data-modal]')
      if (!target) return
      if (target.closest('[role="dialog"], [data-admin-workspace="true"], [data-ui-toggle="true"]')) return

      const modalAttr = target.getAttribute('data-modal') || target.closest('[data-modal]')?.getAttribute('data-modal')
      if (modalAttr && ['track', 'complaint', 'profile', 'book', 'register'].includes(modalAttr)) {
        e.preventDefault()
        e.stopPropagation()
        setActiveModal(modalAttr)
        return
      }

      const href = (target.getAttribute('href') || '').toLowerCase().trim()
      const text = (target.innerText || target.textContent || '').toLowerCase().trim()
      const ariaLabel = (target.getAttribute('aria-label') || '').toLowerCase().trim()

      if (href.includes('#tracking') || text.includes('track id') || text.includes('track load') || text.includes('track order') || ariaLabel.includes('track')) {
        e.preventDefault()
        e.stopPropagation()
        setActiveModal('track')
      } else if (href.includes('#complaint') || text === 'complaint' || text.includes('file a complaint') || ariaLabel.includes('complaint')) {
        e.preventDefault()
        e.stopPropagation()
        setActiveModal('complaint')
      } else if (href === '/profile' || href.includes('#profile') || text === 'profile' || text.includes('resident profile') || ariaLabel.includes('profile')) {
        e.preventDefault()
        e.stopPropagation()
        setActiveModal('profile')
      } else if (href === '/orders/new' || href.includes('#book') || text.includes('book a drop-off') || text.includes('book pickup') || ariaLabel.includes('book')) {
        e.preventDefault()
        e.stopPropagation()
        setActiveModal('book')
      } else if (href === '/register' || href.includes('#register') || text === 'register' || text.includes('register student') || ariaLabel.includes('register')) {
        e.preventDefault()
        e.stopPropagation()
        setActiveModal('register')
      }
    }

    document.addEventListener('click', handleGlobalClick, true)
    return () => {
      document.removeEventListener('click', handleGlobalClick, true)
      if (typeof window !== 'undefined') delete window.openHydraModal
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeModal()
    }
    if (activeModal) {
      window.addEventListener('keydown', onKeyDown)
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [activeModal])

  function resetAllUserForms() {
    setBookForm(EMPTY_BOOK_FORM)
    setComplaintForm(EMPTY_COMPLAINT_FORM)
    setTrackOrderCode('')
    setBookSuccess(null)
    setBookError(null)
    setComplaintSuccess(null)
    setComplaintError(null)
    setProfileSaveMsg(null)
    setProfileSaveErr(null)
    setOrderFilter({ status: '', q: '' })
    setSelectedMyOrder(null)
    setAccountTab('orders')
  }

  async function handleLoginSubmit(e) {
    e.preventDefault()
    setLoginError(null)
    setLoginSubmitting(true)
    try {
      if (loginMode === 'staff') {
        const data = await loginStaff({
          email: loginForm.email.trim(),
          password: loginForm.password,
        })
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('hydrawash_staff', JSON.stringify({
            name: data.name,
            role: data.role,
            email: loginForm.email.trim(),
          }))
        }
        setAuthToken(data.token, 'staff')
        resetAllUserForms()
        setLoginForm({ email: '', password: '' })
        await loadSession()
      } else {
        const data = await loginStudent({
          email: loginForm.email.trim(),
          password: loginForm.password,
        })
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem('hydrawash_staff')
        }
        setAuthToken(data.token, 'customer')
        resetAllUserForms()
        setLoginForm({ email: '', password: '' })
        await loadSession()
      }
    } catch (err) {
      setLoginError(err.message || 'Invalid email or password.')
    } finally {
      setLoginSubmitting(false)
    }
  }

  function handleLogout() {
    setAuthToken(null)
    if (typeof localStorage !== 'undefined') localStorage.removeItem('hydrawash_staff')
    setProfileData(null)
    setHomeData(null)
    setStaffSession(null)
    setMyOrders([])
    setMyNotifications([])
    setMyComplaints([])
    setStaffOrders([])
    setStaffComplaints([])
    resetAllUserForms()
    setLoginForm({ email: '', password: '' })
    setLoginError(null)
  }

  function handleAddToBasket() {
    setBookError(null)
    const serviceIdNum = Number(bookForm.serviceId)
    const itemIdNum = Number(bookForm.itemId)
    const qtyNum = Number(bookForm.quantity)

    if (!serviceIdNum) {
      setBookError('Please select a Care Service first.')
      return
    }
    if (!itemIdNum) {
      setBookError('Please select a Garment Item.')
      return
    }
    if (!Number.isInteger(qtyNum) || qtyNum < 1 || qtyNum > 100) {
      setBookError('Please enter a valid quantity (1–100).')
      return
    }

    const svcObj = services?.find((s) => Number(s.service_id) === serviceIdNum)
    const itemObj = itemsCatalog.find((i) => Number(i.item_id) === itemIdNum)

    setBookForm((prev) => {
      const idx = prev.basket.findIndex((b) => b.item_id === itemIdNum && b.service_id === serviceIdNum)
      let nextBasket
      if (idx >= 0) {
        nextBasket = prev.basket.map((b, i) => (i === idx ? { ...b, quantity: b.quantity + qtyNum } : b))
      } else {
        nextBasket = [
          ...prev.basket,
          {
            item_id: itemIdNum,
            service_id: serviceIdNum,
            quantity: qtyNum,
            item_name: itemObj?.item_name || `Item #${itemIdNum}`,
            service_name: svcObj?.service_name || `Service #${serviceIdNum}`,
          },
        ]
      }
      return { ...prev, itemId: '', quantity: '', basket: nextBasket }
    })
  }

  function handleRemoveBasketItem(idx) {
    setBookForm((prev) => ({
      ...prev,
      basket: prev.basket.filter((_, i) => i !== idx),
    }))
  }

  async function handleBookSubmit(e) {
    e.preventDefault()
    setBookError(null)

    const targetBagId = (profileData?.bag_id || bookForm.bagId || '').trim().toUpperCase()
    if (!targetBagId) {
      setBookError('Please enter your registered Bag ID or sign in first.')
      return
    }

    // Build items array from basket + any filled active row
    let submitItems = bookForm.basket.map((b) => ({
      item_id: b.item_id,
      service_id: b.service_id,
      quantity: b.quantity,
      item_name: b.item_name,
      service_name: b.service_name,
    }))

    const hasPartialSelection = Boolean(bookForm.itemId || bookForm.quantity)
    if (submitItems.length === 0 || hasPartialSelection) {
      const sId = Number(bookForm.serviceId)
      const iId = Number(bookForm.itemId)
      const qty = Number(bookForm.quantity)
      if (!sId) {
        setBookError('Please select a Care Service.')
        return
      }
      if (!iId) {
        setBookError('Please select a Garment Item.')
        return
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
        setBookError('Please enter a valid quantity (1–100).')
        return
      }
      const svcObj = services?.find((s) => Number(s.service_id) === sId)
      const itemObj = itemsCatalog.find((i) => Number(i.item_id) === iId)
      submitItems.push({
        item_id: iId,
        service_id: sId,
        quantity: qty,
        item_name: itemObj?.item_name || 'Garments',
        service_name: svcObj?.service_name || 'Selected Care',
      })
    }

    if (!bookForm.deliveryType) {
      setBookError('Please select a delivery option.')
      return
    }
    if (!bookForm.paymentMode) {
      setBookError('Please select a payment mode.')
      return
    }

    setBookSubmitting(true)
    try {
      const data = await bookDropoff({
        bag_id: targetBagId,
        delivery_type: bookForm.deliveryType,
        payment_mode: bookForm.paymentMode,
        notes: bookForm.notes.trim(),
        items: submitItems.map(({ item_id, service_id, quantity }) => ({ item_id, service_id, quantity })),
      })

      const cycleLabel = bookForm.paymentMode === 'subscription'
        ? (data.wash_cycles === null
          ? `${data.plan_name || 'Staff Plan'} · Unlimited`
          : `1 Cycle Used (${data.cycles_left ?? '—'} left)`)
        : `₹${data.total_amount ?? 0} (Counter / UPI)`

      setBookSuccess({
        orderCode: data.order_code,
        orderId: data.order_id,
        bagId: data.bag_id,
        qrPayload: data.qr_payload || `HYDRAWASH|${data.order_code}|${data.bag_id}`,
        status: data.status,
        serviceName: submitItems.length === 1 ? submitItems[0].service_name : `${submitItems.length} care selections`,
        itemName: submitItems.map((x) => `${x.quantity}× ${x.item_name}`).join(', '),
        totalCount: data.total_count,
        deliveryType: data.delivery_type,
        paymentLabel: cycleLabel,
      })

      setBookForm({
        ...EMPTY_BOOK_FORM,
        bagId: profileData?.bag_id || '',
      })

      await loadSession()
      onRefreshStats?.()
    } catch (err) {
      setBookError(err.message || 'Could not place drop-off order.')
    } finally {
      setBookSubmitting(false)
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault()
    const candidateName = registerForm.name.trim()
    const candidateEmail = registerForm.email.trim().toLowerCase()
    const candidatePhone = registerForm.phone.trim()
    const candidatePassword = registerForm.password
    const candidateCampus = registerForm.campusName.trim()
    const candidateResidence = registerForm.residenceName.trim()
    const candidatePlan = registerForm.planId.trim()

    if (!candidateName || !candidateEmail || !candidatePhone || !candidatePassword || !candidateCampus || !candidateResidence || !candidatePlan) {
      setRegisterError('Please fill in and select all required fields.')
      return
    }
    if (!isUniversityEmail(candidateEmail)) {
      setRegisterError('Use an official university email (e.g. .edu or .ac.in).')
      return
    }
    if (!isPhoneNumber(candidatePhone)) {
      setRegisterError('Please enter a valid 7–15 digit phone number.')
      return
    }
    if (candidatePassword.length < 8) {
      setRegisterError('Password must be at least 8 characters.')
      return
    }

    setRegisterError(null)
    setRegisterSubmitting(true)
    try {
      const data = await registerStudent({
        name: candidateName,
        email: candidateEmail,
        phone: candidatePhone,
        password: candidatePassword,
        roll_number: registerForm.rollNumber.trim(),
        campus_name: candidateCampus,
        residence_name: candidateResidence,
        room_number: registerForm.roomNumber.trim(),
        plan: candidatePlan,
      })

      if (data.token) {
        if (typeof localStorage !== 'undefined') localStorage.removeItem('hydrawash_staff')
        setAuthToken(data.token, 'customer')
      }

      resetAllUserForms()
      setRegisterSuccess({
        customerId: data.customer_id,
        bagId: data.bag_id,
        name: data.name,
        email: data.email,
        campus: data.campus,
        residence: data.residence,
        roomNumber: registerForm.roomNumber.trim(),
        plan: data.plan || candidatePlan,
      })
      setRegisterForm(EMPTY_REGISTER_FORM)

      await loadSession()
      onRefreshStats?.()
    } catch (err) {
      setRegisterError(err.message || 'Could not complete registration.')
    } finally {
      setRegisterSubmitting(false)
    }
  }

  async function handleComplaintSubmit(e) {
    e.preventDefault()
    if (!complaintForm.residenceName || !complaintForm.issueType || !complaintForm.description.trim()) {
      setComplaintError('Please select residence, issue reason, and describe your issue.')
      return
    }
    setComplaintError(null)
    setComplaintSubmitting(true)

    try {
      const data = await fileComplaint({
        order_code: complaintForm.orderCode.trim(),
        bag_id: (profileData?.bag_id || complaintForm.bagId || '').trim(),
        residence_name: complaintForm.residenceName,
        issue_type: complaintForm.issueType,
        description: complaintForm.description.trim(),
      })

      setComplaintSuccess({
        ticketId: data.ticket_id,
        orderCode: data.order_code,
        status: data.status || 'Pending',
        message: data.message,
      })

      setComplaintForm({
        ...EMPTY_COMPLAINT_FORM,
        bagId: profileData?.bag_id || '',
      })

      if (profileData) {
        await loadCustomerPortalData(orderFilter)
      }
    } catch (err) {
      setComplaintError(err.message || 'Could not log complaint to database.')
    } finally {
      setComplaintSubmitting(false)
    }
  }

  async function handleSaveProfileSettings(e) {
    e.preventDefault()
    setProfileSaveErr(null)
    setProfileSaveMsg(null)
    if (!editProfileForm.name.trim() || !editProfileForm.phone.trim() || !editProfileForm.campusName || !editProfileForm.residenceName) {
      setProfileSaveErr('Name, phone, campus, and residence are required.')
      return
    }
    setProfileSaving(true)
    try {
      await updateMyProfile({
        name: editProfileForm.name.trim(),
        phone: editProfileForm.phone.trim(),
        campus_name: editProfileForm.campusName,
        residence_name: editProfileForm.residenceName,
        room_number: editProfileForm.roomNumber.trim(),
      })
      await loadSession()
      setProfileSaveMsg('Profile details saved.')
    } catch (err) {
      setProfileSaveErr(err.message || 'Could not update profile.')
    } finally {
      setProfileSaving(false)
    }
  }

  async function handleStaffOrderAdvance(orderCode, nextStatus) {
    setStaffActionError(null)
    let note
    if (nextStatus === 'Reverted') {
      note = window.prompt(`Reason for reverting Order #${orderCode}:`)
      if (!note || !note.trim()) return
    }
    try {
      await updateAdminOrderStatus(orderCode, { status: nextStatus, note: note?.trim() })
      await loadStaffPortalData(staffOrderFilter)
      onRefreshStats?.()
    } catch (err) {
      setStaffActionError(err.message || 'Failed to update order status.')
    }
  }

  async function handleStaffComplaintStatus(complaintId, status) {
    setStaffActionError(null)
    try {
      await updateAdminComplaintStatus(complaintId, { status })
      await loadStaffPortalData(staffOrderFilter)
    } catch (err) {
      setStaffActionError(err.message || 'Failed to update complaint status.')
    }
  }

  function closeModal() {
    setActiveModal(null)
    setTrackOrderCode('')
    setBookSuccess(null)
    setBookError(null)
    setRegisterSuccess(null)
    setRegisterError(null)
    setComplaintSuccess(null)
    setComplaintError(null)
    setLoginError(null)
    setProfileSaveMsg(null)
    setProfileSaveErr(null)
    setStaffActionError(null)
  }

  const activeBatches = stats?.active_batches || []
  const dailyThroughput = stats?.daily_throughput || []
  const maxDailyItems = Math.max(1, ...dailyThroughput.map((d) => Number(d.items_received || 0)))

  if (interfaceMode === 'admin') {
    return (
      <AdminWorkspace
        stats={stats}
        staffSession={staffSession}
        onStaffLoginSuccess={async (staffInfo) => {
          setStaffSession(staffInfo)
          await loadSession()
        }}
        onLogout={handleLogout}
        onSwitchToUser={() => switchInterfaceMode('user')}
        onRefreshStats={onRefreshStats}
      />
    )
  }

  return (
    <div
      ref={heroRef}
      className="relative min-h-screen bg-black text-[#F4F1EA] font-body overflow-x-hidden selection:bg-[#FF7A1A] selection:text-black"
    >
      {/* ── Fixed 3D Machine Layer in Hero Viewport ──────────────────────── */}
      <div className="absolute top-0 left-0 right-0 h-screen z-0 pointer-events-auto bg-black">
        <AgenticFactory3D embed={true} height="100vh" />
        <div className="absolute bottom-0 left-0 right-0 h-44 bg-gradient-to-b from-transparent via-black/80 to-black pointer-events-none z-10" />
      </div>

      {/* ── Liquid Glass Floating Navigation Bar ─────────────────────────── */}
      <motion.div
        className="fixed top-5 left-0 right-0 z-50 px-4 sm:px-6 pointer-events-none flex flex-col items-center"
        initial={{ y: -80, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        <header
          className={`pointer-events-auto w-full max-w-5xl rounded-full liquid-glass liquid-glass-sheen transition-all duration-300 px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between ${
            scrolled ? 'shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)]' : ''
          }`}
        >
          <div className="flex items-center gap-3">
            <a href="#" className="flex items-center group" aria-label="HydraWash Home">
              <img
                src="/logo.png"
                alt="HydraWash"
                className="h-9 sm:h-10 md:h-11 w-auto object-contain transition-transform duration-300 group-hover:scale-105 drop-shadow-[0_0_14px_rgba(255,122,26,0.35)]"
              />
            </a>

            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F1EA]/5 border border-[#F4F1EA]/10 text-[10px] font-mono uppercase tracking-wider text-[#DCD2C4]">
              <span className={`w-1.5 h-1.5 rounded-full ${stats ? 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]' : 'bg-[#FF7A1A]'} animate-pulse`} />
              <span>{stats ? 'DB Online' : 'Connecting'}</span>
            </div>

            <div
              data-ui-toggle="true"
              className="hidden lg:inline-flex items-center p-0.5 rounded-full bg-black/70 border border-[#F4F1EA]/15"
              role="group"
              aria-label="Interface mode switcher"
            >
              <button
                type="button"
                aria-pressed="true"
                onClick={() => switchInterfaceMode('user')}
                className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-[#F4F1EA] text-black cursor-pointer"
              >
                User
              </button>
              <button
                type="button"
                onClick={() => switchInterfaceMode('admin')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono text-[#DCD2C4] hover:text-[#FF7A1A] transition cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Admin</span>
              </button>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full bg-black/40 border border-[#F4F1EA]/5">
            {[
              { id: 'complaint', label: 'Complaint' },
              { id: 'track', label: 'Track ID' },
              {
                id: 'profile',
                label: profileData
                  ? profileData.name.split(' ')[0]
                  : staffSession
                    ? 'Staff Desk'
                    : 'Sign In',
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                data-modal={item.id}
                onClick={() => setActiveModal(item.id)}
                className="relative px-3.5 sm:px-4 py-1.5 rounded-full text-xs lg:text-sm font-medium text-[#DCD2C4] hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 transition-all duration-200 cursor-pointer flex items-center gap-1.5"
              >
                <RandomLetterSwap
                  label={item.label}
                  staggerDuration={0.025}
                  transition={{ duration: 0.6, type: 'spring' }}
                />
                {item.id === 'profile' && myNotifications.some((n) => !n.is_read) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF7A1A]" aria-label="Unread notifications" />
                )}
              </button>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            {profileData || staffSession ? (
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#DCD2C4] text-xs lg:text-sm font-medium hover:border-red-500/50 hover:text-red-400 hover:bg-red-500/10 transition-all cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </motion.div>
            ) : (
              <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
                <button
                  type="button"
                  data-modal="register"
                  onClick={() => setActiveModal('register')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs lg:text-sm font-medium hover:border-[#FF7A1A]/60 hover:text-[#FF7A1A] hover:bg-[#FF7A1A]/10 transition-all cursor-pointer"
                >
                  <span>Register</span>
                </button>
              </motion.div>
            )}

            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <button
                type="button"
                data-modal="book"
                onClick={() => setActiveModal('book')}
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-full bg-[#F4F1EA] text-black text-xs sm:text-sm font-display font-bold hover:bg-[#FF7A1A] hover:text-black transition-all shadow-[0_2px_14px_rgba(255,122,26,0.3)] cursor-pointer"
              >
                <span>Book a drop-off</span>
                <ArrowRight className="w-3.5 h-3.5 text-black" />
              </button>
            </motion.div>
          </div>

          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="p-2 rounded-full text-[#F4F1EA]/80 hover:bg-[#F4F1EA]/10 md:hidden transition-colors"
            aria-label="Toggle navigation menu"
          >
            {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </header>

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              className="pointer-events-auto mt-2 w-full max-w-5xl rounded-3xl liquid-glass p-5 space-y-4 md:hidden shadow-2xl border border-[#F4F1EA]/15"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="flex flex-col space-y-2 font-medium text-sm">
                <button
                  type="button"
                  data-modal="complaint"
                  onClick={() => { setMenuOpen(false); setActiveModal('complaint') }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[#DCD2C4] hover:text-[#FF7A1A] hover:bg-[#F4F1EA]/10 transition-colors cursor-pointer"
                >
                  Complaint
                </button>
                <button
                  type="button"
                  data-modal="track"
                  onClick={() => { setMenuOpen(false); setActiveModal('track') }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[#DCD2C4] hover:text-[#FF7A1A] hover:bg-[#F4F1EA]/10 transition-colors cursor-pointer"
                >
                  Track ID
                </button>
                <button
                  type="button"
                  data-modal="profile"
                  onClick={() => { setMenuOpen(false); setActiveModal('profile') }}
                  className="flex items-center gap-2 w-full text-left px-3 py-2 rounded-xl text-[#DCD2C4] hover:text-[#FF7A1A] hover:bg-[#F4F1EA]/10 transition-colors cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#FF7A1A]" />
                  <span>{profileData ? profileData.name : staffSession ? `Staff · ${staffSession.name}` : 'Sign In'}</span>
                </button>
                <button
                  type="button"
                  data-ui-toggle="true"
                  onClick={() => switchInterfaceMode('admin')}
                  className="flex items-center gap-2 w-full text-left px-3 py-2 rounded-xl text-[#FF7A1A] bg-[#FF7A1A]/10 border border-[#FF7A1A]/30 hover:bg-[#FF7A1A]/20 transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  <span>Switch to Admin Interface</span>
                </button>
                <button
                  type="button"
                  data-modal="register"
                  onClick={() => { setMenuOpen(false); setActiveModal('register') }}
                  className="w-full text-left px-3 py-2 rounded-xl text-[#DCD2C4] hover:text-[#FF7A1A] hover:bg-[#F4F1EA]/10 transition-colors cursor-pointer"
                >
                  Register
                </button>
                {(profileData || staffSession) && (
                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); handleLogout() }}
                    className="flex items-center gap-2 w-full text-left px-3 py-2 rounded-xl text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
              <div className="pt-3 border-t border-[#F4F1EA]/10">
                <button
                  type="button"
                  data-modal="book"
                  className="w-full text-center rounded-full bg-[#F4F1EA] py-3 text-sm font-bold text-black shadow-md hover:bg-[#FF7A1A] transition-colors cursor-pointer"
                  onClick={() => { setMenuOpen(false); setActiveModal('book') }}
                >
                  Book a drop-off
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ── SECTION 1: HERO SECTION ───────────────────────────────────────── */}
      <section className="pointer-events-none relative z-10 min-h-screen flex items-center pt-28 pb-16 px-5 sm:px-8 max-w-7xl mx-auto">
        <div className="w-full flex flex-col lg:flex-row items-center">
          <div className="pointer-events-auto lg:w-1/2 max-w-2xl py-8">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={heroInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="inline-flex flex-wrap items-center gap-2.5 mb-6"
            >
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-semibold tracking-wide backdrop-blur-md">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF7A1A] shadow-[0_0_8px_#FF7A1A] animate-pulse" />
                Smart Laundry for Hostel Life
              </span>

              <div
                data-ui-toggle="true"
                className="inline-flex items-center p-1 rounded-full border border-[#F4F1EA]/20 bg-black/70 backdrop-blur-md"
                role="group"
                aria-label="Toggle between User Interface and Admin Interface"
              >
                <button
                  type="button"
                  aria-pressed="true"
                  onClick={() => switchInterfaceMode('user')}
                  className="px-3 py-1 rounded-full text-[11px] font-mono font-bold bg-[#F4F1EA] text-black transition cursor-pointer"
                >
                  User UI
                </button>
                <button
                  type="button"
                  onClick={() => switchInterfaceMode('admin')}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-mono text-[#DCD2C4] hover:text-[#FF7A1A] transition cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Admin UI</span>
                </button>
              </div>
            </motion.div>

            <motion.h1
              className="text-[2.6rem] sm:text-5xl lg:text-[3.8rem] font-display font-extrabold leading-[1.08] tracking-tight text-[#F4F1EA] mb-6"
              initial={{ opacity: 0, y: 20 }}
              animate={heroInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              From dirty bag to fresh clothes,{' '}
              <span className="relative whitespace-nowrap">
                <span className="relative z-10 text-gradient-mono">on autopilot.</span>
                <motion.span
                  className="absolute bottom-1.5 left-0 right-0 h-[3px] bg-[#FF7A1A] shadow-[0_0_10px_#FF7A1A] rounded-full -z-0"
                  initial={{ scaleX: 0, originX: 0 }}
                  animate={heroInView ? { scaleX: 1 } : {}}
                  transition={{ duration: 0.7, delay: 0.65 }}
                />
              </span>
            </motion.h1>

            <motion.p
              className="text-base md:text-lg text-[#DCD2C4] leading-relaxed mb-8 max-w-lg"
              initial={{ opacity: 0 }}
              animate={heroInView ? { opacity: 1 } : {}}
              transition={{ duration: 0.5, delay: 0.35 }}
            >
              Drop your laundry at the Laundry Counter, track every garment through washing, drying, ironing, and packaging, and collect spotless clothes in 24 hours.
            </motion.p>

            <motion.div
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5"
              initial={{ opacity: 0, y: 12 }}
              animate={heroInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: 0.45 }}
            >
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
                <button
                  type="button"
                  data-modal="book"
                  onClick={() => setActiveModal('book')}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#F4F1EA] text-black text-sm font-display font-bold hover:bg-[#FF7A1A] hover:text-black transition-all shadow-[0_4px_20px_rgba(255,122,26,0.25)] cursor-pointer"
                >
                  Book a drop-off →
                </button>
              </motion.div>

              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
                <button
                  type="button"
                  data-modal="register"
                  onClick={() => setActiveModal('register')}
                  className="inline-flex w-full sm:w-auto items-center justify-center gap-2 px-6 py-3.5 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-sm font-medium hover:border-[#FF7A1A]/60 hover:text-[#FF7A1A] hover:bg-[#FF7A1A]/10 backdrop-blur-md transition-all cursor-pointer"
                >
                  Register
                </button>
              </motion.div>
            </motion.div>

            <motion.ul
              className="mt-8 flex flex-wrap gap-6 text-sm text-[#DCD2C4] font-medium"
              initial={{ opacity: 0 }}
              animate={heroInView ? { opacity: 1 } : {}}
              transition={{ delay: 0.55, duration: 0.5 }}
            >
              <li className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#FF7A1A]" />
                <span>Laundry Counter in your hostel</span>
              </li>
              <li className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#FF7A1A]" />
                <span>24h guaranteed turnaround</span>
              </li>
              <li className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#FF7A1A]" />
                <span>Eco-certified wash</span>
              </li>
            </motion.ul>
          </div>

          <div className="lg:w-1/2 min-h-[460px] pointer-events-none" />
        </div>
      </section>

      <aside aria-label="3D model control tip" className="pointer-events-none fixed bottom-5 right-6 md:right-10 z-20 hidden md:flex items-center gap-2 px-4 py-2 rounded-full bg-black/80 border border-[#F4F1EA]/15 backdrop-blur-md text-xs text-[#DCD2C4]">
        <Compass className="h-4 w-4 text-[#FF7A1A] animate-spin-slow" />
        <span>Drag to rotate · Hover stations to inspect</span>
      </aside>

      {/* ── SECTION 2: LIVE LAUNDRY OPERATIONS DASHBOARD ────────────────── */}
      <section id="dashboard" className="relative z-20 pt-16 pb-24 px-5 sm:px-8 max-w-7xl mx-auto bg-black">
        <div className="flex flex-col lg:flex-row items-center gap-14">
          <div className="lg:w-1/2">
            <span className="text-xs uppercase font-mono tracking-widest text-[#FF7A1A] font-semibold">
              Real-Time Control
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-display font-extrabold text-[#F4F1EA] mt-2 leading-tight">
              Live automated load tracking from bag to doorstep.
            </h2>
            <p className="mt-5 text-[#DCD2C4] leading-relaxed text-base md:text-lg">
              Our automated system coordinates sorting, temperature-controlled washing,
              gentle drying, and steam finishing load-by-load. Customers and operators
              receive live updates every step of the journey.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#0C0C0E] border border-[#F4F1EA]/10 shadow-lg">
                <div className="text-2xl font-display font-bold text-[#F4F1EA]">
                  {stats ? stats.customers.toLocaleString() : '—'}
                </div>
                <div className="text-xs text-[#A89F91] mt-1 uppercase font-mono">Registered Accounts</div>
              </div>
              <div className="p-5 rounded-2xl bg-[#0C0C0E] border border-[#F4F1EA]/10 shadow-lg">
                <div className="text-2xl font-display font-bold text-[#FF7A1A]">
                  {stats ? stats.pending : '—'}
                </div>
                <div className="text-xs text-[#A89F91] mt-1 uppercase font-mono">Active Loads</div>
              </div>
            </div>
          </div>

          {/* Live Database Operations Card */}
          <div className="lg:w-1/2 w-full">
            <div className="rounded-2xl border border-[#F4F1EA]/15 bg-[#0A0A0D]/95 backdrop-blur-2xl p-6 shadow-2xl">
              <div className="flex items-center justify-between pb-4 border-b border-[#F4F1EA]/10 mb-5">
                <div className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-full bg-[#EF4444]" />
                  <div className="w-3 h-3 rounded-full bg-[#22C55E]" />
                  <div className="w-3 h-3 rounded-full bg-[#FACC15]" />
                </div>
                <span className="text-xs font-mono text-[#DCD2C4] tracking-wider">
                  HYDRAWASH // OPS MONITOR
                </span>
                <span className="text-[10px] text-[#FF7A1A] bg-[#FF7A1A]/10 border border-[#FF7A1A]/30 px-2 py-0.5 rounded-full font-mono">
                  {stats ? '● LIVE DB' : '○ OFFLINE'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 mb-6">
                {[
                  { label: 'Active Loads', val: stats ? stats.pending : '—', delta: 'In Queue', accent: true },
                  { label: 'Delivered', val: stats ? stats.delivered : '—', delta: 'Completed', accent: false },
                  { label: 'Items Cleaned', val: stats ? stats.items_cleaned : '—', delta: 'Verified', accent: false },
                ].map((m, i) => (
                  <div key={i} className="p-3.5 rounded-xl bg-[#131418] border border-[#F4F1EA]/10">
                    <p className="text-[10px] uppercase font-mono tracking-wider text-[#A89F91] mb-1">{m.label}</p>
                    <p className={`text-xl font-display font-bold ${m.accent ? 'text-[#FF7A1A]' : 'text-[#F4F1EA]'}`}>{m.val}</p>
                    <p className="text-[11px] text-[#DCD2C4] font-medium mt-0.5">{m.delta}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-3 mb-6">
                <p className="text-xs font-semibold text-[#F4F1EA] uppercase tracking-wider font-mono">
                  Active Orders in Database
                </p>
                {activeBatches.length > 0 ? (
                  activeBatches.map((b) => (
                    <div key={b.order_code} className="flex items-center justify-between p-3.5 rounded-xl bg-[#131418] border border-[#F4F1EA]/10">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#FF7A1A]/10 border border-[#FF7A1A]/20 flex items-center justify-center text-[#FF7A1A]">
                          <Package className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#F4F1EA]">Order #{b.order_code} · {b.bag_id}</p>
                          <p className="text-[11px] text-[#A89F91]">{b.residence_name} · {b.total_count} items</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono font-medium text-[#FF7A1A] bg-[#FF7A1A]/10 border border-[#FF7A1A]/30 px-2.5 py-1 rounded-full">
                        {b.status}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="p-4 rounded-xl bg-[#131418] border border-[#F4F1EA]/10 text-xs text-[#A89F91] font-mono text-center">
                    {stats ? 'No active orders currently in queue.' : 'Start backend server to load live MySQL queue.'}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-[#F4F1EA] uppercase tracking-wider font-mono">
                    Recorded Daily Throughput
                  </p>
                  <span className="text-[10px] font-mono text-[#A89F91]">
                    {hoveredBar !== null && dailyThroughput[hoveredBar]
                      ? `${dailyThroughput[hoveredBar].day}: ${dailyThroughput[hoveredBar].items_received} items`
                      : `${dailyThroughput.length} day(s) in MySQL`}
                  </span>
                </div>
                {dailyThroughput.length > 0 ? (
                  <div className="relative flex items-end gap-2 h-24 px-1 pt-2">
                    {dailyThroughput.map((row, idx) => {
                      const itemsVal = Number(row.items_received || 0)
                      const heightPct = Math.max(12, Math.round((itemsVal / maxDailyItems) * 100))
                      const isHovered = hoveredBar === idx
                      return (
                        <div
                          key={row.day || idx}
                          className="flex-1 flex flex-col items-center gap-1.5 cursor-pointer group"
                          onMouseEnter={() => setHoveredBar(idx)}
                          onMouseLeave={() => setHoveredBar(null)}
                        >
                          <div
                            className={`w-full rounded-t-md transition-all duration-300 ${
                              isHovered ? 'bg-[#FF7A1A] shadow-[0_0_12px_#FF7A1A]' : 'bg-[#222126] group-hover:bg-[#FF7A1A]/70'
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className={`text-[9px] font-mono ${isHovered ? 'text-[#FF7A1A] font-bold' : 'text-[#A89F91]'}`}>
                            {String(row.day).slice(5)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="h-16 flex items-center justify-center text-xs text-[#A89F91] font-mono border border-[#F4F1EA]/5 rounded-xl">
                    No throughput records yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 4: HOW IT WORKS ───────────────────────────────────────── */}
      <section id="how-it-works" className="relative z-20 py-20 px-5 sm:px-8 max-w-7xl mx-auto border-t border-[#F4F1EA]/10 bg-black">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs uppercase font-mono tracking-widest text-[#FF7A1A] font-semibold">
            Simple 4-Step Process
          </span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-display font-extrabold text-[#F4F1EA] mt-2">
            How HydraWash works.
          </h2>
          <p className="mt-4 text-[#DCD2C4] text-base md:text-lg">
            Effortless fabric care delivered directly to your front door.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { step: '01', title: 'Register Account', desc: 'Sign up with your university email to receive a unique Bag ID and active plan.' },
            { step: '02', title: 'Laundry Counter Drop-off', desc: 'Hand over your tagged laundry bag at your hostel counter.' },
            { step: '03', title: 'Smart Cleaning', desc: 'Clothes are sorted, washed, dried, and steam pressed with live status tracking.' },
            { step: '04', title: '24-Hour Return', desc: 'Fresh garments are delivered back ready for pickup.' },
          ].map((s, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-[#F4F1EA]/10 bg-[#0C0C0E] p-6 shadow-md hover:border-[#FF7A1A]/40 hover:-translate-y-1 transition-all duration-300 group"
            >
              <span className="text-3xl font-display font-bold text-[#FF7A1A]/40 group-hover:text-[#FF7A1A] transition-colors">
                {s.step}
              </span>
              <h3 className="text-lg font-display font-bold text-[#F4F1EA] mt-3 group-hover:text-[#FF7A1A] transition-colors">
                {s.title}
              </h3>
              <p className="text-xs text-[#DCD2C4] mt-2 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── SECTION 5: FOOTER ─────────────────────────────────────────────── */}
      <section className="relative z-20 w-full overflow-hidden border-t border-[#F4F1EA]/10 bg-black">
        <PushpinTearFooter
          brand="HydraWash."
          name="HydraWash Care"
          logoHref="#"
          logo={
            <div className="flex items-center">
              <img
                src="/logo.png"
                alt="HydraWash"
                className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_0_14px_rgba(255,122,26,0.4)]"
              />
            </div>
          }
          sheet="#09090B"
          paper="#FF7A1A"
          sheetInk="#F4F1EA"
          paperInk="#000000"
          seed={11}
          height="100svh"
          email="support@hydrawash.in"
          newsletter={{ label: 'campus laundry updates', placeholder: 'Enter university email' }}
          status={{ label: 'campus laundry · 24/7' }}
          mark="HW / 2026"
          timeZone="Asia/Kolkata"
          timeLabel="IST"
          socials={[
            { icon: 'x', label: 'X', href: '#' },
            { icon: 'ig', label: 'Instagram', href: '#' },
            { icon: 'linkedin', label: 'LinkedIn', href: '#' },
            { icon: 'github', label: 'GitHub', href: '#' },
          ]}
          columns={[
            {
              title: 'services',
              links: [
                { label: 'Book a Drop-off', href: '#book' },
                { label: 'Register', href: '#register' },
                { label: 'Track Order', href: '#tracking' },
                { label: 'Profile', href: '#profile' },
                { label: 'Complaint', href: '#complaint' },
              ],
              cta: { label: 'book drop-off.', href: '#book' },
            },
            {
              title: 'operations',
              links: [
                { label: 'Live Dashboard', href: '#dashboard' },
                { label: 'Real-time Tracker', href: '#tracking' },
                { label: 'Register Account', href: '#register' },
                { label: 'Complaint Desk', href: '#complaint' },
              ],
              cta: { label: 'track load.', href: '#tracking' },
            },
          ]}
          sideLinks={[
            { icon: 'shield', label: 'privacy policy', href: '#' },
            { icon: 'doc', label: 'terms & care standards', href: '#' },
          ]}
          chat={{ label: 'support' }}
          copyright="© 2026 HydraWash. All rights reserved."
          credit="campus fabric care"
          handle={{ label: '@hydrawash', href: '#' }}
        />
      </section>

      {/* ── UNIFIED POPUP MODALS ──────────────────────────────────────────── */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {activeModal && (
            <div
              id="hydrawash-modal-portal"
              style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 999999 }}
              className="fixed inset-0 z-[999999] overflow-y-auto overflow-x-hidden"
            >
              <motion.div
                key="modal-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
                className="fixed inset-0 bg-black/85 backdrop-blur-md"
                onClick={closeModal}
              />

              <div className="min-h-full flex items-center justify-center p-4 sm:p-6 relative z-10 pointer-events-none">
                {/* ── TRACK ID MODAL ────────────────────────────────────────── */}
                {activeModal === 'track' && (
                  <motion.div
                    key="modal-track"
                    initial={{ opacity: 0, scale: 0.94, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 20 }}
                    transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto relative z-10 w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-3xl bg-[#09090B] border border-[#F4F1EA]/15 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-6 sm:p-8 my-auto"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="tracking-modal-title"
                  >
                    <button
                      type="button"
                      onClick={closeModal}
                      className="absolute top-5 right-5 z-30 p-2 rounded-full text-[#DCD2C4]/70 hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 border border-[#F4F1EA]/10 bg-black/60 transition-colors cursor-pointer"
                      aria-label="Close tracking popup"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <div className="mb-6 pr-8">
                      <h2 id="tracking-modal-title" className="text-2xl sm:text-3xl font-display font-extrabold text-[#F4F1EA] tracking-tight">
                        Track Your Laundry
                      </h2>
                    </div>

                    <div className="w-full flex justify-center">
                      <TrackingWidget autoFocus={true} initialOrderCode={trackOrderCode} />
                    </div>
                  </motion.div>
                )}

                {/* ── COMPLAINT MODAL ───────────────────────────────────────── */}
                {activeModal === 'complaint' && (
                  <motion.div
                    key="modal-complaint"
                    initial={{ opacity: 0, scale: 0.94, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 20 }}
                    transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#09090B] border border-[#F4F1EA]/15 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-6 sm:p-8 my-auto"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="complaint-modal-title"
                  >
                    <button
                      type="button"
                      onClick={closeModal}
                      className="absolute top-5 right-5 z-30 p-2 rounded-full text-[#DCD2C4]/70 hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 border border-[#F4F1EA]/10 bg-black/60 transition-colors cursor-pointer"
                      aria-label="Close complaint popup"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    {complaintSuccess ? (
                      <div className="py-4 text-center flex flex-col items-center">
                        <div className="w-12 h-12 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E] mb-3">
                          <CheckCircle2 className="w-7 h-7" />
                        </div>
                        <h3 className="text-2xl font-display font-extrabold text-[#F4F1EA] mb-2">
                          Complaint Logged
                        </h3>
                        <div className="my-3 px-4 py-2.5 rounded-2xl bg-black/60 border border-[#FF7A1A]/30 text-center w-full max-w-xs">
                          <span className="text-[11px] text-[#DCD2C4]/60 uppercase tracking-wider block">Ticket Reference</span>
                          <span className="text-lg font-mono font-bold text-[#FF7A1A]">{complaintSuccess.ticketId}</span>
                        </div>
                        <p className="text-xs text-[#DCD2C4]/80 max-w-sm mb-6 leading-relaxed">
                          {complaintSuccess.message}
                        </p>
                        <div className="flex gap-3 w-full">
                          <button
                            type="button"
                            onClick={() => {
                              setComplaintSuccess(null)
                              setComplaintForm({ ...EMPTY_COMPLAINT_FORM, bagId: profileData?.bag_id || '' })
                            }}
                            className="flex-1 py-3 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-semibold hover:border-[#FF7A1A]/40 transition cursor-pointer"
                          >
                            File Another
                          </button>
                          <button
                            type="button"
                            onClick={closeModal}
                            className="flex-1 py-3 rounded-full bg-[#F4F1EA] text-black text-xs font-display font-bold hover:bg-[#FF7A1A] transition shadow-md cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="mb-5 pr-8">
                          <h2 id="complaint-modal-title" className="text-2xl font-display font-extrabold text-[#F4F1EA] tracking-tight">
                            File a Service Issue
                          </h2>
                        </div>

                        {profileData && (
                          <div className="mb-4 px-3.5 py-2 rounded-xl bg-[#F4F1EA]/5 border border-[#F4F1EA]/10 flex items-center justify-between text-xs">
                            <span className="text-[#DCD2C4]">
                              Signed in: <strong className="text-[#F4F1EA]">{profileData.name}</strong> ({profileData.bag_id})
                            </span>
                            <button
                              type="button"
                              onClick={handleLogout}
                              className="text-[11px] font-mono text-[#FF7A1A] hover:underline cursor-pointer"
                            >
                              Switch account
                            </button>
                          </div>
                        )}

                        {complaintError && (
                          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{complaintError}</span>
                          </div>
                        )}

                        <form onSubmit={handleComplaintSubmit} className="space-y-3.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Order Code
                              </label>
                              <input
                                type="text"
                                placeholder="6-digit code (optional)"
                                value={complaintForm.orderCode}
                                onChange={(e) => setComplaintForm({ ...complaintForm, orderCode: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Bag ID
                              </label>
                              <input
                                type="text"
                                readOnly={Boolean(profileData?.bag_id)}
                                placeholder="Registered Bag ID (optional)"
                                value={profileData?.bag_id || complaintForm.bagId}
                                onChange={(e) => setComplaintForm({ ...complaintForm, bagId: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Residence *
                            </label>
                            <select
                              required
                              value={complaintForm.residenceName}
                              onChange={(e) => setComplaintForm({ ...complaintForm, residenceName: e.target.value })}
                              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                complaintForm.residenceName ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                              }`}
                            >
                              <option value="" disabled>Select residence</option>
                              {RESIDENCE_OPTIONS.map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Issue Reason *
                            </label>
                            <select
                              required
                              value={complaintForm.issueType}
                              onChange={(e) => setComplaintForm({ ...complaintForm, issueType: e.target.value })}
                              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                complaintForm.issueType ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                              }`}
                            >
                              <option value="" disabled>Select issue reason</option>
                              {ISSUE_REASONS.map((reason) => (
                                <option key={reason} value={reason}>{reason}</option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Description *
                            </label>
                            <textarea
                              rows={3}
                              required
                              placeholder="Describe your garment issue..."
                              value={complaintForm.description}
                              onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition resize-none"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={complaintSubmitting}
                            className="w-full py-3 rounded-full bg-[#FF7A1A] hover:bg-[#ff8c38] text-black text-xs font-display font-bold shadow-[0_4px_20px_rgba(255,122,26,0.3)] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            {complaintSubmitting ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                <span>Submitting...</span>
                              </>
                            ) : (
                              <>
                                <span>Submit Complaint</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </form>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ── PROFILE / ACCOUNT / STAFF DESK / SIGN-IN MODAL ────────── */}
                {activeModal === 'profile' && (
                  <motion.div
                    key="modal-profile"
                    initial={{ opacity: 0, scale: 0.94, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 20 }}
                    transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                    onClick={(e) => e.stopPropagation()}
                    className={`pointer-events-auto relative z-10 w-full ${staffSession ? 'max-w-2xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto rounded-3xl bg-[#09090B] border border-[#F4F1EA]/15 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-6 sm:p-8 my-auto`}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="profile-modal-title"
                  >
                    <button
                      type="button"
                      onClick={closeModal}
                      className="absolute top-5 right-5 z-30 p-2 rounded-full text-[#DCD2C4]/70 hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 border border-[#F4F1EA]/10 bg-black/60 transition-colors cursor-pointer"
                      aria-label="Close account popup"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    <div className="mb-5 pr-8">
                      <h2 id="profile-modal-title" className="text-2xl font-display font-extrabold text-[#F4F1EA] tracking-tight">
                        {staffSession ? 'Staff Counter Desk' : profileData ? 'My Account' : 'Sign In'}
                      </h2>
                    </div>

                    {profileLoading ? (
                      <div className="py-10 flex justify-center">
                        <div className="w-6 h-6 border-2 border-[#FF7A1A] border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : staffSession ? (
                      <div>
                        <div className="p-4 rounded-2xl bg-black/60 border border-[#F4F1EA]/10 mb-4 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-[#FF7A1A]/20 border border-[#FF7A1A]/40 flex items-center justify-center text-base font-display font-bold text-[#FF7A1A]">
                              {getInitials(staffSession.name)}
                            </div>
                            <div>
                              <h3 className="text-sm font-display font-bold text-[#F4F1EA]">{staffSession.name}</h3>
                              <p className="text-[11px] font-mono text-[#FF7A1A]">{staffSession.role} Account</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              data-ui-toggle="true"
                              onClick={() => switchInterfaceMode('admin')}
                              className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-full bg-[#FF7A1A] text-black text-xs font-display font-bold hover:bg-[#ff8c38] transition cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              <span>Full Admin Console</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleLogout}
                              className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-full border border-red-500/30 text-red-400 text-xs hover:bg-red-500/10 transition cursor-pointer"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              <span>Sign Out</span>
                            </button>
                          </div>
                        </div>

                        <div className="flex gap-2 mb-4 border-b border-[#F4F1EA]/10 pb-3">
                          {[
                            { id: 'queue', label: `Order Queue (${staffOrders.length})` },
                            { id: 'complaints', label: `Complaints (${staffComplaints.length})` },
                          ].map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setStaffTab(t.id)}
                              className={`px-3.5 py-1.5 rounded-full text-xs font-mono transition cursor-pointer ${
                                staffTab === t.id
                                  ? 'bg-[#FF7A1A] text-black font-bold'
                                  : 'bg-[#141416] text-[#DCD2C4]/70 hover:text-[#F4F1EA]'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>

                        {staffActionError && (
                          <div className="mb-3 px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{staffActionError}</span>
                          </div>
                        )}

                        {staffTab === 'queue' ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <input
                                type="text"
                                placeholder="Search order code, Bag ID, or name..."
                                value={staffOrderFilter.q}
                                onChange={(e) => {
                                  const next = { ...staffOrderFilter, q: e.target.value }
                                  setStaffOrderFilter(next)
                                  loadStaffPortalData(next)
                                }}
                                className="px-3 py-2 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A]"
                              />
                              <select
                                value={staffOrderFilter.status}
                                onChange={(e) => {
                                  const next = { ...staffOrderFilter, status: e.target.value }
                                  setStaffOrderFilter(next)
                                  loadStaffPortalData(next)
                                }}
                                className="px-3 py-2 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs focus:outline-none focus:border-[#FF7A1A] cursor-pointer"
                              >
                                <option value="">All statuses</option>
                                {['Created', 'Pending', 'Accepted', 'Ready', 'Delivered', 'Reverted'].map((st) => (
                                  <option key={st} value={st}>{st}</option>
                                ))}
                              </select>
                            </div>

                            {staffOrders.length > 0 ? (
                              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                                {staffOrders.map((ord) => {
                                  const nextOptions = STAFF_NEXT_STATUS[ord.status] || []
                                  const visibleOptions = staffSession.role === 'Delivery'
                                    ? nextOptions.filter((s) => s === 'Delivered')
                                    : nextOptions
                                  return (
                                    <div key={ord.order_code} className="p-3 rounded-xl bg-[#141416] border border-[#F4F1EA]/10 text-xs space-y-2">
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                          <span className="font-mono font-bold text-[#FF7A1A]">#{ord.order_code}</span>
                                          <span className="mx-1.5 text-[#A89F91]">·</span>
                                          <span className="font-semibold text-[#F4F1EA]">{ord.customer}</span>
                                          <span className="ml-2 font-mono text-[10px] text-[#22C55E]">{ord.bag_id}</span>
                                        </div>
                                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FF7A1A]/15 text-[#FF7A1A]">
                                          {ord.status}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A89F91]">
                                        <span>{ord.residence_name} · {ord.total_count} pcs</span>
                                        <div className="flex flex-wrap gap-1.5">
                                          {visibleOptions.map((nxt) => (
                                            <button
                                              key={nxt}
                                              type="button"
                                              onClick={() => handleStaffOrderAdvance(ord.order_code, nxt)}
                                              className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold transition cursor-pointer ${
                                                nxt === 'Reverted'
                                                  ? 'border border-red-500/40 text-red-400 hover:bg-red-500/10'
                                                  : 'bg-[#F4F1EA] text-black hover:bg-[#FF7A1A]'
                                              }`}
                                            >
                                              Mark {nxt}
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            ) : (
                              <div className="p-4 rounded-xl bg-[#141416] text-xs text-[#A89F91] font-mono text-center">
                                No matching orders in queue.
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                            {staffComplaints.length > 0 ? staffComplaints.map((cp) => (
                              <div key={cp.complaint_id} className="p-3 rounded-xl bg-[#141416] border border-[#F4F1EA]/10 text-xs space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono font-bold text-[#FF7A1A]">{cp.ticket_code}</span>
                                  <select
                                    value={cp.status}
                                    onChange={(e) => handleStaffComplaintStatus(cp.complaint_id, e.target.value)}
                                    className="px-2 py-1 rounded-lg bg-black border border-[#F4F1EA]/15 text-[10px] font-mono text-[#F4F1EA] cursor-pointer"
                                  >
                                    {['Pending', 'In Review', 'Resolved', 'Closed'].map((st) => (
                                      <option key={st} value={st}>{st}</option>
                                    ))}
                                  </select>
                                </div>
                                <p className="font-semibold text-[#F4F1EA]">{cp.issue_type}</p>
                                <p className="text-[#DCD2C4]/75 text-[11px]">{cp.description}</p>
                                <p className="text-[10px] font-mono text-[#A89F91]">
                                  {cp.customer_name || 'Guest'} {cp.bag_id ? `(${cp.bag_id})` : ''} {cp.residence_name ? `· ${cp.residence_name}` : ''} {cp.order_code ? `· Order #${cp.order_code}` : ''}
                                </p>
                              </div>
                            )) : (
                              <div className="p-4 rounded-xl bg-[#141416] text-xs text-[#A89F91] font-mono text-center">
                                No complaints filed.
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : profileData ? (
                      <>
                        <div className="p-4 rounded-2xl bg-black/60 border border-[#F4F1EA]/10 mb-4 flex items-center gap-4">
                          <div className="w-12 h-12 rounded-2xl bg-[#FF7A1A]/20 border border-[#FF7A1A]/40 flex items-center justify-center text-lg font-display font-bold text-[#FF7A1A]">
                            {getInitials(profileData.name)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-display font-bold text-[#F4F1EA] truncate">{profileData.name}</h3>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 text-[#22C55E]">
                                {profileData.account_status}
                              </span>
                            </div>
                            <p className="text-xs text-[#DCD2C4]/70 font-mono mt-0.5">
                              ID: #{profileData.customer_id}{profileData.roll_number ? ` · Roll: ${profileData.roll_number}` : ''}
                            </p>
                            <div className="flex items-center gap-2 mt-1 text-[11px] text-[#FF7A1A]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                              <span className="font-mono font-bold">Bag ID: {profileData.bag_id}</span>
                              <span className="text-[#A89F91]">
                                · {profileData.campus} ({profileData.residence}{profileData.room_number ? `, ${profileData.room_number}` : ''})
                              </span>
                            </div>
                          </div>
                        </div>

                        {homeData?.quota && (
                          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#18181B] to-[#0E0E10] border border-[#FF7A1A]/30 mb-4">
                            <div className="flex items-center justify-between mb-2">
                              <div className="flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-[#FF7A1A]" />
                                <span className="text-xs font-display font-bold text-[#F4F1EA]">{homeData.quota.plan_name}</span>
                              </div>
                              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FF7A1A]/15 border border-[#FF7A1A]/40 text-[#FF7A1A]">
                                {homeData.quota.cycles_total === null ? 'Unlimited' : `${homeData.quota.cycles_left} Cycles Left`}
                              </span>
                            </div>
                            {homeData.quota.cycles_total !== null && (
                              <div className="w-full bg-black/60 rounded-full h-2 mb-2 overflow-hidden border border-[#F4F1EA]/10">
                                <div
                                  className="bg-[#FF7A1A] h-full rounded-full transition-all"
                                  style={{ width: `${Math.min(100, Math.round((homeData.quota.cycles_used / homeData.quota.cycles_total) * 100))}%` }}
                                />
                              </div>
                            )}
                            <div className="flex items-center justify-between text-[10px] font-mono text-[#DCD2C4]/70">
                              <span>
                                {homeData.quota.cycles_total === null
                                  ? `Cycles used: ${homeData.quota.cycles_used} (Free)`
                                  : `Cycles used: ${homeData.quota.cycles_used} / ${homeData.quota.cycles_total}`}
                              </span>
                              <span>Valid until: {String(homeData.quota.end_date).slice(0, 10)}</span>
                            </div>
                          </div>
                        )}

                        <div className="flex gap-1.5 mb-4 border-b border-[#F4F1EA]/10 pb-3">
                          {[
                            { id: 'orders', label: 'My Orders' },
                            {
                              id: 'inbox',
                              label: `Inbox${myNotifications.filter((n) => !n.is_read).length ? ` (${myNotifications.filter((n) => !n.is_read).length})` : ''}`,
                            },
                            { id: 'settings', label: 'Settings' },
                          ].map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => setAccountTab(t.id)}
                              className={`flex-1 py-1.5 rounded-full text-xs font-mono transition cursor-pointer ${
                                accountTab === t.id
                                  ? 'bg-[#FF7A1A] text-black font-bold'
                                  : 'bg-[#141416] text-[#DCD2C4]/70 hover:text-[#F4F1EA]'
                              }`}
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>

                        {accountTab === 'orders' && (
                          <div className="mb-5 space-y-2.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                placeholder="Search order code..."
                                value={orderFilter.q}
                                onChange={(e) => {
                                  const next = { ...orderFilter, q: e.target.value }
                                  setOrderFilter(next)
                                  loadCustomerPortalData(next)
                                }}
                                className="px-3 py-2 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] font-mono"
                              />
                              <select
                                value={orderFilter.status}
                                onChange={(e) => {
                                  const next = { ...orderFilter, status: e.target.value }
                                  setOrderFilter(next)
                                  loadCustomerPortalData(next)
                                }}
                                className="px-3 py-2 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs focus:outline-none focus:border-[#FF7A1A] cursor-pointer"
                              >
                                <option value="">All statuses</option>
                                {['Created', 'Pending', 'Accepted', 'Ready', 'Delivered', 'Reverted'].map((st) => (
                                  <option key={st} value={st}>{st}</option>
                                ))}
                              </select>
                            </div>

                            {myOrders.length > 0 ? (
                              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {myOrders.map((ord) => (
                                  <div
                                    key={ord.order_code}
                                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/5 text-xs hover:border-[#FF7A1A]/40 transition"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setTrackOrderCode(ord.order_code)
                                        setActiveModal('track')
                                      }}
                                      className="flex items-center gap-2 text-left cursor-pointer"
                                    >
                                      <span className="font-mono text-[#FF7A1A] font-bold">#{ord.order_code}</span>
                                      <span className="text-[10px] text-[#A89F91] font-mono">({ord.total_count} items)</span>
                                    </button>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          if (selectedMyOrder?.order_code === ord.order_code) {
                                            setSelectedMyOrder(null)
                                            return
                                          }
                                          setLoadingMyOrder(true)
                                          try {
                                            const detail = await fetchMyOrderDetail(ord.order_code)
                                            setSelectedMyOrder(detail)
                                          } catch {
                                            setSelectedMyOrder({
                                              order_code: ord.order_code,
                                              bag_id: profileData?.bag_id,
                                              status: ord.status,
                                              total_count: ord.total_count,
                                            })
                                          } finally {
                                            setLoadingMyOrder(false)
                                          }
                                        }}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#FF7A1A]/40 bg-[#FF7A1A]/10 text-[10px] font-mono text-[#FF7A1A] hover:bg-[#FF7A1A]/20 transition cursor-pointer"
                                      >
                                        <QrCode className="w-3 h-3" />
                                        <span>{selectedMyOrder?.order_code === ord.order_code ? 'Hide QR' : 'QR'}</span>
                                      </button>
                                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#FF7A1A]/15 text-[#FF7A1A]">
                                        {ord.status}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl bg-[#141416] border border-[#F4F1EA]/5 text-xs text-[#A89F91] font-mono text-center">
                                No orders found.
                              </div>
                            )}

                            {loadingMyOrder && (
                              <p className="text-[11px] font-mono text-[#A89F91] text-center py-2">Loading QR pass...</p>
                            )}

                            {selectedMyOrder && !loadingMyOrder && (
                              <div className="pt-2">
                                <QrCodeCard
                                  payload={selectedMyOrder.qr_payload}
                                  orderCode={selectedMyOrder.order_code}
                                  bagId={selectedMyOrder.bag_id || profileData?.bag_id}
                                  compact
                                />
                              </div>
                            )}
                          </div>
                        )}

                        {accountTab === 'inbox' && (
                          <div className="mb-5 space-y-3 max-h-60 overflow-y-auto pr-1">
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] font-mono uppercase text-[#DCD2C4]/70 flex items-center gap-1.5">
                                  <Bell className="w-3 h-3 text-[#FF7A1A]" />
                                  Order Updates
                                </span>
                                {myNotifications.some((n) => !n.is_read) && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await markAllNotificationsRead().catch(() => {})
                                      loadCustomerPortalData(orderFilter)
                                    }}
                                    className="text-[10px] font-mono text-[#FF7A1A] hover:underline cursor-pointer"
                                  >
                                    Mark all read
                                  </button>
                                )}
                              </div>
                              {myNotifications.length > 0 ? (
                                <div className="space-y-1.5">
                                  {myNotifications.map((n) => (
                                    <div
                                      key={n.notification_id}
                                      className={`p-2.5 rounded-xl border text-xs ${
                                        n.is_read
                                          ? 'bg-[#141416] border-[#F4F1EA]/5 text-[#DCD2C4]/70'
                                          : 'bg-[#FF7A1A]/10 border-[#FF7A1A]/30 text-[#F4F1EA]'
                                      }`}
                                    >
                                      <p className="font-semibold text-[11px]">{n.title}</p>
                                      <p className="text-[11px] text-[#A89F91]">{n.message}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="p-2.5 rounded-xl bg-[#141416] text-xs text-[#A89F91] font-mono text-center">
                                  No notifications yet.
                                </div>
                              )}
                            </div>

                            <div>
                              <span className="text-[10px] font-mono uppercase text-[#DCD2C4]/70 block mb-1.5">
                                My Complaints
                              </span>
                              {myComplaints.length > 0 ? (
                                <div className="space-y-1.5">
                                  {myComplaints.map((cp) => (
                                    <div key={cp.complaint_id} className="p-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/5 text-xs">
                                      <div className="flex items-center justify-between">
                                        <span className="font-mono font-bold text-[#FF7A1A]">{cp.ticket_code}</span>
                                        <span className="text-[10px] font-mono text-[#22C55E]">{cp.status}</span>
                                      </div>
                                      <p className="text-[11px] text-[#F4F1EA] mt-0.5">{cp.issue_type}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <div className="p-2.5 rounded-xl bg-[#141416] text-xs text-[#A89F91] font-mono text-center">
                                  No complaints filed.
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {accountTab === 'settings' && (
                          <form onSubmit={handleSaveProfileSettings} className="mb-5 space-y-2.5 text-xs">
                            {profileSaveErr && (
                              <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400">
                                {profileSaveErr}
                              </div>
                            )}
                            {profileSaveMsg && (
                              <div className="px-3 py-2 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-[#22C55E]">
                                {profileSaveMsg}
                              </div>
                            )}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[10px] font-mono uppercase text-[#DCD2C4]/70 mb-1">Full Name</label>
                                <input
                                  type="text"
                                  required
                                  value={editProfileForm.name}
                                  onChange={(e) => setEditProfileForm({ ...editProfileForm, name: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] focus:outline-none focus:border-[#FF7A1A]"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-mono uppercase text-[#DCD2C4]/70 mb-1">Phone</label>
                                <input
                                  type="tel"
                                  required
                                  value={editProfileForm.phone}
                                  onChange={(e) => setEditProfileForm({ ...editProfileForm, phone: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] focus:outline-none focus:border-[#FF7A1A] font-mono"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[10px] font-mono uppercase text-[#DCD2C4]/70 mb-1">Campus</label>
                                <select
                                  value={editProfileForm.campusName}
                                  onChange={(e) => setEditProfileForm({ ...editProfileForm, campusName: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-[#F4F1EA] cursor-pointer"
                                >
                                  <option value="" disabled>Select campus</option>
                                  {CAMPUS_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-mono uppercase text-[#DCD2C4]/70 mb-1">Residence</label>
                                <select
                                  value={editProfileForm.residenceName}
                                  onChange={(e) => setEditProfileForm({ ...editProfileForm, residenceName: e.target.value })}
                                  className="w-full px-3 py-2 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-[#F4F1EA] cursor-pointer"
                                >
                                  <option value="" disabled>Select residence</option>
                                  {RESIDENCE_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-mono uppercase text-[#DCD2C4]/70 mb-1">Room No.</label>
                              <input
                                type="text"
                                placeholder="Enter room no. (optional)"
                                value={editProfileForm.roomNumber}
                                onChange={(e) => setEditProfileForm({ ...editProfileForm, roomNumber: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] font-mono"
                              />
                            </div>
                            <div className="flex items-center justify-between pt-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  const reason = window.prompt('Optional reason for requesting account deletion:')
                                  if (reason === null) return
                                  try {
                                    await requestAccountDeletion(reason)
                                    await loadSession()
                                    setProfileSaveMsg('Account deletion request submitted for admin review.')
                                  } catch (err) {
                                    setProfileSaveErr(err.message || 'Could not submit request.')
                                  }
                                }}
                                className="text-[11px] font-mono text-red-400 hover:underline cursor-pointer"
                              >
                                Request Account Deletion
                              </button>
                              <button
                                type="submit"
                                disabled={profileSaving}
                                className="px-4 py-2 rounded-full bg-[#FF7A1A] text-black font-display font-bold hover:bg-[#ff8c38] transition cursor-pointer disabled:opacity-50"
                              >
                                {profileSaving ? 'Saving...' : 'Save Changes'}
                              </button>
                            </div>
                          </form>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveModal('book')}
                            className="flex-1 py-2.5 rounded-full bg-[#F4F1EA] text-black text-xs font-display font-bold hover:bg-[#FF7A1A] transition cursor-pointer text-center"
                          >
                            Book Drop-off
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveModal('complaint')}
                            className="py-2.5 px-4 rounded-full border border-[#F4F1EA]/15 text-[#DCD2C4]/80 text-xs hover:text-[#F4F1EA] transition cursor-pointer"
                          >
                            Complaint
                          </button>
                          <button
                            type="button"
                            onClick={handleLogout}
                            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-full border border-red-500/30 text-red-400 text-xs hover:bg-red-500/10 transition cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Sign Out</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div>
                        <div className="flex gap-2 mb-4 p-1 rounded-full bg-black/60 border border-[#F4F1EA]/10">
                          {[
                            { id: 'customer', label: 'Customer' },
                            { id: 'staff', label: 'Staff Counter' },
                          ].map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setLoginMode(m.id)
                                setLoginError(null)
                              }}
                              className={`flex-1 py-1.5 rounded-full text-xs font-mono transition cursor-pointer ${
                                loginMode === m.id
                                  ? 'bg-[#FF7A1A] text-black font-bold'
                                  : 'text-[#DCD2C4]/70 hover:text-[#F4F1EA]'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>

                        {loginError && (
                          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{loginError}</span>
                          </div>
                        )}

                        <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              {loginMode === 'staff' ? 'Staff Email *' : 'University Email *'}
                            </label>
                            <input
                              type="email"
                              required
                              placeholder={loginMode === 'staff' ? 'Enter staff email' : 'Enter university email'}
                              value={loginForm.email}
                              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Password *
                            </label>
                            <input
                              type="password"
                              required
                              placeholder="Enter your password"
                              value={loginForm.password}
                              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={loginSubmitting}
                            className="w-full py-3 rounded-full bg-[#FF7A1A] hover:bg-[#ff8c38] text-black text-xs font-display font-bold transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            {loginSubmitting ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                <span>Signing in...</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                <span>Sign In</span>
                              </>
                            )}
                          </button>
                        </form>

                        {loginMode === 'customer' && (
                          <div className="mt-4 pt-4 border-t border-[#F4F1EA]/10 text-center">
                            <button
                              type="button"
                              onClick={() => setActiveModal('register')}
                              className="text-xs text-[#DCD2C4]/70 hover:text-[#FF7A1A] underline underline-offset-4 cursor-pointer"
                            >
                              New user? Register with university email
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ── BOOK DROP-OFF MODAL ───────────────────────────────────── */}
                {activeModal === 'book' && (
                  <motion.div
                    key="modal-book"
                    initial={{ opacity: 0, scale: 0.94, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 20 }}
                    transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#09090B] border border-[#F4F1EA]/15 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-6 sm:p-8 my-auto"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="book-modal-title"
                  >
                    <button
                      type="button"
                      onClick={closeModal}
                      className="absolute top-5 right-5 z-30 p-2 rounded-full text-[#DCD2C4]/70 hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 border border-[#F4F1EA]/10 bg-black/60 transition-colors cursor-pointer"
                      aria-label="Close booking popup"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    {bookSuccess ? (
                      <div className="py-4 text-center flex flex-col items-center">
                        <div className="w-12 h-12 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E] mb-3">
                          <CheckCircle2 className="w-7 h-7" />
                        </div>
                        <h3 className="text-2xl font-display font-extrabold text-[#F4F1EA] mb-3">
                          Order #{bookSuccess.orderCode}
                        </h3>

                        <div className="mb-3 w-full max-w-sm">
                          <QrCodeCard
                            payload={bookSuccess.qrPayload}
                            orderCode={bookSuccess.orderCode}
                            bagId={bookSuccess.bagId}
                            compact
                          />
                        </div>

                        <div className="my-2 p-3.5 rounded-2xl bg-black/60 border border-[#FF7A1A]/30 text-left w-full max-w-sm space-y-2 text-xs">
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10">
                            <span className="text-[#DCD2C4]/70">Bag ID</span>
                            <span className="font-mono font-bold text-[#22C55E]">{bookSuccess.bagId}</span>
                          </div>
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10">
                            <span className="text-[#DCD2C4]/70">Service</span>
                            <span className="font-medium text-[#F4F1EA]">{bookSuccess.serviceName}</span>
                          </div>
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10 gap-3">
                            <span className="text-[#DCD2C4]/70">Items</span>
                            <span className="font-mono text-[#F4F1EA] text-right">{bookSuccess.totalCount} ({bookSuccess.itemName})</span>
                          </div>
                          <div className="flex items-center justify-between pt-0.5">
                            <span className="text-[#DCD2C4]/70">Cycle</span>
                            <span className="font-mono font-bold text-[#FF7A1A]">{bookSuccess.paymentLabel}</span>
                          </div>
                        </div>

                        <div className="flex gap-2.5 w-full mt-5">
                          <button
                            type="button"
                            onClick={() => {
                              setTrackOrderCode(bookSuccess.orderCode)
                              setBookSuccess(null)
                              setActiveModal('track')
                            }}
                            className="flex-1 py-3 rounded-full border border-[#FF7A1A]/30 bg-[#FF7A1A]/10 text-[#FF7A1A] text-xs font-semibold hover:bg-[#FF7A1A]/20 transition cursor-pointer"
                          >
                            Track #{bookSuccess.orderCode}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setBookSuccess(null)
                              setBookForm({ ...EMPTY_BOOK_FORM, bagId: profileData?.bag_id || '' })
                            }}
                            className="flex-1 py-3 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-semibold hover:border-[#FF7A1A]/40 transition cursor-pointer"
                          >
                            New Order
                          </button>
                          <button
                            type="button"
                            onClick={closeModal}
                            className="flex-1 py-3 rounded-full bg-[#F4F1EA] text-black text-xs font-display font-bold hover:bg-[#FF7A1A] transition shadow-md cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="mb-5 pr-8">
                          <h2 id="book-modal-title" className="text-2xl font-display font-extrabold text-[#F4F1EA] tracking-tight">
                            Book a Drop-off
                          </h2>
                        </div>

                        {profileData && (
                          <div className="mb-4 px-3.5 py-2 rounded-xl bg-[#F4F1EA]/5 border border-[#F4F1EA]/10 flex items-center justify-between text-xs">
                            <span className="text-[#DCD2C4]">
                              Booking as <strong className="text-[#F4F1EA]">{profileData.name}</strong> ({profileData.bag_id})
                            </span>
                            <button
                              type="button"
                              onClick={handleLogout}
                              className="text-[11px] font-mono text-[#FF7A1A] hover:underline cursor-pointer"
                            >
                              Switch account
                            </button>
                          </div>
                        )}

                        {bookError && (
                          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" />
                            <span>{bookError}</span>
                          </div>
                        )}

                        <form onSubmit={handleBookSubmit} className="space-y-3.5">
                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Registered Bag ID *
                            </label>
                            <input
                              type="text"
                              required
                              readOnly={Boolean(profileData?.bag_id)}
                              placeholder="Enter your registered Bag ID"
                              value={profileData?.bag_id || bookForm.bagId}
                              onChange={(e) => setBookForm({ ...bookForm, bagId: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Care Service *
                            </label>
                            {services && services.length > 0 ? (
                              <div className="grid grid-cols-2 gap-2">
                                {services.map((s) => (
                                  <button
                                    key={s.service_id}
                                    type="button"
                                    onClick={() => setBookForm({ ...bookForm, serviceId: s.service_id })}
                                    className={`p-2.5 rounded-xl border text-xs cursor-pointer transition flex flex-col justify-between text-left ${
                                      Number(bookForm.serviceId) === s.service_id
                                        ? 'border-[#FF7A1A] bg-[#FF7A1A]/10 text-[#F4F1EA]'
                                        : 'border-[#F4F1EA]/10 bg-[#141416] text-[#DCD2C4]/70 hover:border-[#F4F1EA]/30'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between mb-1 w-full">
                                      <span className="font-semibold">{s.service_name}</span>
                                      <span className="font-mono text-[#FF7A1A] font-bold text-[11px]">{s.price}</span>
                                    </div>
                                    <span className="text-[10px] text-[#A89F91] line-clamp-1">{s.description}</span>
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <div className="p-3 rounded-xl bg-[#141416] border border-[#F4F1EA]/10 text-xs font-mono text-[#A89F91]">
                                Connect backend to load care services.
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                            <div className="sm:col-span-6">
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Garment Item *
                              </label>
                              <select
                                required={bookForm.basket.length === 0}
                                value={bookForm.itemId}
                                onChange={(e) => setBookForm({ ...bookForm, itemId: Number(e.target.value) })}
                                className={`w-full px-3 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                  bookForm.itemId ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                                }`}
                              >
                                <option value="" disabled>Select garment item</option>
                                {itemsCatalog.map((it) => (
                                  <option key={it.item_id} value={it.item_id}>
                                    {it.item_name} ({it.category})
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="sm:col-span-3">
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Qty *
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={100}
                                required={bookForm.basket.length === 0}
                                placeholder="Qty"
                                value={bookForm.quantity}
                                onChange={(e) => setBookForm({ ...bookForm, quantity: e.target.value })}
                                className="w-full px-3 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <button
                                type="button"
                                onClick={handleAddToBasket}
                                className="w-full py-2.5 px-3 rounded-xl border border-[#FF7A1A]/40 bg-[#FF7A1A]/10 text-[#FF7A1A] text-xs font-mono font-bold hover:bg-[#FF7A1A] hover:text-black transition flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </button>
                            </div>
                          </div>

                          {bookForm.basket.length > 0 && (
                            <div className="p-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/10 space-y-1.5">
                              <span className="text-[10px] font-mono uppercase text-[#A89F91] block">
                                Laundry Bag Items ({bookForm.basket.reduce((acc, b) => acc + b.quantity, 0)} total pcs)
                              </span>
                              <div className="space-y-1">
                                {bookForm.basket.map((b, idx) => (
                                  <div key={`${b.item_id}-${b.service_id}`} className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#141416]">
                                    <span className="text-[#F4F1EA]">
                                      <strong className="font-mono text-[#FF7A1A]">{b.quantity}×</strong> {b.item_name}{' '}
                                      <span className="text-[#A89F91]">({b.service_name})</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveBasketItem(idx)}
                                      className="text-[#DCD2C4]/60 hover:text-red-400 cursor-pointer"
                                      aria-label={`Remove ${b.item_name}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Delivery *
                              </label>
                              <select
                                required
                                value={bookForm.deliveryType}
                                onChange={(e) => setBookForm({ ...bookForm, deliveryType: e.target.value })}
                                className={`w-full px-3 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                  bookForm.deliveryType ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                                }`}
                              >
                                <option value="" disabled>Select delivery option</option>
                                {DELIVERY_OPTIONS.map((d) => (
                                  <option key={d} value={d}>{d}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Payment Mode *
                              </label>
                              <select
                                required
                                value={bookForm.paymentMode}
                                onChange={(e) => setBookForm({ ...bookForm, paymentMode: e.target.value })}
                                className={`w-full px-3 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                  bookForm.paymentMode ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                                }`}
                              >
                                <option value="" disabled>Select payment mode</option>
                                <option value="subscription">
                                  {homeData?.quota
                                    ? (homeData.quota.cycles_total === null
                                      ? 'Use Subscription (Unlimited)'
                                      : `Use Subscription (${homeData.quota.cycles_left} left)`)
                                    : 'Use Subscription Plan'}
                                </option>
                                <option value="direct">Direct Counter / UPI</option>
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Notes
                            </label>
                            <input
                              type="text"
                              placeholder="Optional garment instructions"
                              value={bookForm.notes}
                              onChange={(e) => setBookForm({ ...bookForm, notes: e.target.value })}
                              className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={bookSubmitting}
                            className="w-full py-3 rounded-full bg-[#FF7A1A] hover:bg-[#ff8c38] text-black text-xs font-display font-bold shadow-[0_4px_20px_rgba(255,122,26,0.3)] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            {bookSubmitting ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                <span>Submitting Order...</span>
                              </>
                            ) : (
                              <>
                                <span>Confirm Drop-off</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </form>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* ── REGISTER MODAL ────────────────────────────────────────── */}
                {activeModal === 'register' && (
                  <motion.div
                    key="modal-register"
                    initial={{ opacity: 0, scale: 0.94, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 20 }}
                    transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                    onClick={(e) => e.stopPropagation()}
                    className="pointer-events-auto relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-[#09090B] border border-[#F4F1EA]/15 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-6 sm:p-8 my-auto"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="register-modal-title"
                  >
                    <button
                      type="button"
                      onClick={closeModal}
                      className="absolute top-5 right-5 z-30 p-2 rounded-full text-[#DCD2C4]/70 hover:text-[#F4F1EA] hover:bg-[#F4F1EA]/10 border border-[#F4F1EA]/10 bg-black/60 transition-colors cursor-pointer"
                      aria-label="Close registration popup"
                    >
                      <X className="w-5 h-5" />
                    </button>

                    {registerSuccess ? (
                      <div className="py-4 text-center flex flex-col items-center">
                        <div className="w-12 h-12 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 flex items-center justify-center text-[#22C55E] mb-3">
                          <CheckCircle2 className="w-7 h-7" />
                        </div>
                        <h3 className="text-2xl font-display font-extrabold text-[#F4F1EA] mb-3">
                          Welcome, {registerSuccess.name}
                        </h3>

                        <div className="my-2 p-3.5 rounded-2xl bg-black/60 border border-[#FF7A1A]/30 text-left w-full max-w-sm space-y-2 text-xs">
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10">
                            <span className="text-[#DCD2C4]/70">Email</span>
                            <span className="font-mono text-[#DCD2C4]">{registerSuccess.email}</span>
                          </div>
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10">
                            <span className="text-[#DCD2C4]/70">Customer ID</span>
                            <span className="font-mono font-bold text-[#FF7A1A]">#{registerSuccess.customerId}</span>
                          </div>
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10">
                            <span className="text-[#DCD2C4]/70">Bag ID</span>
                            <span className="font-mono font-bold text-[#22C55E]">{registerSuccess.bagId}</span>
                          </div>
                          <div className="flex items-center justify-between pb-2 border-b border-[#F4F1EA]/10">
                            <span className="text-[#DCD2C4]/70">Residence</span>
                            <span className="font-medium text-[#F4F1EA]">
                              {registerSuccess.campus} · {registerSuccess.residence}{registerSuccess.roomNumber ? ` (${registerSuccess.roomNumber})` : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between pt-0.5">
                            <span className="text-[#DCD2C4]/70">Subscription Plan</span>
                            <span className="font-medium text-[#FF7A1A]">{registerSuccess.plan}</span>
                          </div>
                        </div>

                        <p className="text-xs text-[#DCD2C4]/70 mt-2 mb-5">
                          Collect bag <span className="font-mono text-[#F4F1EA]">{registerSuccess.bagId}</span> at the hostel counter.
                        </p>
                        <div className="flex gap-2.5 w-full">
                          <button
                            type="button"
                            onClick={() => {
                              setRegisterSuccess(null)
                              setActiveModal('book')
                            }}
                            className="flex-1 py-3 rounded-full bg-[#FF7A1A] text-black text-xs font-display font-bold hover:bg-[#ff8c38] transition shadow-md cursor-pointer"
                          >
                            Book Drop-off →
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRegisterSuccess(null)
                              setRegisterForm(EMPTY_REGISTER_FORM)
                            }}
                            className="flex-1 py-3 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-semibold hover:border-[#FF7A1A]/40 transition cursor-pointer"
                          >
                            Register Another
                          </button>
                          <button
                            type="button"
                            onClick={closeModal}
                            className="px-5 py-3 rounded-full border border-[#F4F1EA]/20 bg-[#F4F1EA]/5 text-[#F4F1EA] text-xs font-semibold hover:border-[#FF7A1A]/40 transition cursor-pointer"
                          >
                            Done
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="mb-5 pr-8">
                          <h2 id="register-modal-title" className="text-2xl font-display font-extrabold text-[#F4F1EA] tracking-tight">
                            Register
                          </h2>
                        </div>

                        {registerError && (
                          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                            <span>{registerError}</span>
                          </div>
                        )}

                        <form onSubmit={handleRegisterSubmit} className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="register-university-email" className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                University Email *
                              </label>
                              <input
                                id="register-university-email"
                                type="email"
                                required
                                placeholder="Official university email"
                                value={registerForm.email}
                                onChange={(e) => {
                                  setRegisterForm({ ...registerForm, email: e.target.value })
                                  if (registerError) setRegisterError(null)
                                }}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                            <div>
                              <label htmlFor="register-password" className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Password *
                              </label>
                              <input
                                id="register-password"
                                type="password"
                                required
                                minLength={8}
                                placeholder="At least 8 characters"
                                value={registerForm.password}
                                onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Full Name *
                              </label>
                              <input
                                type="text"
                                required
                                placeholder="Enter full name"
                                value={registerForm.name}
                                onChange={(e) => setRegisterForm({ ...registerForm, name: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Roll Number
                              </label>
                              <input
                                type="text"
                                placeholder="Optional"
                                value={registerForm.rollNumber}
                                onChange={(e) => setRegisterForm({ ...registerForm, rollNumber: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Phone *
                              </label>
                              <input
                                type="tel"
                                required
                                placeholder="Phone number"
                                value={registerForm.phone}
                                onChange={(e) => setRegisterForm({ ...registerForm, phone: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Campus *
                              </label>
                              <select
                                required
                                value={registerForm.campusName}
                                onChange={(e) => setRegisterForm({ ...registerForm, campusName: e.target.value })}
                                className={`w-full px-3.5 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                  registerForm.campusName ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                                }`}
                              >
                                <option value="" disabled>Select campus</option>
                                {CAMPUS_OPTIONS.map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Residence *
                              </label>
                              <select
                                required
                                value={registerForm.residenceName}
                                onChange={(e) => setRegisterForm({ ...registerForm, residenceName: e.target.value })}
                                className={`w-full px-3.5 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                  registerForm.residenceName ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                                }`}
                              >
                                <option value="" disabled>Select residence</option>
                                {RESIDENCE_OPTIONS.map((r) => (
                                  <option key={r} value={r}>{r}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                                Room No.
                              </label>
                              <input
                                type="text"
                                placeholder="Enter room no. (optional)"
                                value={registerForm.roomNumber}
                                onChange={(e) => setRegisterForm({ ...registerForm, roomNumber: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-[#F4F1EA]/15 text-[#F4F1EA] text-xs placeholder-[#DCD2C4]/40 focus:outline-none focus:border-[#FF7A1A] transition font-mono"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#DCD2C4]/70 mb-1.5">
                              Subscription Plan *
                            </label>
                            <select
                              required
                              value={registerForm.planId}
                              onChange={(e) => setRegisterForm({ ...registerForm, planId: e.target.value })}
                              className={`w-full px-3.5 py-2.5 rounded-xl bg-[#141416] border border-[#F4F1EA]/15 text-xs focus:outline-none focus:border-[#FF7A1A] transition cursor-pointer ${
                                registerForm.planId ? 'text-[#F4F1EA]' : 'text-[#DCD2C4]/50'
                              }`}
                            >
                              <option value="" disabled>Select subscription plan</option>
                              {plansCatalog.map((pl) => (
                                <option key={pl.plan_name} value={pl.plan_name}>{pl.plan_name}</option>
                              ))}
                            </select>
                          </div>

                          <button
                            type="submit"
                            disabled={registerSubmitting}
                            className="w-full py-3 rounded-full bg-[#FF7A1A] hover:bg-[#ff8c38] text-black text-xs font-display font-bold shadow-[0_4px_20px_rgba(255,122,26,0.3)] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
                          >
                            {registerSubmitting ? (
                              <>
                                <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                <span>Registering...</span>
                              </>
                            ) : (
                              <>
                                <span>Register</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>

                          <div className="pt-2 text-center">
                            <button
                              type="button"
                              onClick={() => setActiveModal('profile')}
                              className="text-xs text-[#DCD2C4]/60 hover:text-[#FF7A1A] underline underline-offset-4 cursor-pointer"
                            >
                              Already registered? Sign in
                            </button>
                          </div>
                        </form>
                      </div>
                    )}
                  </motion.div>
                )}
              </div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}
