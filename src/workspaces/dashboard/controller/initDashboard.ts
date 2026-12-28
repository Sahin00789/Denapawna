import toast from 'react-hot-toast';
import { useKhataStore } from '../../../store/useKhataStore';
import { isSupabaseConfigured, isCloudTableMissing, isProfilesTableMissing, saveKhataStateToCloud, fetchKhataStateFromCloud, subscribeKhataStateRealtime, syncStoreListingsToCloud, syncPublicBillsToCloud, syncObserversToCloud, fetchSharedKhatasFromCloud, resetSupabaseSyncCaches, fetchRegisteredUsers, findRegisteredUserByEmail, fetchApprovalsFromCloud, subscribeApprovalsRealtime, supabase } from '../../../lib/supabase';
import { queryClient } from '../../../lib/queryClient';
import { queryKeys } from '../../../lib/queryKeys';
import { createMultiBillRecord, dateTimeKey, ensureBillRecord, escapeHtml, formatINR, formatBillDate, formatBillDateRange, formatBillDateTime, getBillId, getBillUrl, getInvoiceNumber, nowTimeHHMM, verifyBillSnapshot, type BillSnapshot } from '../../../lib/bills';
import { getBillTotals, renderBillSheetHtml } from '../../../lib/billHtml';
import { mountBillQr } from '../../../lib/billQr';
import { getUserQrUrl, mountUserQr, parseUserQrValue, USER_QR_OPEN_EVENT, USER_QR_SCANNED_EVENT } from '../../../lib/userQr';
import { createUserStickerJpgBlob, downloadUserStickerPng, getUserStickerFilename } from '../../../lib/userSticker';
import { BARCODE_OPEN_EVENT, BARCODE_SCANNED_EVENT } from '../modals/barcode-scanner.modal';
import {
  addProductBatch,
  applyBatchSale,
  findMatchingProduct,
  formatPackSummary,
  generateBatchCode,
  getAvailableManufacturers,
  normalizeProduct,
  recomputeProductAggregates,
  type PackagingType,
  type ProductIngredient,
  type ProductRecord,
  type SourceType,
} from '../../../lib/products';
import {
  fetchProductImages,
  isUnsplashConfigured,
  sanitizeImageUrl,
  type UnsplashProductImage,
} from '../../../lib/unsplash';

export function initDashboard(): { getState: () => any; cleanup: () => void } | undefined {
  if ((window as any).__denapawnaInitialized) return;
  (window as any).__denapawnaInitialized = true;

  const STORAGE_KEY = 'denapawna_state_v2';
  let state = null;
  let cloudLoaded = false;
  let currentView = 'ledger';
  let ledgerTab = 'all';
  let selectedLedgerMonth = '';
  let selectedLedgerDate = '';
  let activeMonitoredKhataId: string | null = null;
  let monitoredTab: 'all' | 'in' | 'out' = 'all';
  let activePartyKey: Record<'customers' | 'suppliers', string | null> = { customers: null, suppliers: null };
  let customerDueFilter: 'all' | 'highest' | 'oldest' = 'all';
  let activeStockCategory = 'All';
  let itemPickerCategory = 'All';
  let currentDetailTxId = null;
  let currentRateProdId = null;
  let currentLedgerProdId = null;
  let currentAdjustProdId = null;
  let txItems: Array<{
    itemId: string;
    itemName: string;
    unit: string;
    price: number;
    qty: number;
    isNew?: boolean;
    category?: string;
    sourceType?: SourceType;
    manufacturer?: string;
    packagingType?: PackagingType;
    baseUnit?: string;
    packSize?: number;
    packUnit?: string | null;
    purchaseRate?: number;
    sellingRate?: number;
    mrp?: number;
    expiryDate?: string;
    barcode?: string;
    sku?: string;
    hsnCode?: string;
    taxRate?: number;
    deductIngredients?: boolean;
  }> = [];
  const PAYMENT_MODE_OPTIONS = ['Cash', 'UPI', 'Bank', 'Card', 'Cheque'];
  const DUE_PAYMENT_MODE_OPTIONS = ['Cash', 'UPI', 'Bank', 'Card', 'Cheque'];
  let txModes: string[] = ['Cash'];
  let txModeAmounts: Record<string, number> = {};
  let txStep = 1;
  let resolvedTxParty: { name: string; email: string; isRegistered: boolean } | null = null;
  let txDatedPayments: Array<{ date: string; time: string; mode: string; amount: number }> = [];
  let dueMode = 'Cash';
  let duePaymentRows: Array<{ date: string; time: string; mode: string; amount: number }> = [];
  let registeredProfiles: Array<{ name: string; email: string; id?: string }> = [];
  let cloudSaveTimer: number | null = null;
  let localDirty = false;
  let authStateSub: { unsubscribe?: () => void } | null = null;
  let storeListingsTimer: number | null = null;
  let sharedKhatas: Array<{ id: string; name: string; ownerName: string; contact: string; role: string; transactions: any[]; fromObserver: boolean }> = [];
  let lastSyncError = '';
  let billQrCleanup: (() => void) | undefined;
  let currentActiveBill: { bill: BillSnapshot; billSig: string } | null = null;
  let multiBillPartyKey = '';
  let multiBillPartyName = '';
  let multiBillPartyEmail = '';
  let multiBillSelectedIds = new Set<string>();
  let userQrCleanup: (() => void) | undefined;
  let scannedUserResult: { name: string; email: string; isRegistered: boolean } | null = null;
  let userQrScanTarget: 'profile' | 'tx' | 'observer' = 'profile';

  const uid = () => 'id_' + Math.random().toString(36).slice(2, 9);
  const nameFromEmail = (email) => {
    const local = String(email || '').split('@')[0].split(/[._\-\d+]/)[0] || 'User';
    return local.charAt(0).toUpperCase() + local.slice(1);
  };
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const cleanTime = (val?: unknown): string => (/^\d{1,2}:\d{2}$/.test(String(val || '').trim()) ? String(val).trim().padStart(5, '0') : '');
  const getTxTime = (tx: any): string => cleanTime(tx?.time);
  const formatEntryDateTime = (date?: string, time?: string) => `${String(date || '—')}${cleanTime(time) ? ` ${cleanTime(time)}` : ''}`;
  const isLowStockProduct = (p: any) => Number(p?.qty || 0) <= Number(p?.reorderLevel ?? 5);

  function emptyState() {
    return {
      theme: 'light',
      loggedIn: false,
      hasBusiness: false,
      tax: { enabled: false, label: 'GST', rate: 18, mode: 'exclusive', number: '' },
      user: { name: '', email: '', phone: '' },
      business: { name: '', phone: '', address: '', city: '', pincode: '', mapUrl: '', publicListed: true, inviteCode: '' },
      categories: [],
      contacts: [],
      parties: [],
      observers: [],
      monitoredKhatas: [],
      activeDevices: [],
      products: [],
      transactions: [],
      bills: []
    };
  }

  function normalizeState(raw: any) {
    const base = emptyState();
    const s = raw && typeof raw === 'object' ? { ...base, ...raw } : base;
    s.user = { ...base.user, ...(s.user || {}) };
    s.business = { ...base.business, ...(s.business || {}) };
    s.tax = { ...base.tax, ...(s.tax || {}) };
    if (!Array.isArray(s.categories)) s.categories = [];
    if (!Array.isArray(s.contacts)) s.contacts = [];
    if (!Array.isArray(s.parties)) s.parties = [];
    if (!Array.isArray(s.observers)) s.observers = [];
    if (!Array.isArray(s.monitoredKhatas)) s.monitoredKhatas = [];
    if (!Array.isArray(s.activeDevices)) s.activeDevices = [];
    if (!Array.isArray(s.products)) s.products = [];
    const normalizedProducts: ProductRecord[] = [];
    s.products.forEach((p: any) => {
      normalizedProducts.push(normalizeProduct(p, normalizedProducts));
    });
    s.products = normalizedProducts;
    if (!Array.isArray(s.transactions)) s.transactions = [];
    if (!Array.isArray(s.bills)) s.bills = [];
    recalculateSettlements(s);
    if (s.user.email && !s.user.name) s.user.name = nameFromEmail(s.user.email);
    return s;
  }

  function recalculateSettlements(targetState: any = state) {
    const txs = Array.isArray(targetState?.transactions) ? targetState.transactions : [];
    txs.forEach((t: any) => { t.settledAmount = 0; });
    txs.forEach((t: any) => {
      if (!Array.isArray(t?.allocations)) return;
      t.allocations.forEach((a: any) => {
        const hit = txs.find((x: any) => x.id === a?.txId);
        if (hit) hit.settledAmount = Number(hit.settledAmount || 0) + Math.max(0, Number(a.amount) || 0);
      });
    });
  }

  function loadState() {
    // Clear legacy seeded dummy cache so app starts strictly from DB data.
    try { localStorage.removeItem('denapawna_state_v1'); } catch {}
    if (isSupabaseConfigured()) {
      state = emptyState();
    } else {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        state = raw ? normalizeState(JSON.parse(raw)) : emptyState();
      } catch {
        state = emptyState();
      }
    }
    useKhataStore.getState().setKhataState({ ...state });
  }

  function scheduleCloudSave() {
    if (!isSupabaseConfigured() || isCloudTableMissing() || !cloudLoaded) return;
    localDirty = true;
    if (cloudSaveTimer !== null) clearTimeout(cloudSaveTimer);
    cloudSaveTimer = window.setTimeout(async () => {
      cloudSaveTimer = null;
      try {
        useKhataStore.getState().setSyncStatus('syncing');
        const saved = await saveKhataStateToCloud(state);
        if (saved && (saved as any).updated_at) {
          state.updatedAt = (saved as any).updated_at;
        }
        if (isCloudTableMissing()) {
          localDirty = false;
          useKhataStore.getState().setSyncStatus('idle');
          updateSyncStatusUI('idle');
          return;
        }
        localDirty = false;
        useKhataStore.getState().markSynced();
        void queryClient.invalidateQueries({ queryKey: queryKeys.khataState });
        lastSyncError = '';
      }
      catch (err) {
        const msg = String(err?.message || err || 'Unknown error');
        useKhataStore.getState().setSyncStatus('error');
        updateSyncStatusUI('error');
        if (msg !== lastSyncError) { lastSyncError = msg; console.warn('Supabase sync failed:', msg); showToast(`Sync error: ${msg}`, 'error'); }
      }
    }, 1200);
  }

  function scheduleStoreListingsSync() {
    if (!isSupabaseConfigured() || !cloudLoaded) return;
    if (storeListingsTimer !== null) clearTimeout(storeListingsTimer);
    storeListingsTimer = window.setTimeout(() => {
      storeListingsTimer = null;
      void syncStoreListingsToCloud(state).then((changed) => {
        if (changed) void queryClient.invalidateQueries({ queryKey: queryKeys.publicListings });
      });
      void syncPublicBillsToCloud(state);
      void syncObserversToCloud(state.observers);
    }, 2000);
  }

  async function refreshSharedKhatas() {
    if (!isSupabaseConfigured()) return;
    try {
      sharedKhatas = await fetchSharedKhatasFromCloud();
      renderMonitoredKhatas();
    } catch {
      // ignore transient observer fetch failures
    }
  }

  async function tryCloudLoad(showMsg = false) {
    if (!isSupabaseConfigured() || isCloudTableMissing()) { cloudLoaded = true; updateSyncStatusUI('idle'); return; }
    try {
      useKhataStore.getState().setSyncStatus('syncing');
      updateSyncStatusUI('syncing');
      const cloud = await fetchKhataStateFromCloud();
      if (isCloudTableMissing()) {
        cloudLoaded = true;
        useKhataStore.getState().setSyncStatus('idle');
        updateSyncStatusUI('idle');
        if (showMsg) showToast('Cloud table not set up yet (run supabase/schema.sql)', 'error');
        return;
      }
      if (cloud && typeof cloud === 'object') {
        const prevUser = state.user;
        const prevLoggedIn = state.loggedIn;
        state = normalizeState(cloud);
        if (prevLoggedIn && prevUser?.email) {
          state.loggedIn = true;
          state.user = { ...state.user, email: prevUser.email, name: prevUser.name || state.user.name };
        }
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
        useKhataStore.getState().setKhataState({ ...state });
        queryClient.setQueryData(queryKeys.khataState, state);
        applyTheme(); renderAll(); if (state.loggedIn) enterApp(false);
        if (showMsg) showToast('Synced from Supabase');
      } else if (showMsg) {
        showToast('No cloud data found yet');
      }
      cloudLoaded = true;
      localDirty = false;
      scheduleStoreListingsSync();
      useKhataStore.getState().markSynced();
      lastSyncError = '';
      updateSyncStatusUI('synced');
    } catch (err) {
      // Keep cloudLoaded = false on transient/network failure so offline edits never overwrite cloud data.
      const msg = String(err?.message || err || 'Unknown error');
      useKhataStore.getState().setSyncStatus('error'); updateSyncStatusUI('error');
      lastSyncError = msg;
      console.warn('Supabase load failed:', msg);
      if (showMsg) showToast(`Sync error: ${msg}`, 'error');
    }
  }

  async function syncNowFromCloud() { await tryCloudLoad(true); }

  function startRealtimeSync() {
    if (!isSupabaseConfigured()) return null;
    const handle = { current: null as ReturnType<typeof subscribeKhataStateRealtime> };
    void (async () => {
      let ownerId: string | undefined;
      try {
        const { data } = await supabase!.auth.getSession();
        ownerId = data?.session?.user?.id || undefined;
      } catch {}
      handle.current = subscribeKhataStateRealtime((cloud) => {
        if (!cloud || typeof cloud !== 'object') return;
        if (localDirty || cloudSaveTimer !== null) return;
        const incomingUpdated = cloud.updatedAt || cloud.updated_at;
        const localUpdated = state?.updatedAt;
        if (incomingUpdated && localUpdated && incomingUpdated === localUpdated) return;
        const prevUser = state.user;
        const prevLoggedIn = state.loggedIn;
        state = normalizeState(cloud);
        if (prevLoggedIn && prevUser?.email) {
          state.loggedIn = true;
          state.user = { ...state.user, email: prevUser.email, name: prevUser.name || state.user.name };
        }
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
        useKhataStore.getState().setKhataState({ ...state });
        queryClient.setQueryData(queryKeys.khataState, state);
        applyTheme(); renderAll(); if (state.loggedIn) enterApp(false);
      }, ownerId);
    })();
    return { unsubscribe: () => handle.current?.unsubscribe?.() };
  }

  function updateSyncStatusUI(status) {
    const dot = document.getElementById('sync-status-dot');
    const text = document.getElementById('sync-status-text');
    if (!dot || !text) return;
    const map = {
      idle: ['bg-slate-400', isSupabaseConfigured() && !isCloudTableMissing() ? 'Cloud ready' : 'Local'],
      syncing: ['bg-amber-400', 'Syncing...'],
      synced: ['bg-emerald-500', 'Synced'],
      error: ['bg-rose-500', 'Sync error'],
    };
    const [cls, label] = map[status] || map.idle;
    dot.className = `w-1.5 h-1.5 rounded-full ${cls}`;
    text.textContent = label;
  }

  function saveState() {
    const dev = getCurrentDeviceInfo();
    if (!Array.isArray(state.activeDevices)) state.activeDevices = [];
    const devIdx = state.activeDevices.findIndex((d) => d && d.id === dev.id);
    if (devIdx >= 0) state.activeDevices[devIdx] = dev;
    else state.activeDevices.unshift(dev);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    useKhataStore.getState().setKhataState({ ...state });
    scheduleCloudSave();
    scheduleStoreListingsSync();
    updateSyncStatusUI(isSupabaseConfigured() && !isCloudTableMissing() ? 'syncing' : 'idle');
  }

  function showToast(msg, type = 'success') {
    try { if (type === 'error') toast.error(msg); else toast(msg, { icon: type === 'success' ? '✅' : 'ℹ️' }); }
    catch { const el = document.getElementById('toast') as (HTMLElement & { _t?: number }) | null; if (!el) return; el.textContent = msg; el.classList.remove('hidden'); if (el._t) clearTimeout(el._t); el._t = window.setTimeout(() => el.classList.add('hidden'), 2600); }
  }

  const modalCloseTimers = new Map<string, number>();
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = modalCloseTimers.get(id);
    if (prev) { clearTimeout(prev); modalCloseTimers.delete(id); }
    el.classList.remove('hidden', 'is-closing');
    el.classList.add('flex');
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el || el.classList.contains('hidden')) return;
    el.classList.add('is-closing');
    const prev = modalCloseTimers.get(id);
    if (prev) clearTimeout(prev);
    const timer = window.setTimeout(() => {
      el.classList.add('hidden');
      el.classList.remove('flex', 'is-closing');
      modalCloseTimers.delete(id);
    }, 160);
    modalCloseTimers.set(id, timer);
  }
  let drawerCloseTimer: number | null = null;
  function openDrawer() {
    const drawer = document.getElementById('nav-drawer');
    if (!drawer) return;
    if (drawerCloseTimer) { clearTimeout(drawerCloseTimer); drawerCloseTimer = null; }
    drawer.classList.remove('hidden', 'is-closing');
  }
  function closeDrawer() {
    const drawer = document.getElementById('nav-drawer');
    if (!drawer || drawer.classList.contains('hidden')) return;
    drawer.classList.add('is-closing');
    if (drawerCloseTimer) clearTimeout(drawerCloseTimer);
    drawerCloseTimer = window.setTimeout(() => {
      drawer.classList.add('hidden');
      drawer.classList.remove('is-closing');
      drawerCloseTimer = null;
    }, 180);
  }
  function applyTheme() { state.theme = 'light'; document.documentElement.classList.remove('dark'); }
  function toggleTheme() { applyTheme(); saveState(); }

  // AUTH
  async function signInWithGoogle() {
    if (isSupabaseConfigured() && supabase) {
      try {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: `${window.location.origin}/dashboard`,
            queryParams: { access_type: 'offline', prompt: 'consent' },
          }
        });
        if (error) throw error;
        return; // browser redirects to Google/Supabase
      } catch (err) {
        console.warn('Supabase Google auth failed:', err?.message || err);
        showToast('Google sign-in failed. Check OAuth configuration.', 'error');
      }
    }
    showToast('Google sign-in unavailable. Check Supabase configuration.', 'error');
  }

  async function syncSupabaseSession() {
    if (!isSupabaseConfigured() || !supabase) return;
    try {
      const { data } = await supabase.auth.getSession();
      const session = data?.session;
      if (session?.user) {
        state.loggedIn = true;
        state.user.email = session.user.email || state.user.email;
        state.user.name = session.user.user_metadata?.full_name || session.user.user_metadata?.name || state.user.name || nameFromEmail(state.user.email);
        useKhataStore.getState().setKhataState({ ...state });
        renderAll();
      }
      const { data: authListener } = supabase.auth.onAuthStateChange((_event, newSession) => {
        if (newSession?.user) {
          state.loggedIn = true;
          state.user.email = newSession.user.email || state.user.email;
          state.user.name = newSession.user.user_metadata?.full_name || newSession.user.user_metadata?.name || state.user.name || nameFromEmail(state.user.email);
          useKhataStore.getState().setKhataState({ ...state });
          renderAll();
        }
      });
      authStateSub = authListener?.subscription || null;
    } catch (err) {
      console.warn('Supabase session check failed:', err?.message || err);
    }
  }
  async function logoutUser() {
    closeDrawer();
    if (isSupabaseConfigured() && supabase) {
      try { await supabase.auth.signOut(); } catch (e) { console.warn('Supabase signOut failed:', e); }
    }
    resetSupabaseSyncCaches();
    state = emptyState();
    useKhataStore.getState().setKhataState({ ...state });
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    showToast('Logged out');
    window.history.replaceState({}, document.title, '/auth');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  function enterApp(showMsg = false) {
    document.getElementById('auth-screen')?.classList.add('hidden');
    const shell = document.getElementById('app-shell');
    if (shell) { shell.classList.remove('hidden'); shell.classList.add('flex'); }
    renderAll();
    if (showMsg) showToast('Welcome back');
  }

  // NAV
  const SECONDARY_VIEWS = new Set(['observers', 'business', 'stock', 'services', 'analytics', 'monitored', 'profile', 'customers', 'suppliers']);
  function bizOffersProducts(): boolean {
    return !state.hasBusiness || state.business?.offersProducts !== false;
  }
  function bizOffersServices(): boolean {
    return !state.hasBusiness || state.business?.offersServices !== false;
  }
  function userDirectTxEnabled(): boolean {
    return state.user?.enableDirectTx !== false;
  }
  function setUserDirectTxEnabled(enabled: boolean) {
    if (!state.user) state.user = {};
    state.user.enableDirectTx = Boolean(enabled);
    if (!enabled && ledgerKindFilter === 'cash') ledgerKindFilter = 'all';
    saveState();
    renderAll();
    showToast(`Personal Udhaar entries ${enabled ? 'enabled' : 'hidden'}`);
  }
  function openPersonalUdhaarModal() {
    const toggle = document.getElementById('pu-enable') as HTMLInputElement | null;
    if (toggle) toggle.checked = userDirectTxEnabled();
    openModal('personal-udhaar-modal');
  }
  function openUserProfileEditModal() {
    const u = state.user || {};
    const setVal = (id: string, v: string) => { const el = document.getElementById(id) as HTMLInputElement | null; if (el) el.value = v; };
    setVal('up-edit-name', String(u.name || ''));
    setVal('up-edit-phone', String(u.phone || ''));
    setVal('up-edit-whatsapp', String(u.whatsapp || ''));
    openModal('edit-profile-modal');
    setTimeout(() => (document.getElementById('up-edit-name') as HTMLInputElement | null)?.focus(), 50);
  }
  function copyMobileToWhatsapp() {
    const phone = String((document.getElementById('up-edit-phone') as HTMLInputElement | null)?.value || '').trim();
    const waEl = document.getElementById('up-edit-whatsapp') as HTMLInputElement | null;
    if (waEl) waEl.value = phone;
  }
  function submitUserProfileEdit(e: Event) {
    e.preventDefault();
    const name = String((document.getElementById('up-edit-name') as HTMLInputElement | null)?.value || '').trim();
    const phone = String((document.getElementById('up-edit-phone') as HTMLInputElement | null)?.value || '').trim();
    const whatsapp = String((document.getElementById('up-edit-whatsapp') as HTMLInputElement | null)?.value || '').trim();
    if (!name) { showToast('Enter your name', 'error'); return; }
    if (!state.user) state.user = {};
    state.user.name = name;
    state.user.phone = phone;
    state.user.whatsapp = whatsapp;
    saveState();
    closeModal('edit-profile-modal');
    renderAll();
    showToast('Profile updated');
  }
  function setBusinessOffering(kind: 'products' | 'services', checked: boolean) {
    if (!state.business) state.business = {};
    const curP = state.business.offersProducts !== false;
    const curS = state.business.offersServices !== false;
    const nextP = kind === 'products' ? Boolean(checked) : curP;
    const nextS = kind === 'services' ? Boolean(checked) : curS;
    if (!nextP && !nextS) {
      showToast('Keep at least Products or Services enabled', 'error');
      renderBusinessProfile();
      return;
    }
    state.business.offersProducts = nextP;
    state.business.offersServices = nextS;
    if (!nextP && ledgerKindFilter === 'product') ledgerKindFilter = 'all';
    if (!nextS && ledgerKindFilter === 'service') ledgerKindFilter = 'all';
    if (!nextP && currentView === 'stock') currentView = 'ledger';
    if (!nextS && currentView === 'services') currentView = 'ledger';
    saveState();
    renderAll();
    showToast(`Updated: ${nextP && nextS ? 'Products & Services' : nextP ? 'Products only' : 'Services only'}`);
  }
  function switchView(view) {
    if (!state.hasBusiness && (view === 'stock' || view === 'analytics' || view === 'customers')) {
      const label = view === 'stock' ? 'Stock & Inventory' : view === 'analytics' ? 'Analytics & Reports' : 'Customers';
      showToast(`Set up a business to unlock ${label}`);
      openBusinessWizard();
      return;
    }
    if (view === 'stock' && !bizOffersProducts()) {
      showToast('Enable Products in Business Profile to use Stock & Inventory');
      return;
    }
    if (view === 'services' && !bizOffersServices()) {
      showToast('Enable Services in Business Profile to use Services');
      return;
    }
    if (view === 'customers' || view === 'suppliers') activePartyKey[view] = null;
    currentView = view;
    document.querySelectorAll('.view-section').forEach(s => s.classList.add('hidden'));
    const target = document.getElementById('view-' + view);
    if (target) target.classList.remove('hidden');
    const mainHeader = document.getElementById('main-header');
    if (mainHeader) {
      const isSecondary = SECONDARY_VIEWS.has(view);
      mainHeader.classList.toggle('hidden', isSecondary);
      mainHeader.classList.toggle('flex', !isSecondary);
    }
    document.getElementById('fab-add')?.classList.toggle('hidden', view !== 'ledger' || ledgerTab === 'all');
    renderAll();
  }
  function openStockViewFromDrawer() {
    if (!state.hasBusiness) {
      showToast('Set up a business to unlock Stock & Inventory');
      openBusinessWizard();
      return;
    }
    closeDrawer();
    switchView('stock');
  }
  function setLedgerTab(tab) {
    if (!state.hasBusiness && tab !== 'in') {
      if (tab === 'out') {
        showToast('Set up a business to unlock Output entries');
        openBusinessWizard();
      }
      ledgerTab = 'in';
      renderAll();
      return;
    }
    ledgerTab = tab;
    renderAll();
  }

  // BUSINESS & TAX
  function openBusinessWizard(step = 1) {
    closeDrawer();
    showBusinessWizardStep(step === 2 ? 2 : 1);
    (document.getElementById('bw-name') as HTMLInputElement).value = state.business.name || '';
    (document.getElementById('bw-phone') as HTMLInputElement).value = state.business.phone || '';
    (document.getElementById('bw-address') as HTMLInputElement).value = state.business.address || '';
    const cityEl = document.getElementById('bw-city') as HTMLInputElement | null;
    if (cityEl) cityEl.value = state.business.city || '';
    const pinEl = document.getElementById('bw-pincode') as HTMLInputElement | null;
    if (pinEl) pinEl.value = state.business.pincode || '';
    const mapEl = document.getElementById('bw-map-url') as HTMLInputElement | null;
    if (mapEl) mapEl.value = state.business.mapUrl || '';
    const pubEl = document.getElementById('bw-public-listed') as HTMLInputElement | null;
    if (pubEl) pubEl.checked = state.business.publicListed !== false;
    const bwProdEl = document.getElementById('bw-offers-products') as HTMLInputElement | null;
    const bwSvcEl = document.getElementById('bw-offers-services') as HTMLInputElement | null;
    if (bwProdEl) bwProdEl.checked = state.business.offersProducts !== false;
    if (bwSvcEl) bwSvcEl.checked = state.business.offersServices !== false;
    const bwTitle = document.getElementById('bw-modal-title');
    const bwSub = document.getElementById('bw-modal-subtitle');
    const bwBack = document.getElementById('bw-back-btn');
    const bwSubmit = document.getElementById('bw-submit-btn');
    const isEditExisting = Boolean(state.hasBusiness && step === 2);
    if (bwTitle) bwTitle.textContent = isEditExisting ? 'Edit Business' : 'Business Setup Wizard';
    if (bwSub) bwSub.textContent = isEditExisting ? 'Update business details & offerings' : 'Do you have a business?';
    if (bwBack) {
      bwBack.textContent = isEditExisting ? 'Cancel' : 'Back';
      bwBack.setAttribute('data-onclick', isEditExisting ? "closeModal('business-wizard-modal')" : 'showBusinessWizardStep(1)');
    }
    if (bwSubmit) bwSubmit.textContent = isEditExisting ? 'Save Changes' : 'Enable';
    openModal('business-wizard-modal');
  }
  function showBusinessWizardStep(step) { document.getElementById('bw-step-1').classList.toggle('hidden', step !== 1); document.getElementById('bw-step-2').classList.toggle('hidden', step !== 2); }
  function setNoBusinessMode() { state.hasBusiness = false; if (ledgerTab === 'out') ledgerTab = 'in'; saveState(); closeModal('business-wizard-modal'); if (currentView === 'stock' || currentView === 'analytics' || currentView === 'customers') switchView('ledger'); else renderAll(); showToast('Personal mode active. Sell, Stock, Analytics & Customers locked.'); }
  function completeBusinessWizard(e) {
    e.preventDefault();
    state.business.name = (document.getElementById('bw-name') as HTMLInputElement).value.trim();
    state.business.phone = (document.getElementById('bw-phone') as HTMLInputElement).value.trim();
    state.business.address = (document.getElementById('bw-address') as HTMLInputElement).value.trim();
    const cityEl = document.getElementById('bw-city') as HTMLInputElement | null;
    if (cityEl) state.business.city = cityEl.value.trim();
    const pinEl = document.getElementById('bw-pincode') as HTMLInputElement | null;
    if (pinEl) state.business.pincode = pinEl.value.replace(/\D/g, '').slice(0, 6);
    const mapEl = document.getElementById('bw-map-url') as HTMLInputElement | null;
    if (mapEl) {
      const rawUrl = mapEl.value.trim();
      state.business.mapUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    }
    const pubEl = document.getElementById('bw-public-listed') as HTMLInputElement | null;
    if (pubEl) state.business.publicListed = pubEl.checked;
    const bwProdEl = document.getElementById('bw-offers-products') as HTMLInputElement | null;
    const bwSvcEl = document.getElementById('bw-offers-services') as HTMLInputElement | null;
    const offersP = bwProdEl ? bwProdEl.checked : true;
    const offersS = bwSvcEl ? bwSvcEl.checked : true;
    if (!offersP && !offersS) {
      showToast('Select at least Products or Services', 'error');
      return;
    }
    state.business.offersProducts = offersP;
    state.business.offersServices = offersS;
    if (!state.business.inviteCode) state.business.inviteCode = 'DP-' + Math.floor(1000 + Math.random() * 9000);
    state.hasBusiness = true;
    saveState();
    closeModal('business-wizard-modal');
    renderAll();
    showToast('Business saved! Workspace updated.');
  }
  function syncTaxSplitControls(supplyType: 'intra' | 'inter', totalFallback: number) {
    const cgstEl = document.getElementById('tax-cgst-rate') as HTMLInputElement | null;
    const sgstEl = document.getElementById('tax-sgst-rate') as HTMLInputElement | null;
    const igstEl = document.getElementById('tax-igst-rate') as HTMLInputElement | null;
    const rateEl = document.getElementById('tax-rate') as HTMLInputElement | null;
    const badgeEl = document.getElementById('tax-total-rate-badge');
    const isInter = supplyType === 'inter';
    if (cgstEl) cgstEl.disabled = isInter;
    if (sgstEl) sgstEl.disabled = isInter;
    if (igstEl) igstEl.disabled = !isInter;
    const clampRate = (v: unknown) => {
      const n = parseFloat(String(v ?? ''));
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n * 100) / 100)) : 0;
    };
    const total = isInter
      ? clampRate(igstEl?.value ?? totalFallback)
      : Math.min(100, Math.round((clampRate(cgstEl?.value) + clampRate(sgstEl?.value)) * 100) / 100);
    if (rateEl) rateEl.value = String(total);
    if (badgeEl) badgeEl.textContent = `Total: ${total}%`;
  }
  function onTaxSupplyTypeChange() {
    const supplyType = (document.getElementById('tax-supply-type') as HTMLSelectElement | null)?.value === 'inter' ? 'inter' : 'intra';
    const cgstEl = document.getElementById('tax-cgst-rate') as HTMLInputElement | null;
    const sgstEl = document.getElementById('tax-sgst-rate') as HTMLInputElement | null;
    const igstEl = document.getElementById('tax-igst-rate') as HTMLInputElement | null;
    const currentTotal = Math.max(0, parseFloat((document.getElementById('tax-rate') as HTMLInputElement | null)?.value || '18') || 0);
    if (supplyType === 'inter') {
      if (igstEl && (!igstEl.value || parseFloat(igstEl.value) === 0) && currentTotal > 0) igstEl.value = String(currentTotal);
      if (cgstEl) cgstEl.value = '0';
      if (sgstEl) sgstEl.value = '0';
    } else {
      const half = Math.round((currentTotal / 2) * 100) / 100;
      if (cgstEl && (!cgstEl.value || parseFloat(cgstEl.value) === 0) && half > 0) cgstEl.value = String(half);
      if (sgstEl && (!sgstEl.value || parseFloat(sgstEl.value) === 0) && half > 0) sgstEl.value = String(half);
      if (igstEl) igstEl.value = '0';
    }
    syncTaxSplitControls(supplyType, currentTotal);
  }
  function onTaxSplitRateInput() {
    const supplyType = (document.getElementById('tax-supply-type') as HTMLSelectElement | null)?.value === 'inter' ? 'inter' : 'intra';
    syncTaxSplitControls(supplyType, 0);
  }
  function openTaxSetupModal() {
    if (!state.hasBusiness) {
      showToast('Set up a business to configure Tax & GST');
      openBusinessWizard();
      return;
    }
    closeDrawer();
    const t = state.tax || {};
    const supplyType: 'intra' | 'inter' = t.supplyType === 'inter' ? 'inter' : 'intra';
    const rate = Number(t.rate ?? 18);
    const half = Math.round((rate / 2) * 100) / 100;
    const cgstRate = supplyType === 'inter' ? 0 : (t.cgstRate !== undefined ? Number(t.cgstRate) : half);
    const sgstRate = supplyType === 'inter' ? 0 : (t.sgstRate !== undefined ? Number(t.sgstRate) : half);
    const igstRate = supplyType === 'inter' ? (t.igstRate !== undefined ? Number(t.igstRate) : rate) : 0;
    (document.getElementById('tax-enabled') as HTMLInputElement).checked = !!t.enabled;
    (document.getElementById('tax-label') as HTMLInputElement).value = t.label || 'GST';
    (document.getElementById('tax-rate') as HTMLInputElement).value = String(rate);
    (document.getElementById('tax-cgst-rate') as HTMLInputElement).value = String(cgstRate);
    (document.getElementById('tax-sgst-rate') as HTMLInputElement).value = String(sgstRate);
    (document.getElementById('tax-igst-rate') as HTMLInputElement).value = String(igstRate);
    (document.getElementById('tax-mode') as HTMLSelectElement).value = t.mode || 'exclusive';
    const supplyEl = document.getElementById('tax-supply-type') as HTMLSelectElement | null;
    if (supplyEl) supplyEl.value = supplyType;
    (document.getElementById('tax-number') as HTMLInputElement).value = t.number || '';
    syncTaxSplitControls(supplyType, rate);
    toggleTaxFields();
    openModal('tax-setup-modal');
  }
  function toggleTaxFields() {
    const enabled = (document.getElementById('tax-enabled') as HTMLInputElement).checked;
    const wrap = document.getElementById('tax-fields-wrap');
    wrap?.classList.toggle('opacity-50', !enabled);
    wrap?.classList.toggle('pointer-events-none', !enabled);
  }
  function saveTaxSetup(e) {
    e.preventDefault();
    if (!state.hasBusiness) {
      closeModal('tax-setup-modal');
      showToast('Set up a business to configure Tax & GST');
      return;
    }
    const supplyType: 'intra' | 'inter' = (document.getElementById('tax-supply-type') as HTMLSelectElement | null)?.value === 'inter' ? 'inter' : 'intra';
    const clamp = (id: string) => {
      const n = parseFloat((document.getElementById(id) as HTMLInputElement | null)?.value || '0');
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n * 100) / 100)) : 0;
    };
    const cgstRate = supplyType === 'inter' ? 0 : clamp('tax-cgst-rate');
    const sgstRate = supplyType === 'inter' ? 0 : clamp('tax-sgst-rate');
    const igstRate = supplyType === 'inter' ? clamp('tax-igst-rate') : 0;
    const rate = supplyType === 'inter'
      ? igstRate
      : Math.min(100, Math.round((cgstRate + sgstRate) * 100) / 100);
    state.tax = {
      enabled: (document.getElementById('tax-enabled') as HTMLInputElement).checked,
      label: (document.getElementById('tax-label') as HTMLInputElement).value.trim() || 'GST',
      rate,
      cgstRate,
      sgstRate,
      igstRate,
      mode: (document.getElementById('tax-mode') as HTMLSelectElement).value || 'exclusive',
      supplyType,
      number: (document.getElementById('tax-number') as HTMLInputElement).value.trim().toUpperCase(),
    };
    saveState();
    closeModal('tax-setup-modal');
    renderAll();
    showToast(state.tax.enabled ? `${state.tax.label} (${state.tax.rate}%) enabled!` : 'Tax disabled');
  }

  // Cash/ledger sign:
  // - Regular Purchase (stock in) is money spent -> minus (-)
  // - Regular Sell (stock out) is money earned -> plus (+)
  // - Due settlements carry money direction: collect = plus (+), pay = minus (-)
  function getTxLedgerSign(tx: any): 1 | -1 {
    if (tx?.isDueSettlement) {
      if (tx.settlementKind === 'collect') return 1;
      if (tx.settlementKind === 'pay') return -1;
      return tx.type === 'in' ? 1 : -1;
    }
    return tx?.type === 'in' ? -1 : 1;
  }

  const formatMonthShort = (ym: string) => {
    const [y, m] = String(ym || '').split('-').map(Number);
    if (!y || !m) return ym;
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  };
  const formatMonthLong = (ym: string) => {
    const [y, m] = String(ym || '').split('-').map(Number);
    if (!y || !m) return ym;
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  };
  const ensureLedgerPeriod = () => {
    const today = todayISO();
    if (!selectedLedgerMonth) selectedLedgerMonth = today.slice(0, 7);
    if (!selectedLedgerDate || !selectedLedgerDate.startsWith(selectedLedgerMonth)) {
      selectedLedgerDate = today.startsWith(selectedLedgerMonth) ? today : `${selectedLedgerMonth}-01`;
    }
  };
  const getLedgerMonthOptions = (): string[] => {
    const today = todayISO();
    const curY = Number(today.slice(0, 4));
    const curM = Number(today.slice(5, 7));
    const set = new Set<string>();
    // Include current year's months up to December + any month present in transactions
    for (let m = 1; m <= Math.max(12, curM); m++) {
      set.add(`${curY}-${String(m).padStart(2, '0')}`);
    }
    const txs = Array.isArray(state?.transactions) ? state.transactions : [];
    let minYear = curY;
    txs.forEach((t: any) => {
      const ym = String(t?.date || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) {
        set.add(ym);
        const ty = Number(ym.slice(0, 4));
        if (ty >= 1970 && ty < minYear) minYear = ty;
      }
    });
    for (let y = minYear; y < curY; y++) {
      for (let m = 1; m <= 12; m++) {
        set.add(`${y}-${String(m).padStart(2, '0')}`);
      }
    }
    if (selectedLedgerMonth) set.add(selectedLedgerMonth);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  };
  function setLedgerMonth(ym: string) {
    if (!/^\d{4}-\d{2}$/.test(ym)) return;
    const today = todayISO();
    if (ym > today.slice(0, 7)) return;
    selectedLedgerMonth = ym;
    if (today.startsWith(ym)) {
      selectedLedgerDate = today;
    } else {
      const monthDates = (Array.isArray(state?.transactions) ? state.transactions : [])
        .map((t: any) => String(t?.date || ''))
        .filter((d: string) => d.startsWith(ym) && d <= today)
        .sort((a: string, b: string) => b.localeCompare(a));
      selectedLedgerDate = monthDates[0] || `${ym}-01`;
    }
    renderAll();
  }
  function setLedgerDate(iso: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    if (iso > todayISO()) return;
    selectedLedgerDate = iso;
    selectedLedgerMonth = iso.slice(0, 7);
    renderAll();
  }
  function renderLedgerSelectors() {
    ensureLedgerPeriod();
    const today = todayISO();
    const txs = Array.isArray(state?.transactions) ? state.transactions : [];

    // 1. Month-Year vertical scroll compact rect toggles
    const monthCounts = new Map<string, number>();
    const dateCounts = new Map<string, number>();
    txs.forEach((t: any) => {
      const d = String(t?.date || '');
      if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
        dateCounts.set(d, (dateCounts.get(d) || 0) + 1);
        const ym = d.slice(0, 7);
        monthCounts.set(ym, (monthCounts.get(ym) || 0) + 1);
      }
    });
    const monthListEl = document.getElementById('ledger-month-list');
    const monthActiveEl = document.getElementById('ledger-month-active');
    if (monthActiveEl) monthActiveEl.textContent = formatMonthLong(selectedLedgerMonth);
    if (monthListEl) {
      const months = getLedgerMonthOptions();
      const currentMonth = today.slice(0, 7);
      monthListEl.innerHTML = months.map((ym) => {
        const isFuture = ym > currentMonth;
        const active = !isFuture && ym === selectedLedgerMonth;
        const count = monthCounts.get(ym) || 0;
        const isCurrent = ym === currentMonth;
        if (isFuture) {
          return `
          <button type="button" data-ledger-month="${escapeHtml(ym)}" disabled aria-disabled="true" class="relative shrink-0 px-2.5 py-1 rounded-md sm:rounded-lg border text-center whitespace-nowrap bg-slate-100/70 border-slate-200/60 text-slate-400 dark:bg-slate-800/40 dark:border-slate-800 dark:text-slate-600 opacity-45 cursor-not-allowed">
            <span class="block text-[10px] font-extrabold leading-none">${escapeHtml(formatMonthShort(ym))}</span>
          </button>`;
        }
        return `
          <button type="button" data-ledger-month="${escapeHtml(ym)}" onclick="setLedgerMonth(${jsArg(ym)})" class="relative shrink-0 px-2.5 py-1 rounded-md sm:rounded-lg border text-center whitespace-nowrap transition cursor-pointer ${active ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : isCurrent ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:border-emerald-900/50 dark:text-emerald-300' : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-200'}">
            <span class="block text-[10px] font-extrabold leading-none">${escapeHtml(formatMonthShort(ym))}</span>
            ${count > 0 ? `<span class="absolute top-0.5 right-0.5 w-1 h-1 rounded-full ${active ? 'bg-white' : 'bg-emerald-500'}"></span>` : ''}
          </button>`;
      }).join('');
      const activeMonthBtn = monthListEl.querySelector(`[data-ledger-month="${selectedLedgerMonth}"]`) as HTMLElement | null;
      activeMonthBtn?.scrollIntoView({ inline: 'center', block: 'nearest' });
    }

    // 2. Monthly Snapshot KPIs
    const monthTxs = txs.filter((t: any) => String(t?.date || '').startsWith(selectedLedgerMonth));
    const monthIn = monthTxs.filter((t: any) => !t.isDueSettlement && t.type === 'in').reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const monthOut = monthTxs.filter((t: any) => !t.isDueSettlement && t.type === 'out').reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const monthNet = monthTxs.reduce((s: number, t: any) => s + getTxLedgerSign(t) * Number(t.amount || 0), 0);
    const setTxt = (id: string, val: string) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('month-snapshot-label', formatMonthLong(selectedLedgerMonth));
    setTxt('month-snapshot-count', `${monthTxs.length} ${monthTxs.length === 1 ? 'entry' : 'entries'}`);
    setTxt('month-kpi-in', formatINR(monthIn));
    setTxt('month-kpi-out', formatINR(monthOut));
    const getPendingDueAmount = (t: any) => {
      if (!t || t.isDueSettlement) return 0;
      const base = t.creditAmount !== undefined ? Math.max(0, Number(t.creditAmount) || 0) : 0;
      const settled = Math.max(0, Number(t.settledAmount) || 0);
      return Math.max(0, Math.round((base - settled) * 100) / 100);
    };
    const monthDueCollect = monthTxs.filter((t: any) => t.type === 'out').reduce((s: number, t: any) => s + getPendingDueAmount(t), 0);
    const monthDuePay = monthTxs.filter((t: any) => t.type === 'in').reduce((s: number, t: any) => s + getPendingDueAmount(t), 0);
    setTxt('month-due-collect', formatINR(monthDueCollect));
    setTxt('month-due-pay', formatINR(monthDuePay));
    const mNetEl = document.getElementById('month-kpi-net');
    if (mNetEl) {
      mNetEl.textContent = formatINR(monthNet);
      mNetEl.className = `text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words ${monthNet < 0 ? 'text-rose-600 dark:text-rose-400' : monthNet > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}`;
    }

    // 3. Date vertical scroll compact rect toggles (of selected month)
    const [yr, mo] = selectedLedgerMonth.split('-').map(Number);
    const daysInMonth = yr && mo ? new Date(yr, mo, 0).getDate() : 30;
    const dateListEl = document.getElementById('ledger-date-list');
    const dateActiveEl = document.getElementById('ledger-date-active');
    if (dateActiveEl) {
      dateActiveEl.textContent = selectedLedgerDate === today ? `Today (${selectedLedgerDate})` : formatBillDate(selectedLedgerDate);
    }
    if (dateListEl) {
      const cells: string[] = [];
      for (let day = 1; day <= daysInMonth; day++) {
        const dd = String(day).padStart(2, '0');
        const iso = `${selectedLedgerMonth}-${dd}`;
        const isFuture = iso > today;
        const active = !isFuture && iso === selectedLedgerDate;
        const isToday = iso === today;
        const count = dateCounts.get(iso) || 0;
        const weekday = yr && mo ? new Date(yr, mo - 1, day).toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2) : '';
        if (isFuture) {
          cells.push(`
          <button type="button" data-ledger-date="${iso}" disabled aria-disabled="true" class="relative shrink-0 min-w-[34px] sm:min-w-[38px] px-1.5 py-1 rounded-md sm:rounded-lg border text-center leading-tight bg-slate-100/70 border-slate-200/60 text-slate-400 dark:bg-slate-800/40 dark:border-slate-800 dark:text-slate-600 opacity-45 cursor-not-allowed">
            <span class="block text-[10px] sm:text-[11px] font-extrabold leading-none">${dd}</span>
            <span class="block text-[7px] sm:text-[8px] font-bold uppercase opacity-75 leading-none mt-0.5">${weekday}</span>
          </button>`);
        } else {
          cells.push(`
          <button type="button" data-ledger-date="${iso}" onclick="setLedgerDate('${iso}')" class="relative shrink-0 min-w-[34px] sm:min-w-[38px] px-1.5 py-1 rounded-md sm:rounded-lg border text-center leading-tight transition cursor-pointer ${active ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : isToday ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 hover:bg-emerald-100/70 dark:bg-emerald-950/30 dark:border-emerald-900/50 dark:text-emerald-300' : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100 dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-200'}">
            <span class="block text-[10px] sm:text-[11px] font-extrabold leading-none">${dd}</span>
            <span class="block text-[7px] sm:text-[8px] font-bold uppercase opacity-75 leading-none mt-0.5">${weekday}</span>
            ${count > 0 ? `<span class="absolute top-0.5 right-0.5 w-1 h-1 rounded-full ${active ? 'bg-white' : 'bg-emerald-500'}"></span>` : ''}
          </button>`);
        }
      }
      dateListEl.innerHTML = cells.join('');
      const activeDateBtn = dateListEl.querySelector(`[data-ledger-date="${selectedLedgerDate}"]`) as HTMLElement | null;
      activeDateBtn?.scrollIntoView({ inline: 'center', block: 'nearest' });
    }
  }

  function renderDashboardSnapshot() {
    ensureLedgerPeriod();
    const today = todayISO();
    const activeDate = selectedLedgerDate || today;
    const isToday = activeDate === today;
    const dayIn = state.transactions.filter(t => !t.isDueSettlement && t.type === 'in' && t.date === activeDate).reduce((s,t)=>s+Number(t.amount||0),0);
    const dayOut = state.transactions.filter(t => !t.isDueSettlement && t.type === 'out' && t.date === activeDate).reduce((s,t)=>s+Number(t.amount||0),0);
    const lowStock = state.products.filter(p => p.isActive !== false && isLowStockProduct(p)).length;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    set('snapshot-title', isToday ? "Today's Snapshot" : 'Day Snapshot');
    set('snapshot-date', isToday ? `Today • ${activeDate}` : `${formatBillDate(activeDate)} • ${activeDate}`);
    set('snap-today-in', formatINR(dayIn));
    set('snap-today-out', formatINR(dayOut));
    set('snap-low-stock', String(lowStock));
    set('snap-total-entries', String(state.transactions.length));
  }

  const setTextAll = (id: string, attr: string, value: string) => {
    const byId = document.getElementById(id); if (byId) byId.textContent = value;
    document.querySelectorAll(`[${attr}]`).forEach((el) => { (el as HTMLElement).textContent = value; });
  };
  const toggleHiddenAll = (id: string, attr: string, hidden: boolean) => {
    const byId = document.getElementById(id); if (byId) byId.classList.toggle('hidden', hidden);
    document.querySelectorAll(`[${attr}]`).forEach((el) => { (el as HTMLElement).classList.toggle('hidden', hidden); });
  };

  function renderAll() {
    if (!state.hasBusiness && ledgerTab !== 'in') ledgerTab = 'in';
    const bizName = String(state.business?.name || '').trim();
    const khataName = bizName || (state.hasBusiness ? 'Denapawna' : 'Personal Khata');
    const headerTitle = document.getElementById('header-title');
    if (headerTitle) headerTitle.textContent = bizName || 'Denapawna';
    const ownerName = String(state.business?.ownerName || state.user?.name || '').trim();
    const headerSub = document.getElementById('header-subtitle');
    if (headerSub) headerSub.textContent = `${state.hasBusiness ? 'Business Khata' : 'Personal Khata'}${ownerName ? ` • ${ownerName}` : ''}`;
    setTextAll('drawer-user-email', 'data-drawer-user-email', state.user.email);
    setTextAll('drawer-user-name', 'data-drawer-user-name', state.user.name);
    setTextAll('drawer-business-name', 'data-drawer-business-name', khataName);
    setTextAll('drawer-business-meta', 'data-drawer-business-meta', state.hasBusiness ? (state.business.address || state.business.phone || 'Business Profile') : 'Personal mode');
    setTextAll('drawer-business-status', 'data-drawer-business-status', state.hasBusiness ? 'Active' : 'Personal');
    const tabGrid = document.querySelector('#io-tab-nav > div');
    if (tabGrid) {
      tabGrid.className = `grid ${state.hasBusiness ? 'grid-cols-3' : 'grid-cols-1'} gap-0.5 p-0.5 rounded-xl bg-slate-200/80 dark:bg-slate-800/80`;
    }
    const tabAll = document.getElementById('tab-all-btn');
    const tabIn = document.getElementById('tab-in-btn');
    const tabOut = document.getElementById('tab-out-btn');
    if (tabAll) tabAll.className = `${state.hasBusiness ? 'flex' : 'hidden'} py-1.5 rounded-lg text-[11px] font-bold transition items-center justify-center gap-1 cursor-pointer ${ledgerTab === 'all' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`;
    if (tabIn) tabIn.className = `flex py-1.5 rounded-lg text-[11px] font-bold transition items-center justify-center gap-1 cursor-pointer ${ledgerTab === 'in' ? 'bg-white dark:bg-slate-900 text-rose-600 shadow-sm' : 'text-slate-500'}`;
    if (tabOut) tabOut.className = `${state.hasBusiness ? 'flex' : 'hidden'} py-1.5 rounded-lg text-[11px] font-bold transition items-center justify-center gap-1 cursor-pointer ${ledgerTab === 'out' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-sm' : 'text-slate-500'}`;
    document.querySelectorAll('[data-io-tab]').forEach((el) => {
      const btn = el as HTMLElement;
      const tab = btn.getAttribute('data-io-tab');
      if (!state.hasBusiness && tab !== 'in') {
        btn.className = 'hidden';
        return;
      }
      const active = currentView === 'ledger' && ledgerTab === tab;
      const activeCls = tab === 'in'
        ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
        : tab === 'out'
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
          : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white';
      btn.className = `drawer-btn w-full flex items-center ${tab === 'out' ? 'justify-between' : ''} gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition ${active ? activeCls : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'}`;
    });
    // Sync active highlight on secondary nav buttons.
    document.querySelectorAll('[data-view]').forEach((el) => {
      const btn = el as HTMLElement;
      const v = btn.getAttribute('data-view');
      if (!v || v === 'ledger' || btn.hasAttribute('data-io-tab') || v === 'business' || v === 'profile') return;
      const active = currentView === v;
      btn.classList.toggle('bg-emerald-50', active);
      btn.classList.toggle('text-emerald-700', active);
      btn.classList.toggle('dark:bg-emerald-900/30', active);
      btn.classList.toggle('dark:text-emerald-300', active);
    });
    const syncBizLockedBtn = (view: string, label: string, lockAttr: string, lockId?: string) => {
      toggleHiddenAll(lockId || '', lockAttr, state.hasBusiness);
      document.querySelectorAll(`button.drawer-btn[data-view="${view}"]`).forEach((el) => {
        const btn = el as HTMLButtonElement;
        btn.disabled = !state.hasBusiness;
        btn.setAttribute('aria-disabled', String(!state.hasBusiness));
        btn.classList.toggle('opacity-50', !state.hasBusiness);
        btn.classList.toggle('cursor-not-allowed', !state.hasBusiness);
        btn.classList.toggle('hover:bg-slate-100', state.hasBusiness);
        btn.classList.toggle('dark:hover:bg-slate-800', state.hasBusiness);
        btn.title = state.hasBusiness ? '' : `Set up a business profile to unlock ${label}`;
      });
    };
    syncBizLockedBtn('stock', 'Stock & Inventory', 'data-drawer-stock-lock', 'drawer-stock-lock');
    syncBizLockedBtn('analytics', 'Analytics & Reports', 'data-drawer-analytics-lock');
    syncBizLockedBtn('customers', 'Customers', 'data-drawer-customers-lock');
    // Show/hide Product vs Service nav items & ledger filter chips based on Business Profile offerings
    const offersProd = bizOffersProducts();
    const offersSvc = bizOffersServices();
    document.querySelectorAll('button.drawer-btn[data-view="stock"]').forEach((el) => {
      (el as HTMLElement).classList.toggle('hidden', state.hasBusiness && !offersProd);
    });
    document.querySelectorAll('button.drawer-btn[data-view="services"]').forEach((el) => {
      (el as HTMLElement).classList.toggle('hidden', !offersSvc);
    });
    document.getElementById('ledger-kind-product')?.classList.toggle('hidden', !offersProd);
    document.getElementById('ledger-kind-service')?.classList.toggle('hidden', !offersSvc);
    const directOn = userDirectTxEnabled();
    document.getElementById('ledger-kind-cash')?.classList.toggle('hidden', !directOn);
    if ((!offersProd && ledgerKindFilter === 'product') || (!offersSvc && ledgerKindFilter === 'service') || (!directOn && ledgerKindFilter === 'cash')) {
      ledgerKindFilter = 'all';
    }
    document.querySelectorAll('[data-customers-count]').forEach((el) => {
      (el as HTMLElement).classList.toggle('hidden', !state.hasBusiness);
    });
    toggleHiddenAll('sidenav-out-lock', 'data-sidenav-out-lock', state.hasBusiness);
    const outLock = document.getElementById('out-tab-lock'); if (outLock) outLock.classList.toggle('hidden', state.hasBusiness);
    setTextAll('drawer-biz-pill', 'data-drawer-biz-pill', state.hasBusiness ? 'Active' : 'Off');
    const syncPillClass = (enabled: boolean) => `px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${enabled ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`;
    const taxPill = document.getElementById('drawer-tax-pill'); if (taxPill) { taxPill.textContent = state.tax.enabled ? `${state.tax.label} ${state.tax.rate}%` : 'Off'; taxPill.className = syncPillClass(state.tax.enabled); }
    document.querySelectorAll('[data-drawer-tax-pill]').forEach((el) => { (el as HTMLElement).textContent = state.tax.enabled ? `${state.tax.label} ${state.tax.rate}%` : 'Off'; (el as HTMLElement).className = syncPillClass(state.tax.enabled); });
    const fabLabel = document.getElementById('fab-label'); if (fabLabel) fabLabel.textContent = ledgerTab === 'in' ? 'Input' : 'Output';
    const fabBtn = document.getElementById('fab-add');
    if (fabBtn) {
      const fabColor = ledgerTab === 'out'
        ? 'bg-emerald-600 hover:bg-emerald-700'
        : 'bg-rose-600 hover:bg-rose-700';
      const hideFab = currentView !== 'ledger' || ledgerTab === 'all';
      fabBtn.className = `${hideFab ? 'hidden' : 'flex'} fixed bottom-4 right-4 z-20 px-3.5 h-11 rounded-2xl ${fabColor} text-white font-bold text-xs sm:text-sm shadow-xl items-center gap-1.5 transition cursor-pointer`;
    }
    ensureLedgerPeriod();
    renderLedgerSelectors();
    const activeDate = selectedLedgerDate || todayISO();
    const dayIn = state.transactions.filter(t => !t.isDueSettlement && t.type === 'in' && t.date === activeDate).reduce((s, t) => s + Number(t.amount || 0), 0);
    const dayOut = state.transactions.filter(t => !t.isDueSettlement && t.type === 'out' && t.date === activeDate).reduce((s, t) => s + Number(t.amount || 0), 0);
    const dayNet = state.transactions.filter(t => t.date === activeDate).reduce((s, t) => s + getTxLedgerSign(t) * Number(t.amount || 0), 0);
    const kIn = document.getElementById('kpi-in'); if (kIn) kIn.textContent = formatINR(dayIn);
    const kOut = document.getElementById('kpi-out'); if (kOut) kOut.textContent = formatINR(dayOut);
    const getDayPendingDue = (t: any) => {
      if (!t || t.isDueSettlement) return 0;
      const base = t.creditAmount !== undefined ? Math.max(0, Number(t.creditAmount) || 0) : 0;
      const settled = Math.max(0, Number(t.settledAmount) || 0);
      return Math.max(0, Math.round((base - settled) * 100) / 100);
    };
    const dayDueCollect = state.transactions.filter(t => t.type === 'out' && t.date === activeDate).reduce((s, t) => s + getDayPendingDue(t), 0);
    const dayDuePay = state.transactions.filter(t => t.type === 'in' && t.date === activeDate).reduce((s, t) => s + getDayPendingDue(t), 0);
    const dCollectEl = document.getElementById('day-due-collect'); if (dCollectEl) dCollectEl.textContent = formatINR(dayDueCollect);
    const dPayEl = document.getElementById('day-due-pay'); if (dPayEl) dPayEl.textContent = formatINR(dayDuePay);
    const kNet = document.getElementById('kpi-net');
    if (kNet) {
      kNet.textContent = formatINR(dayNet);
      kNet.className = `text-[11px] sm:text-base font-extrabold mt-0.5 leading-tight break-words ${dayNet < 0 ? 'text-rose-600 dark:text-rose-400' : dayNet > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}`;
    }
    renderLedger(); renderStock(); renderServices(); renderBusinessProfile(); renderUserProfile(); renderObservers(); renderMonitoredKhatas(); renderParties('customers'); renderParties('suppliers'); renderDashboardSnapshot();
  }

  function formatTxParticulars(t: any): string {
    if (Array.isArray(t?.items) && t.items.length > 0) {
      return t.items.map((it: any) => `${it.itemName} (${it.qty})`).join(', ');
    }
    if (t?.itemName) return `${t.itemName} (${t.itemQty ?? 0})`;
    if (t?.isGaveGot) {
      const label = t.gaveGotKind === 'gave' ? 'Given / Paid' : 'Received / Taken';
      return t.notes ? `${label} • ${t.notes}` : label;
    }
    return '';
  }

  function clearLedgerSearch() {
    const searchEl = document.getElementById('ledger-search') as HTMLInputElement | null;
    if (searchEl) searchEl.value = '';
    renderLedger();
  }

  function renderLedger() {
    const searchEl = document.getElementById('ledger-search') as HTMLInputElement | null;
    const clearBtn = document.getElementById('ledger-search-clear');
    const metaEl = document.getElementById('ledger-search-meta');
    const q = ((searchEl && searchEl.value) || '').toLowerCase().trim();
    const isGlobalSearch = q.length > 0;
    clearBtn?.classList.toggle('hidden', !isGlobalSearch);
    const container = document.getElementById('ledger-list'); if (!container) return;

    // Compute separate chronological running balance per month (YYYY-MM). Each month starts at ₹0.
    const indexed = state.transactions.map((tx, idx) => ({ tx, idx }));
    indexed.sort((a, b) => {
      const da = dateTimeKey(a.tx.date, a.tx.time);
      const db = dateTimeKey(b.tx.date, b.tx.time);
      if (da !== db) return da.localeCompare(db);
      return b.idx - a.idx;
    });
    const runningByMonth = new Map<string, number>();
    const withBal = indexed.map(({ tx }) => {
      const ym = String(tx.date || '').slice(0, 7) || 'unknown';
      const amt = Number(tx.amount || 0);
      const nextBal = Math.round(((runningByMonth.get(ym) || 0) + getTxLedgerSign(tx) * amt) * 100) / 100;
      runningByMonth.set(ym, nextBal);
      return { tx, runningBalance: nextBal };
    });
    withBal.reverse();

    const list = withBal.filter(({ tx }) => {
      // When searching, scan ALL dates instead of restricting to selectedLedgerDate.
      if (!isGlobalSearch && String(tx.date || '') !== selectedLedgerDate) return false;
      if (ledgerTab !== 'all' && tx.type !== ledgerTab) return false;
      if (ledgerKindFilter !== 'all' && getTxEntryKind(tx) !== ledgerKindFilter) return false;
      if (!q) return true;
      const part = formatTxParticulars(tx);
      const amtStr = String(tx.amount ?? '');
      return `${tx.party || ''} ${tx.partyEmail || ''} ${part} ${tx.notes || ''} ${tx.mode || ''} ${tx.date || ''} ${amtStr}`
        .toLowerCase()
        .includes(q);
    });
    if (metaEl) {
      metaEl.classList.toggle('hidden', !isGlobalSearch);
      if (isGlobalSearch) {
        metaEl.textContent = `${list.length} ${list.length === 1 ? 'match' : 'matches'} across all dates`;
      }
    }
    if (!list.length) {
      const label = ledgerTab === 'in' ? 'input ' : ledgerTab === 'out' ? 'output ' : '';
      container.innerHTML = isGlobalSearch
        ? `<div class="p-6 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">No ${label}entries match "<b>${escapeHtml(q)}</b>" across all dates.</div>`
        : `<div class="p-6 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">No ${label}entries on <b>${escapeHtml(formatBillDate(selectedLedgerDate))}</b>.</div>`;
      return;
    }
    container.innerHTML = list.map(({ tx: t, runningBalance }) => {
      const part = formatTxParticulars(t);
      const modeShort = formatTxModeShort(t);
      const isIn = t.type === 'in';
      const isPlus = getTxLedgerSign(t) > 0;
      const showAllMeta = ledgerTab === 'all';
      const kind = getTxEntryKind(t);
      const kindBadge = kind === 'service'
        ? '<span class="px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold shrink-0 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300">SERVICE</span>'
        : kind === 'cash' && !t.isDueSettlement
          ? '<span class="px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold shrink-0 bg-violet-50 dark:bg-violet-950/50 text-violet-700 dark:text-violet-300">UDHAAR</span>'
          : '';
      const monthLabel = String(t.date || '').slice(0, 7) ? formatMonthShort(String(t.date || '').slice(0, 7)) : '';
      return `
        <div onclick="openTxDetailModal(${jsArg(t.id)})" class="p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-sm cursor-pointer transition flex items-center justify-between gap-2 sm:gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
              ${showAllMeta && !t.isDueSettlement ? `<span class="px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold shrink-0 ${isPlus ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'}">${isIn ? 'INPUT' : 'OUTPUT'}</span>` : ''}
              ${kindBadge}
              ${t.isDueSettlement ? `<span class="px-1.5 py-0.5 rounded-full text-[8px] sm:text-[9px] font-bold shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">${isPlus ? 'COLLECTED' : 'PAID'}</span>` : ''}
              <p class="text-xs sm:text-sm font-bold break-words leading-tight">${escapeHtml(t.party)}</p>
            </div>
            <p class="text-[10px] sm:text-[11px] text-slate-500 break-words leading-snug mt-0.5">${escapeHtml(formatEntryDateTime(t.date, t.time))}${modeShort ? ` • ${escapeHtml(modeShort)}` : ''}${part ? ` • ${escapeHtml(part)}` : ''}</p>
          </div>
          <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div class="text-right">
              <p class="whitespace-nowrap text-xs sm:text-sm font-extrabold ${isPlus ? 'text-emerald-600' : 'text-rose-600'}">${isPlus ? '+' : '-'}${formatINR(t.amount)}</p>
              <p class="text-[9px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap mt-0.5" title="Monthly running balance${monthLabel ? ` (${monthLabel})` : ''}">Bal: <span class="${runningBalance >= 0 ? 'text-slate-700 dark:text-slate-200' : 'text-rose-600 dark:text-rose-400'}">${formatINR(runningBalance)}</span></p>
            </div>
            <button type="button" onclick="event.stopPropagation(); openBillForTx(${jsArg(t.id)})" title="View Bill" aria-label="View bill for this entry" class="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl ${isPlus ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'} flex items-center justify-center shrink-0 transition cursor-pointer">
              <svg class="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            </button>
          </div>
        </div>`;
    }).join('');
  }

  const TX_AMOUNT_AUTO_CLS = 'w-full bg-transparent border-0 outline-none !text-3xl !font-extrabold !tracking-tight !py-1 !px-0 tabular-nums text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-slate-600 cursor-default';
  function getTxItemsTotal() {
    return txItems.reduce((s, it) => s + (Number(it.price || 0) * Number(it.qty || 0)), 0);
  }
  function getTxSplitsTotal() {
    return txModes.reduce((s, m) => s + (Number(txModeAmounts[m]) || 0), 0);
  }
  function getTxDatedPaymentsTotal() {
    return txDatedPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  }
  function getTxSubtotal(): { subtotal: number; source: 'items' | 'dated' | 'splits' | 'none' } {
    const itemsTotal = getTxItemsTotal();
    if (txItems.length > 0 && itemsTotal > 0) return { subtotal: Math.round(itemsTotal * 100) / 100, source: 'items' };
    const datedTotal = getTxDatedPaymentsTotal();
    if (txDatedPayments.length > 0 && datedTotal > 0) return { subtotal: Math.round(datedTotal * 100) / 100, source: 'dated' };
    const splitsTotal = getTxSplitsTotal();
    if (txModes.length > 1 && splitsTotal > 0) return { subtotal: Math.round(splitsTotal * 100) / 100, source: 'splits' };
    return { subtotal: 0, source: 'none' };
  }
  function getTxDiscount(subtotal: number): { type: 'flat' | 'percent'; value: number; amount: number; overLimit: boolean } {
    const type: 'flat' | 'percent' = (document.getElementById('tx-discount-type') as HTMLInputElement | null)?.value === 'percent' ? 'percent' : 'flat';
    const rawVal = Math.max(0, parseFloat((document.getElementById('tx-discount-value') as HTMLInputElement | null)?.value || '0') || 0);
    if (type === 'percent') {
      const overLimit = rawVal > 100;
      const pct = Math.min(100, rawVal);
      return { type, value: rawVal, amount: Math.round((subtotal * pct / 100) * 100) / 100, overLimit };
    }
    const overLimit = subtotal > 0 && rawVal > subtotal + 0.009;
    return { type, value: rawVal, amount: Math.round(Math.min(subtotal, rawVal) * 100) / 100, overLimit };
  }
  function setTxDiscountType(nextType: 'flat' | 'percent') {
    const t: 'flat' | 'percent' = nextType === 'percent' ? 'percent' : 'flat';
    const el = document.getElementById('tx-discount-type') as HTMLInputElement | null;
    if (el) el.value = t;
    const flatBtn = document.getElementById('tx-disc-btn-flat');
    const pctBtn = document.getElementById('tx-disc-btn-pct');
    if (flatBtn) flatBtn.setAttribute('data-active', t === 'flat' ? 'true' : 'false');
    if (pctBtn) pctBtn.setAttribute('data-active', t === 'percent' ? 'true' : 'false');
    syncTxAmount();
  }
  function syncTxAmount() {
    const amtEl = document.getElementById('tx-amount') as HTMLInputElement | null;
    const hintEl = document.getElementById('tx-amount-hint');
    const discPreviewEl = document.getElementById('tx-discount-preview');
    if (!amtEl) return;
    amtEl.readOnly = true;
    amtEl.disabled = true;
    amtEl.className = TX_AMOUNT_AUTO_CLS;

    const { subtotal, source } = getTxSubtotal();
    const disc = getTxDiscount(subtotal);
    const netAmount = Math.max(0, Math.round((subtotal - disc.amount) * 100) / 100);
    amtEl.value = subtotal > 0 ? netAmount.toFixed(2) : '';
    const itemsTotalEl = document.getElementById('tx-items-total-value');
    if (itemsTotalEl) itemsTotalEl.textContent = formatINR(getTxItemsTotal());

    if (discPreviewEl) {
      discPreviewEl.textContent = disc.amount > 0
        ? `− ${formatINR(disc.amount)}${disc.type === 'percent' ? ` (${Math.min(100, disc.value)}%)` : ''}`
        : '— ₹0';
      discPreviewEl.className = `text-[11px] font-bold whitespace-nowrap shrink-0 ${disc.overLimit ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`;
    }

    const payOnlyBadge = document.getElementById('tx-payment-only-badge');
    if (payOnlyBadge) payOnlyBadge.classList.toggle('hidden', txItems.length > 0);

    if (hintEl) {
      if (source === 'none') {
        hintEl.textContent = 'Enter amount in Payment 1 below (or add items in Step 2)';
        hintEl.className = 'block text-[10px] font-semibold text-slate-400 mt-1';
      } else {
        const srcText = source === 'items' ? 'items' : (source === 'dated' ? `${txDatedPayments.length} payment ${txDatedPayments.length === 1 ? 'date' : 'dates'}` : 'payment splits');
        hintEl.textContent = disc.amount > 0
          ? `${formatINR(subtotal)} − ${formatINR(disc.amount)} discount (${srcText})`
          : `Auto-calculated from ${srcText}`;
        hintEl.className = 'block text-[10px] font-bold pm-accent-text mt-1.5';
      }
    }

    const fromItems = txItems.length > 0;
    const datedMode = txDatedPayments.length > 0;
    const datedTotal = getTxDatedPaymentsTotal();
    const splitsTotal = getTxSplitsTotal();
    const splitStatus = document.getElementById('tx-split-status');
    if (splitStatus) {
      if (disc.overLimit) {
        splitStatus.textContent = disc.type === 'percent' ? 'Discount cannot exceed 100%' : `Discount cannot exceed subtotal (${formatINR(subtotal)})`;
        splitStatus.className = 'px-3 py-2 rounded-xl text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400';
      } else if (datedMode && fromItems) {
        const target = netAmount;
        const creditAmt = Math.round((target - datedTotal) * 100) / 100;
        if (creditAmt < -0.009) {
          splitStatus.textContent = `Payments (${formatINR(datedTotal)}) exceed net total (${formatINR(target)})`;
          splitStatus.className = 'px-3 py-2 rounded-xl text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400';
        } else if (creditAmt > 0.009) {
          splitStatus.innerHTML = `<span class="text-amber-700 dark:text-amber-400">Paid ${formatINR(datedTotal)} • Auto Credit: <b>${formatINR(creditAmt)}</b></span> <button type="button" onclick="addRemainingTxPaymentDate()" class="underline font-extrabold text-emerald-600 dark:text-emerald-400 cursor-pointer ml-1">+ Pay remaining</button>`;
          splitStatus.className = 'px-3 py-2 rounded-xl text-[10px] font-bold bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800';
        } else {
          splitStatus.textContent = `Paid in full (${formatINR(datedTotal)}) • Credit: ₹0`;
          splitStatus.className = 'px-3 py-2 rounded-xl text-[10px] font-bold bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400';
        }
      } else if (!datedMode && txModes.length > 1 && splitsTotal > 0 && fromItems && Math.abs(splitsTotal - netAmount) > 0.009) {
        splitStatus.textContent = `Splits (${formatINR(splitsTotal)}) must match net total (${formatINR(netAmount)})`;
        splitStatus.className = 'px-3 py-2 rounded-xl text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400';
      } else {
        splitStatus.textContent = '';
        splitStatus.className = 'hidden';
      }
    }
  }

  function renderTxItems() {
    const container = document.getElementById('tx-items-list');
    if (!container) return;
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    if (!txItems.length) {
      container.innerHTML = `<div class="space-y-2.5">
        <button type="button" onclick="openItemPickerModal()" class="pm-empty-add w-full p-6 text-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 hover:border-emerald-300 dark:hover:border-emerald-800 transition cursor-pointer group">
          <span class="mx-auto w-12 h-12 rounded-2xl pm-soft-card flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
            <svg class="w-6 h-6 pm-accent-text" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <span class="block text-sm font-extrabold text-slate-700 dark:text-slate-200">Add stock items</span>
          <span class="block text-[11px] text-slate-400 mt-1">Optional — or skip straight to payment below</span>
          <span class="inline-flex items-center gap-1 mt-3 px-3 py-1.5 rounded-full text-[10px] font-bold pm-soft-card pm-accent-text">Tap to browse items</span>
        </button>
        <button type="button" onclick="nextTxStep()" class="w-full py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer">
          <span>Skip to Payment (Payment-only entry)</span>
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M5 12h14m-7-7 7 7-7 7" /></svg>
        </button>
      </div>`;
      return;
    }
    container.innerHTML = txItems.map((it, idx) => {
      const packText = formatPackSummary({
        packagingType: it.packagingType || 'loose',
        packSize: it.packSize || 1,
        packUnit: it.packUnit || null,
        baseUnit: it.baseUnit || it.unit || 'pcs',
        unit: it.unit || 'pcs',
      });
      const srcTag = it.sourceType === 'company' && it.manufacturer
        ? it.manufacturer
        : it.sourceType === 'self_made'
          ? 'Self-Made'
          : it.sourceType === 'service'
            ? 'Service'
            : (it.sourceType === 'local' ? 'Local' : '');
      const srcBadgeCls = it.sourceType === 'company'
        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
        : it.sourceType === 'self_made'
          ? 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
          : it.sourceType === 'service'
            ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300';
      const linkedProd: ProductRecord | undefined = !isIn && it.itemId
        ? (state.products as ProductRecord[]).find((x) => x.id === it.itemId)
        : undefined;
      const wiredIngs = linkedProd && (linkedProd.sourceType === 'self_made' || linkedProd.sourceType === 'service') && Array.isArray(linkedProd.ingredients)
        ? linkedProd.ingredients.filter((ing) => ing && ing.productId && Number(ing.qtyPerUnit) > 0)
        : [];
      const ingDeductLabel = linkedProd?.sourceType === 'service' ? 'Deduct materials' : 'Deduct ingredients';
      const deductChecked = it.deductIngredients !== false;
      const ingPreviewHtml = wiredIngs.length
        ? wiredIngs.map((ing) => {
            const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
            const nm = ip?.name || ing.productName || 'Item';
            const u = ip?.unit || ing.unit || 'pcs';
            const tot = Math.round(Number(ing.qtyPerUnit) * Number(it.qty || 0) * 1000) / 1000;
            return `${escapeHtml(nm)} -${tot} ${escapeHtml(u)}`;
          }).join(', ')
        : '';
      return `
      <div class="pm-card pm-card-hover p-3 space-y-2.5 ${it.isNew ? '!border-emerald-300 dark:!border-emerald-800' : ''}">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
            ${it.isNew ? `<span class="px-1.5 py-0.5 rounded-full text-[8px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 shrink-0">NEW</span>` : ''}
            <p class="text-xs font-extrabold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(it.itemName)}</p>
            <span class="px-1.5 py-0.5 rounded-full text-[8px] font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 shrink-0">${escapeHtml(packText)}</span>
            ${srcTag ? `<span class="px-1.5 py-0.5 rounded-full text-[8px] font-bold ${srcBadgeCls} shrink-0">${escapeHtml(srcTag)}</span>` : ''}
          </div>
          <button type="button" onclick="removeTxItem(${idx})" aria-label="Remove item" class="w-7 h-7 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-sm leading-none shrink-0 transition cursor-pointer">&times;</button>
        </div>
        <div class="flex items-end gap-2">
          <div class="min-w-0">
            <span class="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">${isIn ? 'Buy' : 'Sell'} Rate</span>
            <div class="pm-input-group !items-center min-w-0 px-1">
              <input type="number" step="0.01" min="0" value="${it.price}" oninput="updateTxItemPrice(${idx}, this.value)" aria-label="${isIn ? 'Purchase rate' : 'Selling rate'}" class="w-14 px-0.5 text-xs font-extrabold text-right bg-transparent focus:outline-none" />
              <span class="text-[10px] font-semibold text-slate-400 shrink-0">/${escapeHtml(it.unit || 'pcs')}</span>
            </div>
          </div>
          <div>
            <span class="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">Qty</span>
            <input type="number" step="0.001" min="0.001" value="${it.qty}" oninput="updateTxItemQty(${idx}, this.value)" aria-label="Quantity" class="pm-field !w-16 !px-2 !py-1.5 !text-xs !font-extrabold !text-center" />
          </div>
          <div class="ml-auto text-right">
            <span class="block text-[9px] font-bold uppercase tracking-wider text-slate-400 mb-1">Line Total</span>
            <span id="tx-item-sub-${idx}" class="text-sm font-extrabold tabular-nums pm-accent-text whitespace-nowrap">${formatINR(it.price * it.qty)}</span>
          </div>
        </div>
        ${wiredIngs.length ? `
        <div class="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
          <label class="inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input type="checkbox" ${deductChecked ? 'checked' : ''} onchange="toggleTxItemDeductIngredients(${idx}, this.checked)" class="w-3.5 h-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
            <span class="text-[10px] font-bold text-violet-700 dark:text-violet-300">${ingDeductLabel} (${wiredIngs.length})</span>
          </label>
          <p id="tx-item-ing-${idx}" class="text-[10px] text-slate-500 dark:text-slate-400 ${deductChecked ? '' : 'hidden'}">${ingPreviewHtml}</p>
        </div>` : ''}
      </div>`;
    }).join('');
  }
  function updateTxItemPrice(idx: number, val: string) {
    const it = txItems[idx];
    if (!it) return;
    const price = Math.max(0, parseFloat(val) || 0);
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    it.price = price;
    if (isIn) it.purchaseRate = price;
    else it.sellingRate = price;
    const subEl = document.getElementById(`tx-item-sub-${idx}`);
    if (subEl) subEl.textContent = formatINR(price * it.qty);
    syncTxAmount();
  }
  function updateTxItemQty(idx: number, val: string) {
    const it = txItems[idx];
    if (!it) return;
    const qty = parseFloat(val) || 0;
    it.qty = qty;
    const subEl = document.getElementById(`tx-item-sub-${idx}`);
    if (subEl) subEl.textContent = formatINR(it.price * qty);
    const ingEl = document.getElementById(`tx-item-ing-${idx}`);
    if (ingEl && it.itemId) {
      const linkedProd: ProductRecord | undefined = (state.products as ProductRecord[]).find((x) => x.id === it.itemId);
      const wiredIngs = linkedProd && (linkedProd.sourceType === 'self_made' || linkedProd.sourceType === 'service') && Array.isArray(linkedProd.ingredients)
        ? linkedProd.ingredients.filter((ing) => ing && ing.productId && Number(ing.qtyPerUnit) > 0)
        : [];
      ingEl.innerHTML = wiredIngs.map((ing) => {
        const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
        const nm = ip?.name || ing.productName || 'Item';
        const u = ip?.unit || ing.unit || 'pcs';
        const tot = Math.round(Number(ing.qtyPerUnit) * qty * 1000) / 1000;
        return `${escapeHtml(nm)} -${tot} ${escapeHtml(u)}`;
      }).join(', ');
    }
    syncTxAmount();
  }
  function toggleTxItemDeductIngredients(idx: number, checked: boolean) {
    const it = txItems[idx];
    if (!it) return;
    it.deductIngredients = Boolean(checked);
    const ingEl = document.getElementById(`tx-item-ing-${idx}`);
    if (ingEl) ingEl.classList.toggle('hidden', !it.deductIngredients);
  }
  function removeTxItem(idx: number) {
    txItems.splice(idx, 1);
    renderTxItems();
    syncTxAmount();
  }

  // USER LOOKUP (REGISTERED + NON-REGISTERED)
  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));
  const GMAIL_DOMAIN = '@gmail.com';
  const parseGmailLocalPart = (raw: string): { ok: boolean; local: string; email: string; error?: string } => {
    let v = String(raw || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!v) return { ok: false, local: '', email: '', error: 'Enter a Gmail username' };
    if (v.includes('@')) {
      if (!v.endsWith(GMAIL_DOMAIN)) {
        return { ok: false, local: '', email: '', error: 'Only @gmail.com addresses are allowed' };
      }
      v = v.slice(0, -GMAIL_DOMAIN.length);
    }
    if (!v || v.includes('@') || v.includes('..') || v.startsWith('.') || v.endsWith('.') || !/^[a-z0-9._+-]+$/.test(v)) {
      return { ok: false, local: '', email: '', error: 'Enter a valid Gmail username' };
    }
    return { ok: true, local: v, email: `${v}${GMAIL_DOMAIN}` };
  };
  const stripPastedGmailSuffix = (el: HTMLInputElement | null) => {
    if (!el) return;
    const raw = el.value;
    const trimmed = raw.trim().toLowerCase().replace(/\s+/g, '');
    if (trimmed.endsWith(GMAIL_DOMAIN) && trimmed.length > GMAIL_DOMAIN.length) {
      el.value = trimmed.slice(0, -GMAIL_DOMAIN.length);
    }
  };
  function upsertContact(name: string, email: string) {
    const e = String(email || '').trim().toLowerCase();
    if (!isValidEmail(e)) return;
    if (!Array.isArray(state.contacts)) state.contacts = [];
    const n = String(name || '').trim() || nameFromEmail(e);
    state.contacts = state.contacts.filter(c => String(c?.email || '').trim().toLowerCase() !== e);
    state.contacts.unshift({ name: n, email: e, createdAt: todayISO() });
  }
  function upsertParty(name: string, email: string, kind: 'customers' | 'suppliers') {
    const e = String(email || '').trim().toLowerCase();
    if (!isValidEmail(e)) return;
    if (!Array.isArray(state.parties)) state.parties = [];
    const exists = state.parties.some(p => p?.kind === kind && String(p?.email || '').trim().toLowerCase() === e);
    if (exists) return;
    state.parties.unshift({
      id: uid(),
      kind,
      name: String(name || '').trim() || nameFromEmail(e),
      email: e,
      notes: '',
      createdAt: todayISO(),
    });
  }
  const getSelfEmail = () => String(state.user?.email || '').trim().toLowerCase();
  const isSelfEmail = (email: string) => {
    const selfEmail = getSelfEmail();
    return Boolean(selfEmail && String(email || '').trim().toLowerCase() === selfEmail);
  };
  function getRegisteredUserMap(): Map<string, { name: string; email: string }> {
    const map = new Map<string, { name: string; email: string }>();
    registeredProfiles.forEach(u => {
      const e = String(u.email || '').trim().toLowerCase();
      if (e) map.set(e, { name: String(u.name || nameFromEmail(e)), email: e });
    });
    const selfEmail = getSelfEmail();
    if (selfEmail && !map.has(selfEmail)) {
      map.set(selfEmail, { name: String(state.user?.name || nameFromEmail(selfEmail)), email: selfEmail });
    }
    return map;
  }
  function refreshRegisteredProfiles(): Promise<void> {
    if (!isSupabaseConfigured() || isProfilesTableMissing()) return Promise.resolve();
    return fetchRegisteredUsers().then(list => {
      registeredProfiles = (Array.isArray(list) ? list : [])
        .map(u => ({ id: u.id, name: String(u.name || nameFromEmail(u.email)), email: String(u.email || '').trim().toLowerCase() }))
        .filter(u => u.email);
    }).catch(err => console.warn('Registered users load failed:', err));
  }
  function renderEmailLookupStatus(statusEl: HTMLElement | null, kind: 'hidden' | 'loading' | 'registered' | 'unregistered' | 'error', text = '') {
    if (!statusEl) return;
    if (kind === 'hidden') {
      statusEl.className = 'hidden';
      statusEl.innerHTML = '';
      return;
    }
    if (kind === 'loading') {
      statusEl.className = 'flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold bg-slate-50 dark:bg-slate-800/70 text-slate-500 border border-slate-200 dark:border-slate-700';
      statusEl.textContent = 'Checking user...';
      return;
    }
    if (kind === 'error') {
      statusEl.className = 'flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800';
      statusEl.textContent = text;
      return;
    }
    if (kind === 'registered') {
      statusEl.className = 'flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800';
      statusEl.innerHTML = `
        <span class="text-xs font-extrabold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(text)}</span>
        <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-600 text-white shrink-0">Registered</span>`;
      return;
    }
    statusEl.className = 'flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800';
    statusEl.innerHTML = `
      <span class="text-xs font-bold text-slate-700 dark:text-slate-200 break-words">${escapeHtml(text)}</span>
      <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-500 text-white shrink-0">Not Registered</span>`;
  }
  async function lookupUserByEmail(email: string): Promise<{ name: string; email: string; isRegistered: boolean }> {
    const e = String(email || '').trim().toLowerCase();
    const regMap = getRegisteredUserMap();
    if (regMap.has(e)) {
      const hit = regMap.get(e)!;
      return { name: hit.name, email: e, isRegistered: true };
    }
    if (isSupabaseConfigured() && !isProfilesTableMissing()) {
      try {
        const exact = await findRegisteredUserByEmail(e);
        if (exact) {
          const hit = { id: exact.id, name: String(exact.name || nameFromEmail(e)), email: e };
          if (!registeredProfiles.some(p => p.email === e)) registeredProfiles.push(hit);
          return { name: hit.name, email: e, isRegistered: true };
        }
      } catch (err) {
        console.warn('User lookup failed:', err);
      }
    }
    return { name: e, email: e, isRegistered: false };
  }
  async function resolveUserEmailField(opts: {
    emailInputId: string;
    nameInputId: string;
    registeredInputId: string;
    statusId: string;
    excludeSelf: boolean;
  }): Promise<{ ok: boolean; name?: string; email?: string; isRegistered?: boolean; error?: string }> {
    const emailEl = document.getElementById(opts.emailInputId) as HTMLInputElement | null;
    const nameEl = document.getElementById(opts.nameInputId) as HTMLInputElement | null;
    const regEl = document.getElementById(opts.registeredInputId) as HTMLInputElement | null;
    const statusEl = document.getElementById(opts.statusId);
    const raw = String(emailEl?.value || '').trim();
    if (!raw) {
      if (nameEl) nameEl.value = '';
      if (regEl) regEl.value = 'false';
      renderEmailLookupStatus(statusEl, 'hidden');
      return { ok: false, error: 'Enter a Gmail username' };
    }
    const parsed = parseGmailLocalPart(raw);
    if (!parsed.ok) {
      if (nameEl) nameEl.value = '';
      if (regEl) regEl.value = 'false';
      renderEmailLookupStatus(statusEl, 'error', parsed.error || 'Enter a valid Gmail username');
      return { ok: false, error: parsed.error || 'Enter a valid Gmail username' };
    }
    const email = parsed.email;
    if (emailEl && emailEl.value !== parsed.local) emailEl.value = parsed.local;
    if (opts.excludeSelf && isSelfEmail(email)) {
      if (nameEl) nameEl.value = '';
      if (regEl) regEl.value = 'false';
      renderEmailLookupStatus(statusEl, 'error', 'You cannot select yourself for this entry');
      return { ok: false, error: 'You cannot select yourself for this entry' };
    }
    const regMap = getRegisteredUserMap();
    if (!regMap.has(email) && isSupabaseConfigured() && !isProfilesTableMissing()) {
      renderEmailLookupStatus(statusEl, 'loading');
    }
    const resolved = await lookupUserByEmail(email);
    // Ignore stale response if the user kept typing while lookup was in flight.
    const currentParsed = parseGmailLocalPart(emailEl?.value || '');
    if (!currentParsed.ok || currentParsed.email !== email) {
      return { ok: false };
    }
    const prevName = String(nameEl?.value || '').trim();
    const finalName = !resolved.isRegistered && prevName ? prevName : resolved.name;
    if (nameEl) nameEl.value = finalName;
    if (regEl) regEl.value = resolved.isRegistered ? 'true' : 'false';
    if (resolved.isRegistered) renderEmailLookupStatus(statusEl, 'registered', resolved.name);
    else renderEmailLookupStatus(statusEl, 'unregistered', finalName !== resolved.email ? `${finalName} • ${resolved.email}` : resolved.email);
    return { ok: true, name: finalName, email: resolved.email, isRegistered: resolved.isRegistered };
  }
  const userSuggestionBlurTimers: Record<'tx' | 'observer', ReturnType<typeof setTimeout> | null> = { tx: null, observer: null };
  function getUserSuggestions(mode: 'tx' | 'observer', rawQuery: string): Array<{ name: string; email: string; isRegistered: boolean }> {
    const q = String(rawQuery || '').trim().toLowerCase().replace(/@gmail\.com$/i, '');
    if (!q) return [];
    const excludeSelf = mode === 'tx' ? getSelfEmail() : '';
    const map = new Map<string, { name: string; email: string; isRegistered: boolean }>();
    getRegisteredUserMap().forEach((u, email) => {
      if (excludeSelf && email === excludeSelf) return;
      map.set(email, { name: u.name, email, isRegistered: true });
    });
    const addNonReg = (name?: string, email?: string) => {
      const e = String(email || '').trim().toLowerCase();
      if (!e || (excludeSelf && e === excludeSelf) || !isValidEmail(e) || map.has(e)) return;
      const n = String(name || '').trim() || nameFromEmail(e);
      map.set(e, { name: n, email: e, isRegistered: false });
    };
    (Array.isArray(state.contacts) ? state.contacts : []).forEach(c => addNonReg(c?.name, c?.email));
    (Array.isArray(state.parties) ? state.parties : []).forEach(p => addNonReg(p?.name, p?.email));
    (Array.isArray(state.transactions) ? state.transactions : []).forEach(t => addNonReg(t?.party, t?.partyEmail));
    (Array.isArray(state.observers) ? state.observers : []).forEach(o => addNonReg(o?.name, o?.contact));
    const matches = Array.from(map.values()).filter(u => {
      const local = u.email.split('@')[0] || '';
      return u.name.toLowerCase().includes(q) || local.includes(q) || u.email.includes(q);
    });
    const rank = (u: { name: string; email: string; isRegistered: boolean }) => {
      const local = u.email.split('@')[0] || '';
      if (local === q) return 0;
      if (local.startsWith(q)) return 1;
      if (u.name.toLowerCase().startsWith(q)) return 2;
      return 3;
    };
    matches.sort((a, b) => rank(a) - rank(b) || Number(b.isRegistered) - Number(a.isRegistered) || a.name.localeCompare(b.name));
    return matches.slice(0, 6);
  }
  function hideUserSuggestions(mode: 'tx' | 'observer') {
    const el = document.getElementById(mode === 'tx' ? 'tx-party-suggestions' : 'obs-user-suggestions');
    if (!el) return;
    el.className = 'hidden';
    el.innerHTML = '';
  }
  function renderUserSuggestions(mode: 'tx' | 'observer') {
    const inputEl = document.getElementById(mode === 'tx' ? 'tx-party-email' : 'obs-contact') as HTMLInputElement | null;
    const listEl = document.getElementById(mode === 'tx' ? 'tx-party-suggestions' : 'obs-user-suggestions');
    if (!inputEl || !listEl) return;
    const raw = String(inputEl.value || '').trim();
    if (!raw) { hideUserSuggestions(mode); return; }
    const matches = getUserSuggestions(mode, raw);
    const parsed = parseGmailLocalPart(raw);
    const isSelfBlocked = mode === 'tx' && parsed.ok && isSelfEmail(parsed.email);
    const hasExactMatch = parsed.ok && matches.some(m => m.email === parsed.email);
    const showUseTyped = parsed.ok && !hasExactMatch && !isSelfBlocked;
    if (!matches.length && !showUseTyped) { hideUserSuggestions(mode); return; }
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    const rows = matches.map(u => `
      <button type="button" onmousedown="event.preventDefault()" onclick="selectUserSuggestion(${jsArg(mode)}, ${jsArg(u.name)}, ${jsArg(u.email)}, ${u.isRegistered ? 'true' : 'false'})" class="w-full text-left px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2.5 transition cursor-pointer">
        <span class="w-7 h-7 rounded-full ${u.isRegistered ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300' : 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'} text-[11px] font-extrabold flex items-center justify-center shrink-0">${escapeHtml((u.name || u.email).trim().charAt(0).toUpperCase())}</span>
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="block text-xs font-bold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(u.name)}</span>
            <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${u.isRegistered ? 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300' : 'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'}">${u.isRegistered ? 'Registered' : 'Not Registered'}</span>
          </span>
          <span class="block text-[10px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(u.email)}</span>
        </span>
      </button>`).join('');
    const useTypedRow = showUseTyped ? `
      <button type="button" onmousedown="event.preventDefault()" onclick="selectUserSuggestion(${jsArg(mode)}, ${jsArg(parsed.email)}, ${jsArg(parsed.email)}, false)" class="w-full text-left px-3 py-2 border-t border-slate-100 dark:border-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-2.5 transition cursor-pointer">
        <span class="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-xs font-extrabold flex items-center justify-center shrink-0">+</span>
        <span class="min-w-0 flex-1">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="block text-xs font-bold text-slate-800 dark:text-slate-100 break-words">Use ${escapeHtml(parsed.email)}</span>
            <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">Not Registered</span>
          </span>
        </span>
      </button>` : '';
    listEl.className = 'rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden max-h-56 overflow-y-auto';
    listEl.innerHTML = rows + useTypedRow;
  }
  function selectUserSuggestion(mode: 'tx' | 'observer', name: string, email: string, isRegistered: boolean) {
    if (userSuggestionBlurTimers[mode]) {
      clearTimeout(userSuggestionBlurTimers[mode]!);
      userSuggestionBlurTimers[mode] = null;
    }
    applySelectedUser(mode, name, email, isRegistered);
    hideUserSuggestions(mode);
  }
  function onTxPartyEmailInput() {
    resolvedTxParty = null;
    if (userSuggestionBlurTimers.tx) { clearTimeout(userSuggestionBlurTimers.tx); userSuggestionBlurTimers.tx = null; }
    stripPastedGmailSuffix(document.getElementById('tx-party-email') as HTMLInputElement | null);
    const nameEl = document.getElementById('tx-party') as HTMLInputElement | null;
    const regEl = document.getElementById('tx-party-registered') as HTMLInputElement | null;
    if (nameEl) nameEl.value = '';
    if (regEl) regEl.value = 'false';
    renderEmailLookupStatus(document.getElementById('tx-party-status'), 'hidden');
    renderUserSuggestions('tx');
  }
  function onTxPartyEmailBlur() {
    if (userSuggestionBlurTimers.tx) clearTimeout(userSuggestionBlurTimers.tx);
    userSuggestionBlurTimers.tx = setTimeout(() => {
      userSuggestionBlurTimers.tx = null;
      hideUserSuggestions('tx');
      const emailEl = document.getElementById('tx-party-email') as HTMLInputElement | null;
      if (!String(emailEl?.value || '').trim()) {
        onTxPartyEmailInput();
        return;
      }
      void resolveUserEmailField({
        emailInputId: 'tx-party-email',
        nameInputId: 'tx-party',
        registeredInputId: 'tx-party-registered',
        statusId: 'tx-party-status',
        excludeSelf: true,
      });
    }, 150);
  }
  function clearSelectedTxParty() {
    resolvedTxParty = null;
    if (userSuggestionBlurTimers.tx) { clearTimeout(userSuggestionBlurTimers.tx); userSuggestionBlurTimers.tx = null; }
    const partyEl = document.getElementById('tx-party') as HTMLInputElement | null;
    const emailEl = document.getElementById('tx-party-email') as HTMLInputElement | null;
    const regEl = document.getElementById('tx-party-registered') as HTMLInputElement | null;
    if (partyEl) partyEl.value = '';
    if (emailEl) emailEl.value = '';
    if (regEl) regEl.value = 'false';
    hideUserSuggestions('tx');
    renderEmailLookupStatus(document.getElementById('tx-party-status'), 'hidden');
  }

  function applySelectedUser(mode: 'tx' | 'observer', name: string, email: string, isRegistered: boolean) {
    const isTx = mode === 'tx';
    const localPart = String(email || '').replace(/@gmail\.com$/i, '');
    const emailEl = document.getElementById(isTx ? 'tx-party-email' : 'obs-contact') as HTMLInputElement | null;
    const nameEl = document.getElementById(isTx ? 'tx-party' : 'obs-name') as HTMLInputElement | null;
    const regEl = document.getElementById(isTx ? 'tx-party-registered' : 'obs-registered') as HTMLInputElement | null;
    if (emailEl) emailEl.value = localPart;
    if (nameEl) nameEl.value = name;
    if (regEl) regEl.value = isRegistered ? 'true' : 'false';
    if (isTx) resolvedTxParty = { name, email: String(email).trim().toLowerCase(), isRegistered: Boolean(isRegistered) };
    renderEmailLookupStatus(
      document.getElementById(isTx ? 'tx-party-status' : 'obs-user-status'),
      isRegistered ? 'registered' : 'unregistered',
      isRegistered ? name : (name && name !== email ? `${name} • ${email}` : email),
    );
  }

  function formatTxModes(t: any): string {
    if (Array.isArray(t?.payments) && t.payments.length > 0) {
      const withAmt = t.payments.filter((p: any) => Number(p.amount) > 0);
      const hasDates = withAmt.some((p: any) => Boolean(p.date));
      if (withAmt.length > 1 || hasDates) {
        return withAmt.map((p: any) => p.date
          ? `${p.mode} (${formatBillDate(p.date)}, ${formatINR(p.amount)})`
          : `${p.mode} (${formatINR(p.amount)})`
        ).join(', ');
      }
    }
    if (Array.isArray(t?.modes) && t.modes.length > 0) return t.modes.join(', ');
    return t?.mode || 'Cash';
  }
  /** Mode names only — avoids repeating dates/amounts already shown in entry rows. */
  function formatTxModeShort(t: any): string {
    const modes: string[] = [];
    const add = (m: any) => {
      const s = String(m || '').trim();
      if (s && !modes.includes(s)) modes.push(s);
    };
    if (Array.isArray(t?.payments)) {
      t.payments.forEach((p: any) => { if (Number(p?.amount) > 0) add(p?.mode); });
    }
    if (!modes.length && Array.isArray(t?.modes)) t.modes.forEach(add);
    if (!modes.length) add(t?.mode);
    return modes.join(', ');
  }
  function renderTxDatedPayments() {
    const container = document.getElementById('tx-dated-payments');
    if (!container) return;
    if (!txDatedPayments.length) {
      txDatedPayments = [{ date: (document.getElementById('tx-date') as HTMLInputElement | null)?.value || todayISO(), time: cleanTime((document.getElementById('tx-time') as HTMLInputElement | null)?.value) || nowTimeHHMM(), mode: 'Cash', amount: 0 }];
    }
    const countEl = document.getElementById('tx-dated-payments-count');
    if (countEl) countEl.textContent = String(txDatedPayments.length);
    const showRemove = txDatedPayments.length > 1;
    container.className = 'space-y-2.5';
    container.innerHTML = txDatedPayments.map((p, idx) => `
      <div class="pm-card !rounded-2xl overflow-hidden">
        <div class="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-7 h-7 rounded-xl pm-soft-card flex items-center justify-center shrink-0">
              <svg class="w-3.5 h-3.5 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></svg>
            </span>
            <div class="min-w-0">
              <p class="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 leading-tight">Payment ${idx + 1}</p>
              <p id="tx-pay-sub-${idx}" class="text-[9px] font-semibold text-slate-400 leading-tight mt-0.5">${escapeHtml(formatBillDateTime(p.date, p.time))}</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span id="tx-pay-badge-${idx}" class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">${escapeHtml(p.mode)}</span>
            ${showRemove ? `<button type="button" onclick="removeTxPaymentDateRow(${idx})" aria-label="Remove payment" class="w-7 h-7 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-sm leading-none shrink-0 transition cursor-pointer">&times;</button>` : ''}
          </div>
        </div>
        <div class="p-3 grid grid-cols-2 gap-2.5">
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="tx-pay-date-${idx}">Date</label>
            <input id="tx-pay-date-${idx}" type="date" value="${escapeHtml(p.date)}" onchange="updateTxPaymentDateRow(${idx}, 'date', this.value)" aria-label="Payment date" required class="pm-field !px-2 !py-1.5 !text-[11px] min-w-0" />
          </div>
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="tx-pay-time-${idx}">Time</label>
            <input id="tx-pay-time-${idx}" type="time" value="${escapeHtml(p.time)}" onchange="updateTxPaymentDateRow(${idx}, 'time', this.value)" aria-label="Payment time" required class="pm-field !px-2 !py-1.5 !text-[11px] min-w-0" />
          </div>
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="tx-pay-mode-${idx}">Mode</label>
            <select id="tx-pay-mode-${idx}" onchange="updateTxPaymentDateRow(${idx}, 'mode', this.value)" aria-label="Payment mode" class="pm-field !px-2 !py-1.5 !text-[11px] !font-extrabold">
              ${PAYMENT_MODE_OPTIONS.map(m => `<option value="${escapeHtml(m)}" ${p.mode === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
            </select>
          </div>
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="tx-pay-amount-${idx}">Amount</label>
            <div class="relative">
              <span class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold pm-accent-text">₹</span>
              <input id="tx-pay-amount-${idx}" type="number" step="0.01" min="0" value="${p.amount > 0 ? p.amount : ''}" oninput="updateTxPaymentDateRow(${idx}, 'amount', this.value)" placeholder="0" aria-label="Payment amount" class="pm-field !pl-6 !px-2 !py-1.5 !text-xs !font-extrabold !text-right" />
            </div>
          </div>
        </div>
      </div>`).join('');
  }
  function addTxPaymentDateRow() {
    const defaultDate = (document.getElementById('tx-date') as HTMLInputElement | null)?.value || todayISO();
    const defaultTime = cleanTime((document.getElementById('tx-time') as HTMLInputElement | null)?.value) || nowTimeHHMM();
    const defaultMode = txDatedPayments[txDatedPayments.length - 1]?.mode || 'Cash';
    const itemsTotal = getTxItemsTotal();
    const netTarget = itemsTotal > 0 ? Math.max(0, Math.round((itemsTotal - getTxDiscount(itemsTotal).amount) * 100) / 100) : 0;
    const rem = itemsTotal > 0 ? Math.max(0, Math.round((netTarget - getTxDatedPaymentsTotal()) * 100) / 100) : 0;
    txDatedPayments.push({ date: defaultDate, time: defaultTime, mode: defaultMode, amount: rem });
    renderTxDatedPayments();
    syncTxAmount();
  }
  function addRemainingTxPaymentDate() {
    const itemsTotal = getTxItemsTotal();
    const netTarget = Math.max(0, Math.round((itemsTotal - getTxDiscount(itemsTotal).amount) * 100) / 100);
    const rem = Math.max(0, Math.round((netTarget - getTxDatedPaymentsTotal()) * 100) / 100);
    if (rem <= 0) return;
    txDatedPayments.push({ date: todayISO(), time: nowTimeHHMM(), mode: txDatedPayments[txDatedPayments.length - 1]?.mode || 'Cash', amount: rem });
    renderTxDatedPayments();
    syncTxAmount();
  }
  function updateTxPaymentDateRow(idx: number, field: 'date' | 'time' | 'mode' | 'amount', val: string) {
    const row = txDatedPayments[idx];
    if (!row) return;
    if (field === 'amount') row.amount = Math.max(0, parseFloat(val) || 0);
    else if (field === 'date') row.date = val;
    else if (field === 'time') row.time = cleanTime(val) || nowTimeHHMM();
    else row.mode = PAYMENT_MODE_OPTIONS.includes(val) ? val : 'Cash';
    if (field === 'mode') {
      const badgeEl = document.getElementById(`tx-pay-badge-${idx}`);
      if (badgeEl) badgeEl.textContent = row.mode;
    } else if (field === 'date' || field === 'time') {
      const subEl = document.getElementById(`tx-pay-sub-${idx}`);
      if (subEl) subEl.textContent = formatBillDateTime(row.date, row.time);
    }
    syncTxAmount();
  }
  function removeTxPaymentDateRow(idx: number) {
    if (txDatedPayments.length <= 1) return;
    txDatedPayments.splice(idx, 1);
    renderTxDatedPayments();
    syncTxAmount();
  }
  function renderTxModes() {
    const wrap = document.getElementById('tx-modes-wrap');
    if (wrap) {
      const jsArg = (s: string) => escapeHtml(JSON.stringify(s));
      wrap.innerHTML = PAYMENT_MODE_OPTIONS.map(m => {
        const active = txModes.includes(m);
        return `<button type="button" onclick="toggleTxMode(${jsArg(m)})" class="px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer border ${active ? 'bg-emerald-600 border-emerald-600 text-white shadow-sm' : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400'}">${escapeHtml(m)}</button>`;
      }).join('');
    }
    const splits = document.getElementById('tx-payment-splits');
    if (!splits) return;
    if (txModes.length <= 1) {
      splits.classList.add('hidden');
      splits.innerHTML = '';
      return;
    }
    splits.classList.remove('hidden');
    const jsArg = (s: string) => escapeHtml(JSON.stringify(s));
    splits.innerHTML = `
      <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Split Amounts (Optional)</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        ${txModes.map(m => `
          <div class="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <span class="text-xs font-bold text-slate-600 dark:text-slate-300 w-16 shrink-0 break-words">${escapeHtml(m)}</span>
            <input type="number" step="0.01" min="0" value="${txModeAmounts[m] > 0 ? txModeAmounts[m] : ''}" oninput="updateTxModeAmount(${jsArg(m)}, this.value)" placeholder="₹0.00" class="flex-1 min-w-0 px-2 py-1 text-xs font-bold text-right rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>`).join('')}
      </div>`;
  }
  function toggleTxMode(mode: string) {
    const idx = txModes.indexOf(mode);
    if (idx >= 0) {
      if (txModes.length === 1) { showToast('Keep at least one payment mode'); return; }
      txModes.splice(idx, 1);
      delete txModeAmounts[mode];
    } else {
      txModes.push(mode);
    }
    renderTxModes();
    syncTxAmount();
  }
  function updateTxModeAmount(mode: string, val: string) {
    const amt = parseFloat(val);
    if (amt > 0) txModeAmounts[mode] = amt;
    else delete txModeAmounts[mode];
    syncTxAmount();
  }

  let txEntryKind: 'product' | 'service' | 'cash' = 'product';
  let ledgerKindFilter: 'all' | 'product' | 'service' | 'cash' = 'all';
  const CASH_PURPOSES: Record<'in' | 'out', string[]> = {
    in: ['Udhaar Given', 'Due Paid', 'Advance Paid', 'Loan Given'],
    out: ['Payment Collected', 'Udhaar Taken', 'Advance Received', 'Refund Received'],
  };
  function getTxEntryKind(tx: any): 'product' | 'service' | 'cash' {
    if (tx?.entryKind === 'product' || tx?.entryKind === 'service' || tx?.entryKind === 'cash') return tx.entryKind;
    if (tx?.isGaveGot || tx?.isDueSettlement) return 'cash';
    const items = Array.isArray(tx?.items) ? tx.items : [];
    if (!items.length && !tx?.itemName) return 'cash';
    if (items.length > 0 && items.every((it: any) => {
      const p = (state.products as ProductRecord[]).find((x) => x.id === it?.itemId);
      return p?.sourceType === 'service';
    })) return 'service';
    return 'product';
  }
  function setLedgerKindFilter(kind: 'all' | 'product' | 'service' | 'cash') {
    ledgerKindFilter = kind;
    const map: Array<[string, string]> = [
      ['ledger-kind-all', 'all'],
      ['ledger-kind-product', 'product'],
      ['ledger-kind-service', 'service'],
      ['ledger-kind-cash', 'cash'],
    ];
    map.forEach(([id, k]) => {
      const el = document.getElementById(id);
      if (!el) return;
      const active = ledgerKindFilter === k;
      el.className = `px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 transition cursor-pointer ${
        active
          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
      }`;
    });
    renderLedger();
  }
  function renderTxCashPurposeChips() {
    const el = document.getElementById('tx-cash-purpose-chips');
    if (!el) return;
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    const chips = CASH_PURPOSES[isIn ? 'in' : 'out'];
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    el.innerHTML = chips.map((c) =>
      `<button type="button" onclick="setTxCashPurpose(${jsArg(c)})" class="px-2.5 py-1 rounded-full text-[10px] font-bold border transition cursor-pointer ${isIn ? 'border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300' : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'}">${escapeHtml(c)}</button>`,
    ).join('');
  }
  function setTxCashPurpose(note: string) {
    const el = document.getElementById('tx-notes') as HTMLInputElement | null;
    if (el) el.value = note;
  }
  function syncTxKindButtons() {
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    const activeTextCls = isIn ? 'text-rose-600' : 'text-emerald-600';
    const offersProd = bizOffersProducts();
    const offersSvc = bizOffersServices();
    const directOn = userDirectTxEnabled();
    const prodBtn = document.getElementById('tx-kind-product');
    const svcBtn = document.getElementById('tx-kind-service');
    const cashBtn = document.getElementById('tx-kind-cash');
    const row = prodBtn?.parentElement;
    if (prodBtn) prodBtn.classList.toggle('hidden', !offersProd);
    if (svcBtn) svcBtn.classList.toggle('hidden', !offersSvc);
    if (cashBtn) cashBtn.classList.toggle('hidden', !directOn);
    const visibleCount = (offersProd ? 1 : 0) + (offersSvc ? 1 : 0) + (directOn ? 1 : 0);
    if (row) {
      row.className = `${visibleCount <= 1 ? 'hidden ' : ''}mt-3 grid ${visibleCount === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 rounded-xl bg-black/15 border border-white/20 backdrop-blur-sm`;
    }
    const btns: Array<[HTMLElement | null, 'product' | 'service' | 'cash']> = [
      [prodBtn, 'product'],
      [svcBtn, 'service'],
      [cashBtn, 'cash'],
    ];
    btns.forEach(([btn, k]) => {
      if (!btn) return;
      const hidden = (k === 'product' && !offersProd) || (k === 'service' && !offersSvc) || (k === 'cash' && !directOn);
      const active = txEntryKind === k;
      btn.className = `${hidden ? 'hidden ' : ''}py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
        active
          ? `bg-white ${activeTextCls} shadow-sm`
          : 'text-white/85 hover:text-white hover:bg-white/10'
      }`;
    });
  }
  function setTxEntryKind(kind: 'product' | 'service' | 'cash') {
    txEntryKind = kind === 'service' ? 'service' : kind === 'cash' ? 'cash' : 'product';
    const kindInput = document.getElementById('tx-entry-kind') as HTMLInputElement | null;
    if (kindInput) kindInput.value = txEntryKind;
    if (txEntryKind === 'cash') {
      txItems = [];
      renderTxItems();
      if (txStep === 2) txStep = 3;
    }
    syncTxKindButtons();
    renderTxCashPurposeChips();
    renderTxStep();
    syncTxAmount();
  }

  function renderTxStep() {
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    const isCash = txEntryKind === 'cash';
    const isService = txEntryKind === 'service';
    const totalSteps = isCash ? 2 : 3;
    const displayStep = isCash && txStep === 3 ? 2 : txStep;
    const kindLabel = isCash ? 'Personal Udhaar' : isService ? 'Service' : 'Product';
    const stepLabels = isCash
      ? ['Choose counterparty', 'Confirm payment']
      : ['Choose counterparty', isService ? 'Select services' : 'Select products', 'Confirm payment'];
    const eyebrowEl = document.getElementById('tx-modal-eyebrow');
    if (eyebrowEl) eyebrowEl.textContent = `${isIn ? 'Input' : 'Output'} • ${kindLabel}`;
    const titleEl = document.getElementById('tx-modal-title');
    if (titleEl) titleEl.textContent = isIn ? 'Add Input' : 'Add Output';
    const subEl = document.getElementById('tx-modal-subtitle');
    if (subEl) subEl.textContent = `Step ${displayStep} of ${totalSteps} • ${stepLabels[displayStep - 1] || ''}`;

    const pillsRow = document.getElementById('tx-step-pills-row');
    if (pillsRow) pillsRow.className = `mt-2.5 grid ${isCash ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5`;
    const pill2 = document.getElementById('tx-step-pill-2');
    if (pill2) {
      pill2.classList.toggle('hidden', isCash);
      pill2.style.display = isCash ? 'none' : '';
      pill2.setAttribute('aria-hidden', String(isCash));
    }
    const pill2Label = document.getElementById('tx-step-pill-2-label');
    if (pill2Label) pill2Label.textContent = isService ? 'Services' : 'Products';
    const pill3Num = document.getElementById('tx-step-pill-3-num');
    if (pill3Num) pill3Num.textContent = isCash ? '2' : '3';
    const amtHint = document.getElementById('tx-amount-hint');
    if (amtHint && txItems.length === 0) {
      amtHint.textContent = isCash
        ? 'Enter amount in Payment 1 below'
        : `Enter amount in Payment 1 below (or add ${isService ? 'services' : 'products'} in Step 2)`;
    }

    const step2Kicker = document.getElementById('tx-step-2-kicker');
    if (step2Kicker) step2Kicker.textContent = isService ? 'Step 02 • Services' : 'Step 02 • Products';
    const step2Title = document.getElementById('tx-step-2-title');
    if (step2Title) step2Title.textContent = isService ? 'Select Services' : 'Select Products';
    const addItemLabel = document.getElementById('tx-add-item-btn-label');
    if (addItemLabel) addItemLabel.textContent = isService ? 'Add Service' : 'Add Product';
    const step3Kicker = document.getElementById('tx-step-3-kicker');
    if (step3Kicker) step3Kicker.textContent = isCash ? 'Step 02 • Payment' : 'Step 03 • Settlement';
    document.getElementById('tx-cash-purpose-wrap')?.classList.toggle('hidden', !isCash);

    for (let i = 1; i <= 3; i++) {
      document.getElementById(`tx-step-${i}`)?.classList.toggle('hidden', i !== txStep);
      const pill = document.getElementById(`tx-step-pill-${i}`);
      if (pill) {
        pill.setAttribute('data-active', i === txStep ? 'true' : 'false');
        pill.setAttribute('data-done', i < txStep ? 'true' : 'false');
      }
    }
    const fillEl = document.getElementById('tx-step-fill');
    if (fillEl) fillEl.style.width = `${(displayStep / totalSteps) * 100}%`;
    const backBtn = document.getElementById('tx-back-btn');
    const nextBtn = document.getElementById('tx-next-btn');
    const submitBtn = document.getElementById('tx-submit-btn') as HTMLButtonElement | null;
    if (backBtn) backBtn.classList.toggle('hidden', txStep === 1);
    if (nextBtn) {
      nextBtn.classList.toggle('hidden', txStep === 3);
      const label = txStep === 1 ? (isCash ? 'Continue to Payment' : isService ? 'Continue to Services' : 'Continue to Products') : 'Continue to Payment';
      nextBtn.innerHTML = `<span>${label}</span><svg class="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M5 12h14m-7-7 7 7-7 7" /></svg>`;
    }
    if (submitBtn) {
      submitBtn.classList.toggle('hidden', txStep !== 3);
      if (!txSubmitting) {
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-70', 'cursor-not-allowed');
      }
      submitBtn.innerHTML = txSubmitting
        ? `<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg><span>Saving...</span>`
        : `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg><span>Save ${isIn ? 'Input' : 'Output'}</span>`;
    }
    const summaryEl = document.getElementById('tx-party-summary');
    if (summaryEl) {
      const partyName = (document.getElementById('tx-party') as HTMLInputElement | null)?.value?.trim() || resolvedTxParty?.name || '';
      const partyEmail = (document.getElementById('tx-party-email') as HTMLInputElement | null)?.value?.trim() || resolvedTxParty?.email || '';
      const showSummary = txStep > 1 && Boolean(partyName || partyEmail);
      summaryEl.classList.toggle('hidden', !showSummary);
      if (showSummary) {
        const displayName = partyName || partyEmail;
        const avatarEl = document.getElementById('tx-party-summary-avatar');
        const nameEl = document.getElementById('tx-party-summary-name');
        const emailEl = document.getElementById('tx-party-summary-email');
        if (avatarEl) avatarEl.textContent = displayName.charAt(0).toUpperCase();
        if (nameEl) nameEl.textContent = displayName;
        if (emailEl) emailEl.textContent = partyEmail && partyEmail !== displayName ? partyEmail : '';
      }
    }
    if (txStep === 3) {
      syncTxAmount();
      if (txItems.length === 0 && getTxDatedPaymentsTotal() <= 0) {
        setTimeout(() => (document.getElementById('tx-pay-amount-0') as HTMLInputElement | null)?.focus(), 40);
      }
    }
  }
  function renderTxPartyQuick() {
    const wrap = document.getElementById('tx-party-quick-wrap');
    const list = document.getElementById('tx-party-quick');
    if (!wrap || !list) return;
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    const wantedKind = isIn ? 'suppliers' : 'customers';
    const self = getSelfEmail();
    const seen = new Set<string>();
    const picks: Array<{ name: string; email: string; isRegistered: boolean }> = [];
    const regMap = getRegisteredUserMap();
    (Array.isArray(state.parties) ? state.parties : [])
      .filter((p: any) => p?.kind === wantedKind && isValidEmail(p?.email) && !isSelfEmail(p.email))
      .forEach((p: any) => {
        const e = String(p.email).trim().toLowerCase();
        if (seen.has(e)) return;
        seen.add(e);
        const hit = regMap.get(e);
        picks.push({ name: String(p.name || hit?.name || nameFromEmail(e)), email: e, isRegistered: Boolean(hit) });
      });
    regMap.forEach((u, email) => {
      if (picks.length >= 8 || !email || email === self || seen.has(email)) return;
      seen.add(email);
      picks.push({ name: u.name, email, isRegistered: true });
    });
    const chosen = picks.slice(0, 8);
    wrap.classList.toggle('hidden', chosen.length === 0);
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    list.innerHTML = chosen.map(u => `
      <button type="button" onclick="selectUserSuggestion('tx', ${jsArg(u.name)}, ${jsArg(u.email)}, ${u.isRegistered ? 'true' : 'false'})" class="pm-card pm-card-hover !rounded-full !px-3 !py-1.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
        <span class="w-5 h-5 rounded-full ${u.isRegistered ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'} text-[10px] font-extrabold flex items-center justify-center shrink-0">${escapeHtml((u.name || u.email).charAt(0).toUpperCase())}</span>
        <span class="max-w-[120px] truncate">${escapeHtml(u.name)}</span>
      </button>`).join('');
  }
  async function goTxStep(target: number) {
    const next = Math.max(1, Math.min(3, Number(target) || 1));
    if (next > txStep && txStep === 1) {
      const parsed = parseGmailLocalPart((document.getElementById('tx-party-email') as HTMLInputElement | null)?.value || '');
      let party = resolvedTxParty;
      if (!party || !parsed.ok || party.email !== parsed.email) {
        const res = await resolveUserEmailField({
          emailInputId: 'tx-party-email',
          nameInputId: 'tx-party',
          registeredInputId: 'tx-party-registered',
          statusId: 'tx-party-status',
          excludeSelf: true,
        });
        if (!res.ok || !res.name || !res.email) {
          if (res.error) showToast(res.error, 'error');
          (document.getElementById('tx-party-email') as HTMLInputElement | null)?.focus();
          return;
        }
        party = { name: res.name, email: res.email, isRegistered: Boolean(res.isRegistered) };
        resolvedTxParty = party;
      }
    }
    txStep = next;
    renderTxStep();
  }
  function nextTxStep() {
    if (txStep === 1 && txEntryKind === 'cash') { void goTxStep(3); return; }
    void goTxStep(txStep + 1);
  }
  function prevTxStep() {
    if (txStep === 3 && txEntryKind === 'cash') { void goTxStep(1); return; }
    void goTxStep(txStep - 1);
  }
  function setTxModalType(nextType: 'in' | 'out') {
    const modalType: 'in' | 'out' = (!state.hasBusiness && nextType === 'out') ? 'in' : nextType;
    const typeEl = document.getElementById('tx-type') as HTMLInputElement | null;
    if (typeEl) typeEl.value = modalType;
    const isIn = modalType === 'in';
    const partyLabel = document.getElementById('tx-party-label');
    if (partyLabel) partyLabel.textContent = isIn ? 'Party / Input From' : 'Party / Output To';
    document.getElementById('tx-modal')?.setAttribute('data-tx-mode', modalType);
    renderTxPartyQuick();
    syncTxKindButtons();
    renderTxCashPurposeChips();
    renderTxStep();
  }
  function openActiveLedgerModal(forceType?: 'in' | 'out') {
    const modalType: 'in' | 'out' = forceType || (ledgerTab === 'out' ? 'out' : 'in');
    txStep = 1;
    resolvedTxParty = null;
    txSubmitting = false;
    const txSubmitBtn = document.getElementById('tx-submit-btn') as HTMLButtonElement | null;
    if (txSubmitBtn) { txSubmitBtn.disabled = false; txSubmitBtn.classList.remove('opacity-70', 'cursor-not-allowed'); }
    setTxModalType(modalType);
    (document.getElementById('tx-amount') as HTMLInputElement).value = '';
    const txDateEl = document.getElementById('tx-date') as HTMLInputElement;
    txDateEl.max = todayISO();
    txDateEl.value = selectedLedgerDate || todayISO();
    const txTimeEl = document.getElementById('tx-time') as HTMLInputElement | null;
    if (txTimeEl) txTimeEl.value = nowTimeHHMM();
    (document.getElementById('tx-notes') as HTMLInputElement).value = '';
    const discValEl = document.getElementById('tx-discount-value') as HTMLInputElement | null;
    if (discValEl) discValEl.value = '';
    setTxDiscountType('flat');
    clearSelectedTxParty();
    refreshRegisteredProfiles();
    txItems = [];
    setTxEntryKind(bizOffersProducts() ? 'product' : bizOffersServices() ? 'service' : 'cash');
    txModes = ['Cash'];
    txModeAmounts = {};
    txDatedPayments = [{ date: selectedLedgerDate || todayISO(), time: nowTimeHHMM(), mode: 'Cash', amount: 0 }];
    renderTxItems();
    renderTxDatedPayments();
    syncTxAmount();
    openModal('tx-modal');
    setTimeout(() => (document.getElementById('tx-party-email') as HTMLInputElement | null)?.focus(), 50);
  }
  let txSubmitting = false;
  async function submitTx(e) {
    e.preventDefault();
    if (txSubmitting) return;
    const type = (document.getElementById('tx-type') as HTMLInputElement).value === 'out' ? 'out' : 'in';
    const validItems = txItems.filter(it => (it.itemId || it.isNew) && it.itemName && Number(it.qty) > 0).map(it => ({ ...it, qty: Number(it.qty), price: Math.max(0, Number(it.price) || 0) }));
    if (txItems.length > 0 && validItems.length !== txItems.length) {
      showToast('Enter a valid quantity (> 0) for all selected items or remove invalid rows', 'error');
      return;
    }
    if (type === 'in') {
      const blockedSelfMade = validItems.find((it) => {
        const matched = findMatchingProduct(state.products, {
          id: it.itemId,
          barcode: it.barcode,
          sku: it.sku,
          name: it.itemName,
          sourceType: it.sourceType,
          manufacturer: it.manufacturer,
          packagingType: it.packagingType,
          baseUnit: it.baseUnit || it.unit,
          packSize: it.packSize,
          packUnit: it.packUnit,
        });
        return matched?.sourceType === 'self_made' || it.sourceType === 'self_made';
      });
      if (blockedSelfMade) {
        showToast(`"${blockedSelfMade.itemName}" is Self-Made. Add stock using + Produce in Stock, not Input/Purchase.`, 'error');
        return;
      }
    }
    const itemsTotal = validItems.reduce((s, it) => s + (Number(it.price || 0) * Number(it.qty || 0)), 0);
    const datedMode = txDatedPayments.length > 0;
    const datedValid = datedMode
      ? txDatedPayments.filter(p => Number(p.amount) > 0 && p.date).sort((a, b) => dateTimeKey(a.date, a.time).localeCompare(dateTimeKey(b.date, b.time)))
      : [];
    if (datedMode && itemsTotal <= 0 && datedValid.length === 0) {
      showToast('Add stock item(s) or enter a payment amount (> 0)', 'error');
      return;
    }
    const datedTotal = datedValid.reduce((s, p) => s + Number(p.amount || 0), 0);
    const splitsTotal = getTxSplitsTotal();
    const subtotal = Math.round((itemsTotal > 0 ? itemsTotal : (datedMode ? datedTotal : splitsTotal)) * 100) / 100;
    if (subtotal <= 0) {
      showToast('Add stock item(s) or payment amount(s) to calculate Amount', 'error');
      return;
    }
    const disc = getTxDiscount(subtotal);
    if (disc.overLimit) {
      showToast(disc.type === 'percent' ? 'Discount cannot exceed 100%' : `Discount cannot exceed subtotal (${formatINR(subtotal)})`, 'error');
      return;
    }
    const amount = Math.max(0, Math.round((subtotal - disc.amount) * 100) / 100);
    if (amount <= 0) {
      showToast('Final amount after discount must be greater than 0', 'error');
      return;
    }
    if (datedMode && itemsTotal > 0 && datedTotal > amount + 0.009) {
      showToast(`Payments (${formatINR(datedTotal)}) exceed net total (${formatINR(amount)})`, 'error');
      return;
    }
    if (!datedMode && txModes.length > 1 && splitsTotal > 0 && itemsTotal > 0 && Math.abs(splitsTotal - amount) > 0.009) {
      showToast(`Split amounts (${formatINR(splitsTotal)}) must add up to net total (${formatINR(amount)})`, 'error');
      return;
    }
    const date = (document.getElementById('tx-date') as HTMLInputElement).value || todayISO();
    const time = cleanTime((document.getElementById('tx-time') as HTMLInputElement | null)?.value) || nowTimeHHMM();
    hideUserSuggestions('tx');
    const submitBtn = document.getElementById('tx-submit-btn') as HTMLButtonElement | null;
    txSubmitting = true;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.classList.add('opacity-70', 'cursor-not-allowed'); }
    try {
      let resolved: { ok: boolean; name?: string; email?: string; isRegistered?: boolean; error?: string };
      const parsedParty = parseGmailLocalPart((document.getElementById('tx-party-email') as HTMLInputElement | null)?.value || '');
      if (resolvedTxParty && parsedParty.ok && resolvedTxParty.email === parsedParty.email) {
        resolved = { ok: true, ...resolvedTxParty };
      } else {
        resolved = await resolveUserEmailField({
          emailInputId: 'tx-party-email',
          nameInputId: 'tx-party',
          registeredInputId: 'tx-party-registered',
          statusId: 'tx-party-status',
          excludeSelf: true,
        });
        if (resolved.ok && resolved.name && resolved.email) {
          resolvedTxParty = { name: resolved.name, email: resolved.email, isRegistered: Boolean(resolved.isRegistered) };
        }
      }
      if (!resolved.ok || !resolved.name || !resolved.email) {
        if (resolved.error) showToast(resolved.error, 'error');
        txSubmitting = false;
        if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('opacity-70', 'cursor-not-allowed'); }
        txStep = 1;
        renderTxStep();
        (document.getElementById('tx-party-email') as HTMLInputElement | null)?.focus();
        return;
      }
    const party = resolved.name;
    const partyEmail = resolved.email;
    const partyRegistered = Boolean(resolved.isRegistered);
    if (!partyRegistered) upsertContact(party, partyEmail);
    upsertParty(party && party !== partyEmail ? party : nameFromEmail(partyEmail), partyEmail, type === 'in' ? 'suppliers' : 'customers');
    const selectedModes = txModes.length ? [...txModes] : ['Cash'];
    const splitPayments = selectedModes
      .map(m => ({ mode: m, amount: Number(txModeAmounts[m]) || 0 }))
      .filter(p => p.amount > 0);
    const paidPayments = datedMode
      ? datedValid.map(p => ({ mode: p.mode, amount: Math.round(Number(p.amount) * 100) / 100, date: p.date, time: cleanTime(p.time) || time }))
      : ((selectedModes.length === 1 || splitsTotal <= 0)
          ? [{ mode: selectedModes[0], amount }]
          : splitPayments);
    const paidAmount = Math.round(paidPayments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;
    const creditAmount = itemsTotal > 0 ? Math.max(0, Math.round((amount - paidAmount) * 100) / 100) : 0;
    const payments = creditAmount > 0.009
      ? [...paidPayments, datedMode ? { mode: 'Credit', amount: creditAmount, date, time } : { mode: 'Credit', amount: creditAmount }]
      : paidPayments;
    const modes = Array.from(new Set(payments.map(p => p.mode)));
    const mode = modes.join(', ');
    const notes = (document.getElementById('tx-notes') as HTMLInputElement).value.trim();
    const txId = uid();
    let newProductsAdded = 0;
    let batchesCreated = 0;
    let shortfallItems = 0;
    const savedItems = validItems.map(it => {
      let p: ProductRecord | null = findMatchingProduct(state.products, {
        id: it.itemId,
        barcode: it.barcode,
        sku: it.sku,
        name: it.itemName,
        sourceType: it.sourceType,
        manufacturer: it.manufacturer,
        packagingType: it.packagingType,
        baseUnit: it.baseUnit || it.unit,
        packSize: it.packSize,
        packUnit: it.packUnit,
      });
      if (!p && it.isNew) {
        const category = String(it.category || state.categories[0] || 'General').trim() || 'General';
        if (!state.categories.some((c: string) => c.toLowerCase() === category.toLowerCase())) {
          state.categories.push(category);
        }
        const purchaseRate = type === 'in' ? it.price : Math.max(0, Number(it.purchaseRate) || 0);
        const sellingRate = Math.max(0, Number(it.sellingRate ?? it.price) || 0);
        p = normalizeProduct({
          id: uid(),
          name: String(it.itemName).trim(),
          sku: it.sku || '',
          barcode: it.barcode || '',
          sourceType: it.sourceType || 'local',
          manufacturer: it.manufacturer || '',
          packagingType: it.packagingType || 'loose',
          category,
          baseUnit: it.baseUnit || it.unit || 'pcs',
          packSize: it.packSize || 1,
          packUnit: it.packUnit ?? null,
          purchaseRate,
          sellingRate,
          mrp: it.mrp || 0,
          qty: 0,
          batches: [],
          rateHistory: sellingRate > 0 ? [{ price: sellingRate, purchaseRate, date }] : [],
          stockHistory: [],
        }, state.products);
        state.products.unshift(p);
        newProductsAdded += 1;
      }
      if (p) {
        if (type === 'in') {
          const batch = addProductBatch(p, {
            purchaseDate: date,
            expiryDate: it.expiryDate || '',
            supplierEmail: partyEmail,
            supplierName: party,
            sourceTxId: txId,
            purchaseRate: it.price,
            sellingRate: it.sellingRate !== undefined ? it.sellingRate : p.sellingRate,
            mrp: it.mrp,
            qty: it.qty,
            notes: `Purchase • ${party}${it.price > 0 ? ` @ ${formatINR(it.price)}` : ''}`,
          });
          batchesCreated += 1;
          return {
            itemId: p.id,
            batchId: batch.id,
            batchCode: batch.batchCode,
            itemName: p.name,
            unit: p.unit,
            price: it.price,
            purchaseRate: it.price,
            sellingRate: batch.sellingRate,
            qty: it.qty,
          };
        }
        const isService = p.sourceType === 'service';
        const sale = isService
          ? { allocations: [] as Array<{ batchId: string; batchCode: string; qty: number; purchaseRate: number; sellingRate: number }>, cogs: 0, profit: Math.round(it.price * it.qty * 100) / 100, shortfall: 0 }
          : applyBatchSale(p, it.qty, {
              date,
              party,
              txId,
              sellingRate: it.price,
            });
        if (!isService && sale.shortfall > 0.0005) shortfallItems += 1;

        // Optional ingredient/material deduction for self-made products & services
        const ingredientDeductions: Array<{
          productId: string;
          productName: string;
          unit: string;
          qty: number;
          cogs: number;
          batchAllocations: Array<{ batchId: string; batchCode: string; qty: number; purchaseRate: number; sellingRate: number }>;
        }> = [];
        let ingCogsTotal = 0;
        const shouldDeductIng =
          (p.sourceType === 'self_made' || p.sourceType === 'service') &&
          Array.isArray(p.ingredients) &&
          p.ingredients.length > 0 &&
          it.deductIngredients === true;
        if (shouldDeductIng) {
          for (const ing of p.ingredients!) {
            const ingProd: ProductRecord | undefined = (state.products as ProductRecord[]).find(
              (x) => x.id === ing.productId && x.id !== p!.id,
            );
            const deductQty = Math.round(Number(ing.qtyPerUnit || 0) * Number(it.qty || 0) * 1000) / 1000;
            if (!ingProd || deductQty <= 0.0005) continue;
            const ingSale = applyBatchSale(ingProd, deductQty, {
              date,
              party,
              txId,
              sellingRate: 0,
              note: `${isService ? 'Material' : 'Ingredient'} for ${p.name}${party ? ` • ${party}` : ''}`,
            });
            ingCogsTotal += ingSale.cogs;
            ingredientDeductions.push({
              productId: ingProd.id,
              productName: ingProd.name,
              unit: ingProd.unit || ing.unit || 'pcs',
              qty: deductQty,
              cogs: ingSale.cogs,
              batchAllocations: ingSale.allocations,
            });
          }
        }
        const effectiveCogs = sale.cogs > 0 ? sale.cogs : Math.round(ingCogsTotal * 100) / 100;
        const lineRevenue = Math.round(it.price * it.qty * 100) / 100;
        const effectiveProfit = sale.cogs > 0 ? sale.profit : Math.round((lineRevenue - effectiveCogs) * 100) / 100;
        return {
          itemId: p.id,
          batchId: sale.allocations[0]?.batchId || '',
          batchCode: sale.allocations.map(a => a.batchCode).join(', '),
          batchAllocations: sale.allocations,
          itemName: p.name,
          unit: p.unit,
          price: it.price,
          purchaseRate: it.qty > 0 ? Math.round((effectiveCogs / it.qty) * 100) / 100 : 0,
          sellingRate: it.price,
          cogs: effectiveCogs,
          profit: effectiveProfit,
          qty: it.qty,
          ...(ingredientDeductions.length ? { ingredientDeductions } : {}),
        };
      }
      return { itemId: it.itemId || '', itemName: it.itemName, unit: it.unit || 'pcs', price: it.price, qty: it.qty };
    });
    const first = savedItems[0];
    const tx = {
      id: txId,
      createdAt: new Date().toISOString(),
      type,
      entryKind: savedItems.length === 0 ? 'cash' : txEntryKind,
      ...(savedItems.length === 0 ? { isGaveGot: true, gaveGotKind: type === 'in' ? 'gave' : 'got' } : {}),
      amount,
      subtotal,
      paidAmount,
      creditAmount,
      ...(disc.amount > 0 ? { discount: { type: disc.type, value: disc.value, amount: disc.amount } } : {}),
      date,
      time,
      party,
      partyEmail,
      itemId: first ? first.itemId : '',
      itemName: savedItems.map(it => it.itemName).join(', '),
      itemQty: savedItems.reduce((s, it) => s + it.qty, 0),
      items: savedItems,
      mode,
      modes,
      payments,
      notes,
    };
    ensureBillRecord(tx, state);
    state.transactions.unshift(tx);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      selectedLedgerDate = date;
      selectedLedgerMonth = date.slice(0, 7);
    }
    txItems = [];
    setTxEntryKind(bizOffersProducts() ? 'product' : bizOffersServices() ? 'service' : 'cash');
    txModes = ['Cash'];
    txModeAmounts = {};
    txDatedPayments = [];
    resolvedTxParty = null;
    txStep = 1;
    saveState(); closeModal('tx-modal'); renderAll();
    const parts: string[] = ['Entry saved'];
    if (creditAmount > 0.009) parts.push(`${formatINR(creditAmount)} auto-credit`);
    if (newProductsAdded > 0) parts.push(`${newProductsAdded} new ${newProductsAdded === 1 ? 'item' : 'items'} created`);
    if (batchesCreated > 0) parts.push(`${batchesCreated} ${batchesCreated === 1 ? 'batch' : 'batches'} added`);
    if (shortfallItems > 0) parts.push(`${shortfallItems} low-stock shortfall`);
    showToast(parts.join(' • '));
    } finally {
      txSubmitting = false;
      if (submitBtn) { submitBtn.disabled = false; submitBtn.classList.remove('opacity-70', 'cursor-not-allowed'); }
    }
  }
  function openTxDetailModal(id) {
    const t = state.transactions.find(x => x.id === id); if (!t) return;
    currentDetailTxId = id;
    document.getElementById('txd-party').textContent = t.party;
    const badgeEl = document.getElementById('txd-type-badge');
    if (badgeEl) {
      badgeEl.textContent = t.isDueSettlement
        ? (getTxLedgerSign(t) > 0 ? 'Due Collected' : 'Due Paid')
        : (t.type === 'in' ? 'Purchase' : 'Sell');
      badgeEl.className = `text-[11px] font-semibold ${getTxLedgerSign(t) > 0 ? 'text-emerald-600' : 'text-rose-600'}`;
    }
    document.getElementById('txd-amount').textContent = formatINR(t.amount);
    const txdDate = document.getElementById('txd-date');
    if (txdDate) txdDate.textContent = formatEntryDateTime(t.date, t.time);
    document.getElementById('txd-mode').textContent = formatTxModes(t);
    const paymentsEl = document.getElementById('txd-payments-list');
    if (paymentsEl) {
      const rawPays = Array.isArray(t.payments)
        ? t.payments.filter((p: any) => Number(p?.amount) > 0).map((p: any) => ({
            date: String(p?.date || t.date || ''),
            time: cleanTime(p?.time) || getTxTime(t),
            mode: String(p?.mode || t.mode || 'Cash'),
            amount: Number(p?.amount || 0),
          }))
        : [];
      const pays = rawPays.length > 0
        ? rawPays
        : [{ date: String(t.date || ''), time: getTxTime(t), mode: String(t.mode || 'Cash'), amount: Number(t.amount || 0) }];
      paymentsEl.innerHTML = `<table class="w-full text-[11px]">
        <thead><tr class="text-[9px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200/60 dark:border-slate-700/60">
          <th class="py-1 pl-2.5 pr-2 text-left">Date</th>
          <th class="py-1 px-2 text-left">Mode</th>
          <th class="py-1 pl-2 pr-2.5 text-right">Amount</th>
        </tr></thead>
        <tbody>${pays.map((p: any) => `<tr class="border-t border-slate-100 dark:border-slate-800">
          <td class="py-1.5 pl-2.5 pr-2 whitespace-nowrap text-slate-600 dark:text-slate-300 font-medium">${p.date ? escapeHtml(formatBillDateTime(p.date, p.time)) : '—'}</td>
          <td class="py-1.5 px-2 font-bold text-slate-800 dark:text-slate-100">${escapeHtml(p.mode)}</td>
          <td class="py-1.5 pl-2 pr-2.5 text-right font-extrabold text-slate-900 dark:text-white whitespace-nowrap">${formatINR(p.amount)}</td>
        </tr>`).join('')}</tbody>
      </table>`;
    }
    const settlementInfo = t.isDueSettlement && Array.isArray(t.allocations)
      ? `Cleared ${t.allocations.length} ${t.allocations.length === 1 ? 'due' : 'dues'}`
      : '';
    document.getElementById('txd-particulars').textContent = formatTxParticulars(t) || settlementInfo || 'General Entry';
    document.getElementById('txd-notes').textContent = t.notes || '—';
    const repeatBtn = document.getElementById('txd-repeat-btn');
    if (repeatBtn) repeatBtn.classList.toggle('hidden', Boolean(t.isDueSettlement));
    openModal('tx-detail-modal');
  }
  function duplicateCurrentTx() {
    const t = state.transactions.find(x => x.id === currentDetailTxId);
    if (!t || t.isDueSettlement) {
      showToast('Only Purchase/Sell entries can be repeated');
      return;
    }
    const targetType: 'in' | 'out' = (!state.hasBusiness && t.type === 'out') ? 'in' : (t.type === 'out' ? 'out' : 'in');
    closeModal('tx-detail-modal');
    openActiveLedgerModal(targetType);
    if (t.partyEmail && isValidEmail(t.partyEmail)) {
      const isReg = getRegisteredUserMap().has(normalizePartyText(t.partyEmail));
      selectUserSuggestion('tx', t.party || t.partyEmail, t.partyEmail, isReg);
    }
    const copyDate = selectedLedgerDate || todayISO();
    if (Array.isArray(t.items) && t.items.length > 0) {
      txItems = t.items.map((it: any) => ({
        itemId: it.itemId || '',
        itemName: String(it.itemName || 'Item'),
        qty: Math.max(0.001, Number(it.qty) || 1),
        price: Math.max(0, Number(it.price) || 0),
        unit: String(it.unit || 'pcs'),
        ...(it.purchaseRate !== undefined ? { purchaseRate: Math.max(0, Number(it.purchaseRate) || 0) } : {}),
        ...(it.sellingRate !== undefined ? { sellingRate: Math.max(0, Number(it.sellingRate) || 0) } : {}),
      }));
      renderTxItems();
    } else if (Number(t.amount) > 0) {
      const rawPays = Array.isArray(t.payments)
        ? t.payments.filter((p: any) => Number(p?.amount) > 0 && p?.mode && p.mode !== 'Credit')
        : [];
      txDatedPayments = rawPays.length > 0
        ? rawPays.map((p: any) => ({
            date: copyDate,
            time: cleanTime(p?.time) || nowTimeHHMM(),
            mode: PAYMENT_MODE_OPTIONS.includes(String(p.mode)) ? String(p.mode) : 'Cash',
            amount: Math.round(Number(p.amount) * 100) / 100,
          }))
        : [{
            date: copyDate,
            time: nowTimeHHMM(),
            mode: PAYMENT_MODE_OPTIONS.includes(String(t.mode)) ? String(t.mode) : 'Cash',
            amount: Math.round(Number(t.amount) * 100) / 100,
          }];
      renderTxDatedPayments();
    }
    if (t.discount && Number(t.discount.value) > 0) {
      setTxDiscountType(t.discount.type === 'percent' ? 'percent' : 'flat');
      const discValEl = document.getElementById('tx-discount-value') as HTMLInputElement | null;
      if (discValEl) discValEl.value = String(t.discount.value);
    }
    const notesEl = document.getElementById('tx-notes') as HTMLInputElement | null;
    if (notesEl) notesEl.value = String(t.notes || '');
    syncTxAmount();
    showToast('Entry copied — review & save');
  }
  function deleteCurrentTx() {
    const t = state.transactions.find(x => x.id === currentDetailTxId);
    if (!t) return;
    const referencedBySettlement = state.transactions.some(
      (x: any) => Array.isArray(x?.allocations) && x.allocations.some((a: any) => a?.txId === t.id),
    );
    const referencedByBill = (Array.isArray(state.bills) ? state.bills : []).some(
      (b: any) => Array.isArray(b?.bill?.transactions) && b.bill.transactions.some((ln: any) => ln?.txId === t.id),
    );
    const warnings: string[] = [];
    if (referencedBySettlement) warnings.push('linked due settlement(s)');
    if (referencedByBill) warnings.push('saved combined bill(s)');
    const confirmMsg = warnings.length
      ? `Delete this entry? It is referenced by ${warnings.join(' and ')}. Stock & batch balances will be reversed.`
      : 'Delete this entry? Any associated stock/batch changes will be reversed.';
    if (!window.confirm(confirmMsg)) return;

    // Reverse stock & batch mutations linked to this transaction.
    const items = Array.isArray(t.items) ? t.items : [];
    items.forEach((it: any) => {
      const p: ProductRecord | undefined = state.products.find((x: ProductRecord) => x.id === it?.itemId);
      if (!p) return;
      if (t.type === 'in' && !t.isDueSettlement) {
        const batchIdx = (p.batches || []).findIndex(
          (b) => (it.batchId && b.id === it.batchId) || (b.sourceTxId && b.sourceTxId === t.id),
        );
        if (batchIdx >= 0) {
          p.batches.splice(batchIdx, 1);
        }
        p.stockHistory = (p.stockHistory || []).filter((h: any) => !(h.txId === t.id && (!it.batchId || h.batchId === it.batchId)));
      } else if (t.type === 'out' && !t.isDueSettlement) {
        const allocs = Array.isArray(it.batchAllocations) ? it.batchAllocations : [];
        allocs.forEach((a: any) => {
          const batch = (p.batches || []).find((b) => b.id === a?.batchId);
          if (batch) {
            batch.remainingQty = Math.round((Number(batch.remainingQty || 0) + Number(a.qty || 0)) * 1000) / 1000;
            if (batch.remainingQty > 0.0005 && batch.status === 'depleted') batch.status = 'active';
          }
        });
        p.stockHistory = (p.stockHistory || []).filter((h: any) => h.txId !== t.id);
        const ingDeductions = Array.isArray(it.ingredientDeductions) ? it.ingredientDeductions : [];
        ingDeductions.forEach((ded: any) => {
          const ingProd: ProductRecord | undefined = state.products.find((x: ProductRecord) => x.id === ded?.productId);
          if (!ingProd) return;
          const dAllocs = Array.isArray(ded.batchAllocations) ? ded.batchAllocations : [];
          dAllocs.forEach((a: any) => {
            const batch = (ingProd.batches || []).find((b) => b.id === a?.batchId);
            if (batch) {
              batch.remainingQty = Math.round((Number(batch.remainingQty || 0) + Number(a.qty || 0)) * 1000) / 1000;
              if (batch.remainingQty > 0.0005 && batch.status === 'depleted') batch.status = 'active';
            }
          });
          ingProd.stockHistory = (ingProd.stockHistory || []).filter((h: any) => h.txId !== t.id);
          recomputeProductAggregates(ingProd);
        });
      }
      recomputeProductAggregates(p);
    });

    state.transactions = state.transactions.filter(x => x.id !== currentDetailTxId);
    recalculateSettlements();
    saveState();
    closeModal('tx-detail-modal');
    renderAll();
    showToast('Entry deleted & stock reversed');
  }
  function showBillInModal(bill: BillSnapshot, billSig: string) {
    currentActiveBill = { bill, billSig };
    const fullUrl = getBillUrl(bill.billId);
    const verification = verifyBillSnapshot(bill, billSig);
    const { isMixed } = getBillTotals(bill);
    const isIn = bill.type === 'in';
    const titleEl = document.getElementById('bill-modal-title');
    const badgeEl = document.getElementById('bill-modal-type-badge');
    const printBtn = document.getElementById('bill-modal-print-btn');
    if (titleEl) {
      titleEl.textContent = isMixed
        ? 'Statement Bill'
        : isIn
          ? 'Purchase Bill'
          : 'Sales Invoice';
    }
    if (badgeEl) {
      badgeEl.textContent = isMixed ? 'Mixed' : isIn ? 'Purchase' : 'Sell';
      badgeEl.className = `px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider shrink-0 ${
        isMixed
          ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
          : isIn
            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
      }`;
    }
    if (printBtn) {
      printBtn.className = `flex-1 min-w-[100px] py-2.5 rounded-xl text-white text-xs font-bold shadow-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
        isMixed
          ? 'bg-slate-700 hover:bg-slate-800'
          : isIn
            ? 'bg-rose-600 hover:bg-rose-700'
            : 'bg-emerald-600 hover:bg-emerald-700'
      }`;
    }
    const area = document.getElementById('bill-print-area');
    if (area) {
      area.innerHTML = renderBillSheetHtml(bill, {
        verifyCode: verification.code,
        fullUrl,
      });
    }
    openModal('bill-modal');
    billQrCleanup?.();
    billQrCleanup = mountBillQr(document.getElementById('bill-qr'), fullUrl, 72);
  }
  function openBillForTx(id: string) {
    const t = state.transactions.find(x => x.id === id); if (!t) return;
    if (ensureBillRecord(t, state)) saveState();
    showBillInModal(t.bill, t.billSig);
  }
  function openBillFromDetail() {
    openBillForTx(currentDetailTxId);
  }
  function openSavedBill(billId: string) {
    const saved = (Array.isArray(state.bills) ? state.bills : []).find((b: any) => b?.billId === billId || b?.id === billId);
    if (!saved?.bill) { showToast('Bill not found', 'error'); return; }
    showBillInModal(saved.bill, saved.billSig);
  }
  function deleteSavedBill(billId: string) {
    if (!Array.isArray(state.bills)) return;
    if (!window.confirm('Delete this saved combined bill?')) return;
    state.bills = state.bills.filter((b: any) => b?.billId !== billId && b?.id !== billId);
    saveState();
    renderAll();
    showToast('Saved bill deleted');
  }
  function getMultiBillCandidates() {
    const fromEl = document.getElementById('mb-date-from') as HTMLInputElement | null;
    const toEl = document.getElementById('mb-date-to') as HTMLInputElement | null;
    const dateFrom = String(fromEl?.value || '').trim();
    const dateTo = String(toEl?.value || '').trim();
    const all = (Array.isArray(state.transactions) ? state.transactions : [])
      .filter((t: any) => !multiBillPartyKey || resolvePartyKey(t) === multiBillPartyKey)
      .filter((t: any) => {
        const d = String(t?.date || '');
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        return true;
      });
    all.sort((a: any, b: any) => {
      const da = String(a?.date || '');
      const db = String(b?.date || '');
      if (da !== db) return da.localeCompare(db);
      return String(a?.createdAt || '').localeCompare(String(b?.createdAt || ''));
    });
    return all;
  }
  function renderMultiBillList() {
    const listEl = document.getElementById('mb-tx-list');
    const countEl = document.getElementById('mb-count-label');
    const summaryEl = document.getElementById('mb-summary');
    const submitBtn = document.getElementById('mb-submit-btn') as HTMLButtonElement | null;
    if (!listEl) return;
    const candidates = getMultiBillCandidates();
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    if (!candidates.length) {
      listEl.innerHTML = `<div class="p-5 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-xs text-slate-400">No transactions match this filter.</div>`;
    } else {
      listEl.innerHTML = candidates.map((t: any) => {
        const checked = multiBillSelectedIds.has(String(t.id));
        const isIn = t.type === 'in';
        const isPlus = getTxLedgerSign(t) > 0;
        const title = formatTxParticulars(t) || (t.isDueSettlement ? (isPlus ? 'Due Collected' : 'Due Paid') : (isIn ? 'Purchase' : 'Sell'));
        return `
          <label class="flex items-start gap-2.5 p-2.5 rounded-xl border ${checked ? 'border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/25 dark:border-emerald-700' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'} hover:border-emerald-300 cursor-pointer transition">
            <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleMultiBillTx(${jsArg(t.id)})" class="mt-0.5 w-4 h-4 rounded accent-emerald-600 shrink-0" />
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-1.5 min-w-0">
                <span class="px-1.5 py-0.5 rounded-full text-[8px] font-extrabold shrink-0 ${isPlus ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'}">${t.isDueSettlement ? (isPlus ? 'COLLECTED' : 'PAID') : (isIn ? 'PURCHASE' : 'SELL')}</span>
                <span class="text-xs font-bold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(title)}</span>
              </span>
              <span class="block text-[10px] text-slate-500 dark:text-slate-400 break-words mt-0.5">${escapeHtml(formatBillDateTime(t.date, t.time))} • ${escapeHtml(formatTxModes(t))}${t.notes ? ` • ${escapeHtml(t.notes)}` : ''}</span>
            </span>
            <span class="text-xs font-extrabold whitespace-nowrap shrink-0 ${isPlus ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${isPlus ? '+' : '-'}${formatINR(t.amount)}</span>
          </label>`;
      }).join('');
    }
    const selected = candidates.filter((t: any) => multiBillSelectedIds.has(String(t.id)));
    const totalIn = selected.filter((t: any) => t.type === 'in').reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const totalOut = selected.filter((t: any) => t.type === 'out').reduce((s: number, t: any) => s + Number(t.amount || 0), 0);
    const net = totalOut - totalIn;
    const dates = selected.map((t: any) => String(t.date || '')).filter(Boolean).sort();
    const rangeText = dates.length > 1 && dates[0] !== dates[dates.length - 1]
      ? `${formatBillDate(dates[0])} – ${formatBillDate(dates[dates.length - 1])}`
      : (dates[0] ? formatBillDate(dates[0]) : '—');
    if (countEl) countEl.textContent = `${selected.length} ${selected.length === 1 ? 'transaction' : 'transactions'} selected`;
    if (submitBtn) submitBtn.disabled = selected.length === 0;
    if (summaryEl) {
      summaryEl.innerHTML = selected.length
        ? `<div class="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400"><span>Period</span><span class="font-bold text-slate-700 dark:text-slate-200">${escapeHtml(rangeText)}</span></div>
           ${totalIn > 0 ? `<div class="flex items-center justify-between gap-2"><span class="text-rose-700 dark:text-rose-400 font-semibold">Total Purchase</span><span class="font-bold text-rose-700 dark:text-rose-400">-${formatINR(totalIn)}</span></div>` : ''}
           ${totalOut > 0 ? `<div class="flex items-center justify-between gap-2"><span class="text-emerald-700 dark:text-emerald-400 font-semibold">Total Sell</span><span class="font-bold text-emerald-700 dark:text-emerald-400">+${formatINR(totalOut)}</span></div>` : ''}
           ${totalIn > 0 && totalOut > 0 ? `<div class="flex items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-700"><span class="font-extrabold">Net (${net >= 0 ? 'Sell' : 'Purchase'})</span><span class="font-extrabold text-sm">${net > 0 ? '+' : net < 0 ? '-' : ''}${formatINR(Math.abs(net))}</span></div>` : ''}`
        : `<p class="text-[11px] text-slate-400 text-center">Select entries to combine.</p>`;
    }
  }
  function openMultiBillModal(partyKey: string, preselectTxId?: string, displayName?: string, displayEmail?: string) {
    multiBillPartyKey = String(partyKey || '');
    const partyTxs = (Array.isArray(state.transactions) ? state.transactions : []).filter((t: any) => !multiBillPartyKey || resolvePartyKey(t) === multiBillPartyKey);
    multiBillPartyName = displayName || partyTxs[0]?.party || 'Party';
    multiBillPartyEmail = displayEmail || partyTxs.find((t: any) => t?.partyEmail)?.partyEmail || '';
    const subEl = document.getElementById('mb-party-subtitle');
    if (subEl) subEl.textContent = `${multiBillPartyName}${multiBillPartyEmail ? ` • ${multiBillPartyEmail}` : ''} • Select entries across any dates`;
    const fromEl = document.getElementById('mb-date-from') as HTMLInputElement | null;
    const toEl = document.getElementById('mb-date-to') as HTMLInputElement | null;
    const notesEl = document.getElementById('mb-notes') as HTMLInputElement | null;
    if (fromEl) fromEl.value = '';
    if (toEl) toEl.value = '';
    if (notesEl) notesEl.value = '';
    multiBillSelectedIds = preselectTxId
      ? new Set([String(preselectTxId)])
      : new Set(partyTxs.map((t: any) => String(t.id)));
    renderMultiBillList();
    openModal('multi-bill-modal');
  }
  function openMultiBillFromDetail() {
    const t = state.transactions.find((x: any) => x.id === currentDetailTxId);
    if (!t) return;
    closeModal('tx-detail-modal');
    openMultiBillModal(resolvePartyKey(t), String(t.id), String(t.party || ''), String(t.partyEmail || ''));
  }
  function toggleMultiBillTx(txId: string) {
    const id = String(txId || '');
    if (multiBillSelectedIds.has(id)) multiBillSelectedIds.delete(id);
    else multiBillSelectedIds.add(id);
    renderMultiBillList();
  }
  function setMultiBillSelectAll(checked: boolean) {
    const candidates = getMultiBillCandidates();
    if (checked) candidates.forEach((t: any) => multiBillSelectedIds.add(String(t.id)));
    else candidates.forEach((t: any) => multiBillSelectedIds.delete(String(t.id)));
    renderMultiBillList();
  }
  function onMultiBillDateFilterChange() {
    renderMultiBillList();
  }
  function submitMultiBill(e: any) {
    e.preventDefault();
    const selected = getMultiBillCandidates().filter((t: any) => multiBillSelectedIds.has(String(t.id)));
    if (!selected.length) {
      showToast('Select at least one transaction', 'error');
      return;
    }
    const notes = String((document.getElementById('mb-notes') as HTMLInputElement | null)?.value || '').trim();
    const record = createMultiBillRecord(selected, state, {
      partyKey: multiBillPartyKey,
      party: multiBillPartyName,
      partyEmail: multiBillPartyEmail,
      notes,
    });
    if (!Array.isArray(state.bills)) state.bills = [];
    state.bills.unshift(record);
    saveState();
    closeModal('multi-bill-modal');
    renderAll();
    showBillInModal(record.bill, record.billSig);
    showToast(`Combined bill created (${selected.length} ${selected.length === 1 ? 'entry' : 'entries'})`);
  }
  function openPublicBill() {
    if (currentActiveBill?.bill) {
      window.open(getBillUrl(currentActiveBill.bill.billId), '_blank', 'noopener,noreferrer');
      return;
    }
    const t = state.transactions.find(x => x.id === currentDetailTxId); if (!t) return;
    if (ensureBillRecord(t, state)) saveState();
    window.open(getBillUrl(getBillId(t)), '_blank', 'noopener,noreferrer');
  }
  function shareBill() {
    let bill: BillSnapshot | null = currentActiveBill?.bill || null;
    if (!bill) {
      const t = state.transactions.find(x => x.id === currentDetailTxId); if (!t) return;
      if (ensureBillRecord(t, state)) saveState();
      bill = t.bill;
    }
    if (!bill) return;
    const fullUrl = getBillUrl(bill.billId);
    const { grandTotal, isMixed, netBalance } = getBillTotals(bill);
    const docName = isMixed ? 'Statement' : (bill.type === 'in' ? 'Purchase Bill' : 'Sales Invoice');
    const amountStr = isMixed
      ? `${netBalance > 0 ? '+' : netBalance < 0 ? '-' : ''}${formatINR(grandTotal)}`
      : `${bill.type === 'in' ? '-' : '+'}${formatINR(grandTotal)}`;
    const bizName = String(bill.business?.name || 'Denapawna').trim();
    const partyLabel = isMixed ? 'Party' : (bill.type === 'in' ? 'Supplier' : 'Customer');
    // Put URL once (inside text) so WhatsApp/SMS/clipboard never duplicate the link.
    const text = [
      `*${bizName}*`,
      `${docName} #${getInvoiceNumber(bill)} • *${amountStr}*`,
      `${formatBillDateRange(bill)} • ${partyLabel}: ${bill.party}`,
      '',
      'View & verify bill:',
      fullUrl,
    ].join('\n');

    if (navigator.share) {
      navigator.share({ title: `${docName} #${getInvoiceNumber(bill)}`, text }).catch(() => {});
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast('Bill share message copied!'))
        .catch(() => showToast('Could not copy bill link', 'error'));
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('Bill share message copied!');
    }
  }

  function openItemPickerModal() {
    itemPickerCategory = 'All';
    (document.getElementById('item-picker-search') as HTMLInputElement).value = '';
    closeNewItemInPicker();
    renderItemPicker();
    openModal('item-picker-modal');
  }
  function syncManufacturerDatalist() {
    const dl = document.getElementById('manufacturer-datalist');
    if (!dl) return;
    dl.innerHTML = getAvailableManufacturers(state.products)
      .map(m => `<option value="${escapeHtml(m)}"></option>`).join('');
  }
  function setPickerNewSourceType(src: SourceType) {
    const next: SourceType = src === 'company' ? 'company' : 'local';
    const hidden = document.getElementById('ip-new-source-type') as HTMLInputElement | null;
    if (hidden) hidden.value = next;
    const localBtn = document.getElementById('ip-src-local');
    const compBtn = document.getElementById('ip-src-company');
    if (localBtn) localBtn.setAttribute('data-active', next === 'local' ? 'true' : 'false');
    if (compBtn) compBtn.setAttribute('data-active', next === 'company' ? 'true' : 'false');
    const mfgWrap = document.getElementById('ip-new-mfg-wrap');
    const mfgInput = document.getElementById('ip-new-manufacturer') as HTMLInputElement | null;
    if (mfgWrap) mfgWrap.classList.toggle('hidden', next !== 'company');
    if (mfgInput) mfgInput.required = next === 'company';
  }
  function syncPickerUnitLabels() {
    const pkg = (document.getElementById('ip-new-packaging-type') as HTMLInputElement | null)?.value === 'packaged' ? 'packaged' : 'loose';
    const baseUnit = String((document.getElementById('ip-new-unit') as HTMLSelectElement | null)?.value || 'pcs').trim() || 'pcs';
    const packUnit = String((document.getElementById('ip-new-pack-unit') as HTMLSelectElement | null)?.value || 'packet').trim() || 'packet';
    const activeUnit = pkg === 'packaged' ? packUnit : baseUnit;
    const setText = (id: string, text: string) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText('ip-new-unit-label', pkg === 'packaged' ? 'Size Unit' : 'Unit');
    setText('ip-new-pack-size-unit', baseUnit);
    setText('ip-new-pur-unit', activeUnit);
    setText('ip-new-sell-unit', activeUnit);
    setText('ip-new-qty-unit', activeUnit);
  }
  function setPickerNewPackagingType(pkg: PackagingType) {
    const next: PackagingType = pkg === 'packaged' ? 'packaged' : 'loose';
    const hidden = document.getElementById('ip-new-packaging-type') as HTMLInputElement | null;
    if (hidden) hidden.value = next;
    const looseBtn = document.getElementById('ip-pkg-loose');
    const pkgBtn = document.getElementById('ip-pkg-packaged');
    if (looseBtn) looseBtn.setAttribute('data-active', next === 'loose' ? 'true' : 'false');
    if (pkgBtn) pkgBtn.setAttribute('data-active', next === 'packaged' ? 'true' : 'false');
    document.getElementById('ip-new-packsize-wrap')?.classList.toggle('hidden', next !== 'packaged');
    document.getElementById('ip-new-packunit-wrap')?.classList.toggle('hidden', next !== 'packaged');
    syncPickerUnitLabels();
  }
  function openNewItemInPicker(prefillName = '') {
    const form = document.getElementById('item-picker-new-form');
    if (!form) return;
    syncManufacturerDatalist();
    const catSel = document.getElementById('ip-new-cat') as HTMLSelectElement | null;
    if (catSel) {
      const cats = state.categories.length ? state.categories : ['General'];
      catSel.innerHTML = cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
      if (itemPickerCategory !== 'All' && cats.includes(itemPickerCategory)) catSel.value = itemPickerCategory;
    }
    const nameEl = document.getElementById('ip-new-name') as HTMLInputElement | null;
    const searchVal = String((document.getElementById('item-picker-search') as HTMLInputElement | null)?.value || '').trim();
    if (nameEl) nameEl.value = prefillName || searchVal;
    const mfgEl = document.getElementById('ip-new-manufacturer') as HTMLInputElement | null;
    if (mfgEl) mfgEl.value = '';
    const packSizeEl = document.getElementById('ip-new-pack-size') as HTMLInputElement | null;
    if (packSizeEl) packSizeEl.value = '1';
    const purEl = document.getElementById('ip-new-purchase-price') as HTMLInputElement | null;
    if (purEl) purEl.value = '';
    const priceEl = document.getElementById('ip-new-price') as HTMLInputElement | null;
    if (priceEl) priceEl.value = '';
    const qtyEl = document.getElementById('ip-new-qty') as HTMLInputElement | null;
    if (qtyEl) qtyEl.value = '1';
    const expEl = document.getElementById('ip-new-expiry') as HTMLInputElement | null;
    if (expEl) expEl.value = '';
    const unitEl = document.getElementById('ip-new-unit') as HTMLSelectElement | null;
    if (unitEl) unitEl.value = 'pcs';
    const packUnitEl = document.getElementById('ip-new-pack-unit') as HTMLSelectElement | null;
    if (packUnitEl) packUnitEl.value = 'pouch';
    setPickerNewSourceType('local');
    setPickerNewPackagingType('loose');
    const hintEl = document.getElementById('ip-new-hint');
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    if (hintEl) {
      hintEl.textContent = isIn
        ? 'Creates a unique product + opening batch automatically when you save this Purchase.'
        : 'Creates a unique product in Stock (qty 0) when you save this Sell.';
    }
    form.classList.remove('hidden');
    setTimeout(() => (nameEl?.value ? purEl : nameEl)?.focus(), 40);
  }
  function closeNewItemInPicker() {
    document.getElementById('item-picker-new-form')?.classList.add('hidden');
  }
  function submitNewItemInPicker(e: Event) {
    e.preventDefault();
    const name = String((document.getElementById('ip-new-name') as HTMLInputElement | null)?.value || '').trim();
    const sourceType: SourceType = (document.getElementById('ip-new-source-type') as HTMLInputElement | null)?.value === 'company' ? 'company' : 'local';
    const manufacturer = sourceType === 'company'
      ? String((document.getElementById('ip-new-manufacturer') as HTMLInputElement | null)?.value || '').trim()
      : '';
    if (sourceType === 'company' && !manufacturer) {
      showToast('Enter manufacturing company / brand name', 'error');
      return;
    }
    const packagingType: PackagingType = (document.getElementById('ip-new-packaging-type') as HTMLInputElement | null)?.value === 'packaged' ? 'packaged' : 'loose';
    const category = String((document.getElementById('ip-new-cat') as HTMLSelectElement | null)?.value || state.categories[0] || 'General').trim() || 'General';
    const baseUnit = String((document.getElementById('ip-new-unit') as HTMLSelectElement | null)?.value || 'pcs').trim() || 'pcs';
    const packSize = packagingType === 'packaged' ? Math.max(0.001, parseFloat((document.getElementById('ip-new-pack-size') as HTMLInputElement | null)?.value || '1') || 1) : 1;
    const packUnit = packagingType === 'packaged' ? (String((document.getElementById('ip-new-pack-unit') as HTMLSelectElement | null)?.value || 'packet').trim() || 'packet') : null;
    const purchaseRate = Math.max(0, parseFloat((document.getElementById('ip-new-purchase-price') as HTMLInputElement | null)?.value || '0') || 0);
    const sellRaw = String((document.getElementById('ip-new-price') as HTMLInputElement | null)?.value || '').trim();
    const sellingRate = sellRaw !== '' ? Math.max(0, parseFloat(sellRaw) || 0) : purchaseRate;
    const qty = parseFloat((document.getElementById('ip-new-qty') as HTMLInputElement | null)?.value || '0') || 0;
    const expiryDate = String((document.getElementById('ip-new-expiry') as HTMLInputElement | null)?.value || '').trim();
    if (!name) { showToast('Enter an item name', 'error'); return; }
    if (qty <= 0) { showToast('Enter a quantity greater than 0', 'error'); return; }
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    const activeRate = isIn ? purchaseRate : sellingRate;
    const displayUnit = packagingType === 'packaged' && packUnit ? packUnit : baseUnit;

    const existingProd = findMatchingProduct(state.products, {
      name, sourceType, manufacturer, packagingType, baseUnit, packSize, packUnit,
    });
    if (existingProd) {
      const resolvedSellRate = sellRaw !== '' ? sellingRate : Number(existingProd.sellingRate ?? existingProd.price ?? sellingRate);
      const resolvedActiveRate = isIn ? purchaseRate : resolvedSellRate;
      const inTx = txItems.find(it => it.itemId === existingProd.id);
      if (inTx) { inTx.qty = Number(inTx.qty || 0) + qty; inTx.price = resolvedActiveRate; inTx.purchaseRate = purchaseRate; inTx.sellingRate = resolvedSellRate; inTx.expiryDate = expiryDate; }
      else txItems.push({ itemId: existingProd.id, itemName: existingProd.name, unit: existingProd.unit, price: resolvedActiveRate, purchaseRate, sellingRate: resolvedSellRate, expiryDate, qty });
      showToast(`Matched existing "${existingProd.name}" (${existingProd.sku}) — batch will be added`);
    } else {
      txItems.push({
        itemId: '',
        itemName: name,
        category,
        unit: displayUnit,
        baseUnit,
        sourceType,
        manufacturer,
        packagingType,
        packSize,
        packUnit,
        purchaseRate,
        sellingRate,
        price: activeRate,
        qty,
        expiryDate,
        isNew: true,
      });
      showToast(`New item "${name}" added to entry`);
    }
    closeNewItemInPicker();
    renderTxItems();
    syncTxAmount();
    closeModal('item-picker-modal');
  }
  function setItemPickerCategory(cat: string) { itemPickerCategory = cat; renderItemPicker(); }
  function renderItemPicker() {
    const cats = ['All', ...state.categories];
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    document.getElementById('item-picker-cats').innerHTML = cats.map(c => `<button type="button" onclick="setItemPickerCategory(${jsArg(c)})" data-active="${itemPickerCategory === c ? 'true' : 'false'}" class="pm-chip shrink-0">${escapeHtml(c)}</button>`).join('');
    const rawQ = String((document.getElementById('item-picker-search') as HTMLInputElement).value || '').trim();
    const q = rawQ.toLowerCase();
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    const items = (state.products as ProductRecord[])
      .filter(p => p.isActive !== false)
      .filter(p => !(isIn && p.sourceType === 'self_made'))
      .filter(p => txEntryKind === 'service' ? p.sourceType === 'service' : txEntryKind === 'product' ? p.sourceType !== 'service' : true)
      .filter(p => itemPickerCategory === 'All' || p.category === itemPickerCategory)
      .filter(p => !q || `${p.name} ${p.manufacturer || ''} ${p.sku || ''} ${p.barcode || ''} ${formatPackSummary(p)}`.toLowerCase().includes(q));
    const exactExists = q && state.products.some((p: any) => String(p?.name || '').trim().toLowerCase() === q);
    const addNewBtn = rawQ && !exactExists
      ? `<button type="button" onclick="openNewItemInPicker(${jsArg(rawQ)})" class="pm-soft-card pm-card-hover !border-dashed !border-2 w-full p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer">
           <span class="flex items-center gap-3 min-w-0">
             <span class="w-10 h-10 rounded-2xl pm-primary flex items-center justify-center shrink-0 text-lg leading-none">+</span>
             <span class="min-w-0">
               <span class="block text-sm font-extrabold text-emerald-700 dark:text-emerald-300 break-words">Add &ldquo;${escapeHtml(rawQ)}&rdquo;</span>
               <span class="block text-[10px] font-medium text-emerald-700/75 dark:text-emerald-400/80">Set type, pack size &amp; rates</span>
             </span>
           </span>
           <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-600 text-white shrink-0">NEW</span>
         </button>`
      : '';
    document.getElementById('item-picker-list').innerHTML =
      addNewBtn +
      (items.length ? items.map(p => {
        const displayRate = isIn ? (p.purchaseRate || p.avgPurchaseRate || p.sellingRate) : p.sellingRate;
        const srcBadge = p.sourceType === 'company' ? p.manufacturer : p.sourceType === 'self_made' ? 'Self-Made' : p.sourceType === 'service' ? 'Service' : 'Local';
        const srcCls = p.sourceType === 'company'
          ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
          : p.sourceType === 'self_made'
            ? 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
            : p.sourceType === 'service'
              ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300';
        const ingCount = (p.sourceType === 'self_made' || p.sourceType === 'service') && Array.isArray(p.ingredients) ? p.ingredients.length : 0;
        const stockText = p.sourceType === 'service' ? 'Service' : `<b>${p.qty}</b> ${escapeHtml(p.unit)} in stock`;
        return `
            <button type="button" onclick="selectPickerItem(${jsArg(p.id)})" class="pm-card pm-card-hover w-full p-3.5 text-left flex items-center justify-between gap-3 cursor-pointer">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-10 h-10 rounded-2xl pm-soft-card flex items-center justify-center text-sm font-extrabold pm-accent-text shrink-0">${escapeHtml(String(p.name || '?').charAt(0).toUpperCase())}</span>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100 break-words">${escapeHtml(p.name)}</p>
                    <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${escapeHtml(formatPackSummary(p))}</span>
                    <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold ${srcCls}">${escapeHtml(srcBadge)}</span>
                    ${ingCount > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-violet-100/70 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300">${ingCount} ${p.sourceType === 'service' ? 'mat.' : 'ing.'}</span>` : ''}
                  </div>
                  <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-1">${escapeHtml(p.sku)} • ${escapeHtml(p.category)} • ${stockText}</p>
                </div>
              </div>
              <span class="px-2.5 py-1 rounded-xl pm-soft-card text-xs font-extrabold tabular-nums pm-accent-text shrink-0">${formatINR(displayRate)}</span>
            </button>`;
      }).join('') : (addNewBtn ? '' : `<div class="py-10 text-center">
             <span class="mx-auto w-12 h-12 rounded-2xl pm-soft-card flex items-center justify-center mb-3">
               <svg class="w-6 h-6 pm-accent-text" fill="none" stroke="currentColor" stroke-width="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
             </span>
             <p class="text-sm font-extrabold text-slate-700 dark:text-slate-200">No matching items</p>
             <p class="text-[11px] text-slate-400 mt-1">Search another name or tap <b>New Item</b> to add one.</p>
           </div>`));
  }
  function selectPickerItem(id) {
    const p: ProductRecord | undefined = state.products.find(x => x.id === id);
    if (!p) return;
    const isIn = (document.getElementById('tx-type') as HTMLInputElement | null)?.value !== 'out';
    if (isIn && p.sourceType === 'self_made') {
      showToast('Self-made products are stocked via + Produce in Stock, not Input/Purchase', 'error');
      return;
    }
    const activeRate = isIn ? (Number(p.purchaseRate || p.avgPurchaseRate || p.sellingRate) || 0) : (Number(p.sellingRate || p.price) || 0);
    const existing = txItems.find(it => it.itemId === p.id);
    if (existing) {
      existing.qty = Number(existing.qty || 0) + 1;
    } else {
      txItems.push({
        itemId: p.id,
        itemName: p.name,
        unit: p.unit || 'pcs',
        baseUnit: p.baseUnit,
        sourceType: p.sourceType,
        manufacturer: p.manufacturer,
        packagingType: p.packagingType,
        packSize: p.packSize,
        packUnit: p.packUnit,
        purchaseRate: p.purchaseRate,
        sellingRate: p.sellingRate,
        mrp: p.mrp,
        hsnCode: p.hsnCode || '',
        taxRate: Number(p.taxRate || 0),
        price: activeRate,
        qty: 1,
        deductIngredients: (p.sourceType === 'self_made' || p.sourceType === 'service') && Array.isArray(p.ingredients) && p.ingredients.length > 0 && p.autoDeductIngredients !== false,
      });
    }
    renderTxItems();
    recalcTxAmountFromItem();
    closeModal('item-picker-modal');
  }
  function recalcTxAmountFromItem() { syncTxAmount(); }

  function setStockCategory(cat: string) { activeStockCategory = cat; renderStock(); }
  let activeServiceCategory = 'All';
  let modalServiceMaterials: ProductIngredient[] = [];
  function setServiceCategory(cat: string) { activeServiceCategory = cat; renderServices(); }
  function computeServiceMaterialsCost(): number {
    return Math.round(modalServiceMaterials.reduce((sum, ing) => {
      const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
      const rate = Number(ip?.avgPurchaseRate || ip?.purchaseRate || 0);
      return sum + (Number(ing.qtyPerUnit || 0) * rate);
    }, 0) * 100) / 100;
  }
  function syncServiceUnitLabels() {
    const unit = String((document.getElementById('svc-unit') as HTMLSelectElement | null)?.value || 'service').trim() || 'service';
    const setText = (id: string, text: string) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText('svc-cost-unit', unit);
    setText('svc-rate-unit', unit);
    setText('svc-mat-parent-unit', unit);
  }
  function renderServiceMaterialSelect() {
    const sel = document.getElementById('svc-ingredient-select') as HTMLSelectElement | null;
    if (!sel) return;
    const editId = String((document.getElementById('svc-edit-id') as HTMLInputElement | null)?.value || '').trim();
    const usedIds = new Set(modalServiceMaterials.map((i) => i.productId));
    const candidates = (state.products as ProductRecord[])
      .filter((p) => p.isActive !== false && p.sourceType !== 'service' && p.id !== editId && !usedIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    sel.innerHTML = candidates.length
      ? `<option value="">Select product / material…</option>` + candidates.map((p) =>
          `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.unit)} • ${p.qty} avail)</option>`,
        ).join('')
      : `<option value="">No products available</option>`;
  }
  function renderServiceMaterials() {
    const listEl = document.getElementById('svc-ingredients-list');
    const costEl = document.getElementById('svc-mat-cost-preview');
    const useCostBtn = document.getElementById('svc-mat-use-cost-btn');
    if (listEl) {
      if (!modalServiceMaterials.length) {
        listEl.innerHTML = `<p class="text-[10px] text-slate-400 italic py-1">No materials wired. Add products below or leave empty.</p>`;
      } else {
        listEl.innerHTML = modalServiceMaterials.map((ing, idx) => {
          const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
          const nm = ip?.name || ing.productName || 'Item';
          const u = ip?.unit || ing.unit || 'pcs';
          const rate = Number(ip?.avgPurchaseRate || ip?.purchaseRate || 0);
          const lineCost = Math.round(Number(ing.qtyPerUnit || 0) * rate * 100) / 100;
          return `<div class="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-violet-200/70 dark:border-violet-900/40 text-xs">
            <div class="min-w-0 flex-1">
              <p class="font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(nm)}</p>
              <p class="text-[9px] text-slate-400">${ip ? `${ip.qty} ${escapeHtml(u)} in stock` : 'Removed product'}${lineCost > 0 ? ` • Est. ${formatINR(lineCost)}` : ''}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <input type="number" step="0.001" min="0.001" value="${ing.qtyPerUnit}" oninput="updateServiceMaterialQty(${idx}, this.value)" aria-label="Material quantity" class="w-16 px-2 py-1 text-[11px] font-bold text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500" />
              <span class="text-[10px] font-semibold text-slate-500 w-9 truncate">${escapeHtml(u)}</span>
              <button type="button" onclick="removeServiceMaterial(${idx})" aria-label="Remove material" class="w-6 h-6 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-sm leading-none cursor-pointer">&times;</button>
            </div>
          </div>`;
        }).join('');
      }
    }
    const totalCost = computeServiceMaterialsCost();
    if (costEl) costEl.textContent = totalCost > 0 ? `Est. ${formatINR(totalCost)}` : '';
    if (useCostBtn) useCostBtn.classList.toggle('hidden', totalCost <= 0);
  }
  function addServiceMaterial() {
    const sel = document.getElementById('svc-ingredient-select') as HTMLSelectElement | null;
    const qtyEl = document.getElementById('svc-ingredient-qty') as HTMLInputElement | null;
    const productId = String(sel?.value || '').trim();
    const qtyPerUnit = Math.round((parseFloat(qtyEl?.value || '0') || 0) * 1000) / 1000;
    if (!productId) { showToast('Pick a material / product first', 'error'); return; }
    if (qtyPerUnit <= 0) { showToast('Enter qty greater than 0', 'error'); return; }
    const p = (state.products as ProductRecord[]).find((x) => x.id === productId);
    if (!p) return;
    modalServiceMaterials.push({
      productId: p.id,
      productName: p.name,
      unit: p.unit || 'pcs',
      qtyPerUnit,
    });
    if (qtyEl) qtyEl.value = '1';
    renderServiceMaterialSelect();
    renderServiceMaterials();
  }
  function updateServiceMaterialQty(idx: number, val: string) {
    const ing = modalServiceMaterials[idx];
    if (!ing) return;
    ing.qtyPerUnit = Math.max(0.001, Math.round((parseFloat(val) || 0) * 1000) / 1000);
    const totalCost = computeServiceMaterialsCost();
    const costEl = document.getElementById('svc-mat-cost-preview');
    if (costEl) costEl.textContent = totalCost > 0 ? `Est. ${formatINR(totalCost)}` : '';
  }
  function removeServiceMaterial(idx: number) {
    modalServiceMaterials.splice(idx, 1);
    renderServiceMaterialSelect();
    renderServiceMaterials();
  }
  function applyServiceMaterialCost() {
    const cost = computeServiceMaterialsCost();
    const costInput = document.getElementById('svc-cost') as HTMLInputElement | null;
    if (costInput && cost > 0) {
      costInput.value = String(cost);
      showToast(`Cost set to ${formatINR(cost)}`);
    }
  }
  function renderServices() {
    const bar = document.getElementById('services-category-bar');
    const grid = document.getElementById('services-grid');
    if (!bar || !grid) return;
    const allServices = (state.products as ProductRecord[]).filter((p) => p.isActive !== false && p.sourceType === 'service');
    const cats = ['All', ...Array.from(new Set(allServices.map((s) => s.category || 'General')))];
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    bar.innerHTML =
      cats.map((c) => {
        const active = activeServiceCategory === c;
        return `<button type="button" onclick="setServiceCategory(${jsArg(c)})" class="px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition cursor-pointer ${active ? 'bg-sky-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}">${escapeHtml(c)}</button>`;
      }).join('') +
      `<button type="button" onclick="openCategoryModal()" aria-label="Manage categories" title="Manage categories" class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 border border-dashed border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300 transition cursor-pointer"><span>+ Category</span></button>`;
    const list = allServices.filter((s) => activeServiceCategory === 'All' || (s.category || 'General') === activeServiceCategory);
    if (!list.length) {
      grid.innerHTML = `<div class="col-span-full p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
        <p class="text-sm font-bold text-slate-600 dark:text-slate-300">No services yet</p>
        <p class="text-xs text-slate-400">Tap <b>+</b> above to add your first service with optional material deduction.</p>
      </div>`;
      return;
    }
    grid.innerHTML = list.map((s) => {
      const matCount = Array.isArray(s.ingredients) ? s.ingredients.length : 0;
      return `
        <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 flex flex-col justify-between">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${escapeHtml(s.category)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300">Per ${escapeHtml(s.unit)}</span>
                ${matCount > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100/70 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300">${matCount} ${matCount === 1 ? 'material' : 'materials'}</span>` : ''}
              </div>
              <h3 class="text-sm font-extrabold mt-1.5 break-words">${escapeHtml(s.name)}</h3>
              <p class="text-[10px] font-mono text-slate-400 break-words">${escapeHtml(s.sku)}${s.hsnCode ? ` • SAC ${escapeHtml(s.hsnCode)}` : ''}${s.taxRate > 0 ? ` • GST ${s.taxRate}%` : ''}</p>
            </div>
            <button type="button" onclick="openServiceModal(${jsArg(s.id)})" title="Edit service" aria-label="Edit service" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition cursor-pointer"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></button>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div class="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70"><p class="text-[9px] font-bold text-slate-500">Cost</p><p class="text-xs font-extrabold break-words">${formatINR(s.purchaseRate || 0)}</p></div>
            <div class="p-2 rounded-xl bg-sky-50/70 dark:bg-sky-950/30"><p class="text-[9px] font-bold text-sky-700 dark:text-sky-400">Rate</p><p class="text-xs font-extrabold break-words">${formatINR(s.sellingRate)}</p></div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" onclick="openRateModal(${jsArg(s.id)})" class="py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition cursor-pointer">Rate</button>
            <button type="button" onclick="openServiceModal(${jsArg(s.id)})" class="py-2 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-bold transition cursor-pointer">${matCount > 0 ? 'Materials' : 'Edit'}</button>
          </div>
        </div>`;
    }).join('');
  }
  function openServiceModal(editId = '') {
    const catOptions = state.categories.length ? state.categories : ['General'];
    const catSel = document.getElementById('svc-cat') as HTMLSelectElement | null;
    if (catSel) catSel.innerHTML = catOptions.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    const setVal = (id: string, v: string) => { const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null; if (el) el.value = v; };
    setVal('svc-edit-id', editId);
    const titleEl = document.getElementById('svc-modal-title');
    const autoDeductEl = document.getElementById('svc-auto-deduct') as HTMLInputElement | null;
    if (editId) {
      const s = (state.products as ProductRecord[]).find((x) => x.id === editId);
      if (!s) return;
      if (catSel && s.category && !catOptions.includes(s.category)) {
        catSel.innerHTML = [s.category, ...catOptions].map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
      }
      if (titleEl) titleEl.textContent = 'Edit Service';
      setVal('svc-name', s.name);
      setVal('svc-cat', s.category);
      setVal('svc-unit', s.baseUnit || s.unit || 'service');
      setVal('svc-cost', s.purchaseRate > 0 ? String(s.purchaseRate) : '');
      setVal('svc-rate', String(s.sellingRate || 0));
      setVal('svc-hsn', s.hsnCode || '');
      setVal('svc-tax-rate', s.taxRate > 0 ? String(s.taxRate) : '');
      modalServiceMaterials = Array.isArray(s.ingredients) ? s.ingredients.map((i) => ({ ...i })) : [];
      if (autoDeductEl) autoDeductEl.checked = s.autoDeductIngredients !== false;
    } else {
      if (titleEl) titleEl.textContent = 'Add Service';
      setVal('svc-name', '');
      setVal('svc-unit', 'service');
      setVal('svc-cost', '');
      setVal('svc-rate', '');
      setVal('svc-hsn', '');
      setVal('svc-tax-rate', '');
      modalServiceMaterials = [];
      if (autoDeductEl) autoDeductEl.checked = true;
    }
    syncServiceUnitLabels();
    renderServiceMaterialSelect();
    renderServiceMaterials();
    openModal('service-modal');
    setTimeout(() => (document.getElementById('svc-name') as HTMLInputElement | null)?.focus(), 50);
  }
  function submitService(e: Event) {
    e.preventDefault();
    const val = (id: string) => String((document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value || '').trim();
    const editId = val('svc-edit-id');
    const name = val('svc-name');
    if (!name) { showToast('Enter service name', 'error'); return; }
    const category = val('svc-cat') || state.categories[0] || 'General';
    const baseUnit = val('svc-unit') || 'service';
    const purchaseRate = Math.max(0, parseFloat(val('svc-cost')) || 0);
    const sellingRate = Math.max(0, parseFloat(val('svc-rate')) || 0);
    const hsnCode = val('svc-hsn');
    const taxRate = Math.max(0, parseFloat(val('svc-tax-rate')) || 0);
    const ingredients: ProductIngredient[] = modalServiceMaterials
      .filter((i) => i && i.productId && i.productId !== editId && Number(i.qtyPerUnit) > 0)
      .map((i) => ({ ...i, qtyPerUnit: Math.round(Number(i.qtyPerUnit) * 1000) / 1000 }));
    const autoDeductIngredients = Boolean((document.getElementById('svc-auto-deduct') as HTMLInputElement | null)?.checked);

    if (editId) {
      const s = (state.products as ProductRecord[]).find((x) => x.id === editId);
      if (s) {
        s.name = name;
        s.sourceType = 'service';
        s.manufacturer = '';
        s.packagingType = 'loose';
        s.category = category;
        s.baseUnit = baseUnit;
        s.packSize = 1;
        s.packUnit = null;
        s.purchaseRate = purchaseRate;
        s.sellingRate = sellingRate;
        s.price = sellingRate;
        s.hsnCode = hsnCode;
        s.taxRate = taxRate;
        s.ingredients = ingredients;
        s.autoDeductIngredients = autoDeductIngredients;
        s.updatedAt = new Date().toISOString();
        recomputeProductAggregates(s);
      }
      showToast('Service updated');
    } else {
      const dup = findMatchingProduct(state.products, { name, sourceType: 'service', packagingType: 'loose', baseUnit });
      if (dup) {
        showToast(`Service already exists (${dup.name})`, 'error');
        return;
      }
      const created = normalizeProduct({
        id: uid(),
        name,
        sourceType: 'service',
        packagingType: 'loose',
        category,
        baseUnit,
        purchaseRate,
        sellingRate,
        hsnCode,
        taxRate,
        qty: 0,
        batches: [],
        ingredients,
        autoDeductIngredients,
        rateHistory: sellingRate > 0 ? [{ price: sellingRate, purchaseRate, date: todayISO() }] : [],
        stockHistory: [],
      }, state.products);
      state.products.unshift(created);
      showToast(`Service added (${created.sku})`);
    }
    saveState();
    closeModal('service-modal');
    renderServices();
    renderStock();
  }
  function renderStock() {
    const cats = ['All', ...state.categories];
    const bar = document.getElementById('stock-category-bar'); if (!bar) return;
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    bar.innerHTML =
      cats.map(c => {
        const active = activeStockCategory === c;
        return `<button type="button" onclick="setStockCategory(${jsArg(c)})" class="px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 transition cursor-pointer ${active ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'}">${escapeHtml(c)}</button>`;
      }).join('') +
      `<button type="button" onclick="openCategoryModal()" aria-label="Manage categories" title="Add, edit, or delete categories" class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/40 border border-dashed border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 transition cursor-pointer"><svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" /></svg><span>Manage</span></button>`;
    const list = (state.products as ProductRecord[])
      .filter(p => p.isActive !== false && p.sourceType !== 'service')
      .filter(p => activeStockCategory === 'All' || p.category === activeStockCategory);
    const grid = document.getElementById('stock-grid'); if (!grid) return;
    if (!list.length) { grid.innerHTML = `<div class="col-span-full p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">No products in this category. Tap <b>+</b> to add one.</div>`; return; }
    grid.innerHTML = list.map(p => {
      const activeBatches = (p.batches || []).filter(b => b.status === 'active' && Number(b.remainingQty) > 0.0005).length;
      const isService = p.sourceType === 'service';
      const isLow = !isService && Number(p.qty) <= Number(p.reorderLevel ?? 5);
      const srcLabel = p.sourceType === 'company' ? p.manufacturer : p.sourceType === 'self_made' ? 'Self-Made' : isService ? 'Service' : 'Local';
      const srcCls = p.sourceType === 'company'
        ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
        : p.sourceType === 'self_made'
          ? 'bg-violet-50 dark:bg-violet-950/40 text-violet-700 dark:text-violet-300'
          : isService
            ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300';
      const ingCount = (p.sourceType === 'self_made' || isService) && Array.isArray(p.ingredients) ? p.ingredients.length : 0;
      const imgs = Array.isArray(p.images) ? p.images.filter((u) => /^https:\/\//i.test(String(u || ''))) : [];
      const primaryImg = imgs[0] || '';
      return `
        <div class="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3 flex flex-col justify-between">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-2.5 min-w-0">
              ${primaryImg ? `<div class="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0"><img src="${escapeHtml(primaryImg)}" alt="${escapeHtml(p.name)}" loading="lazy" class="w-full h-full object-cover" />${imgs.length > 1 ? `<span class="absolute bottom-0.5 right-0.5 px-1 rounded bg-slate-900/75 text-white text-[9px] font-bold">+${imgs.length - 1}</span>` : ''}</div>` : ''}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${escapeHtml(p.category)}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300">${escapeHtml(isService ? `Per ${p.unit}` : formatPackSummary(p))}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${srcCls}">${escapeHtml(srcLabel)}</span>
                  ${ingCount > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100/70 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300">${ingCount} ${isService ? 'mat.' : 'ing.'}</span>` : ''}
                  ${isLow ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950/50 text-rose-600">Low Stock</span>` : ''}
                </div>
                <h3 class="text-sm font-extrabold mt-1.5 break-words">${escapeHtml(p.name)}</h3>
                <p class="text-[10px] font-mono text-slate-400 break-words">${escapeHtml(p.sku)}${p.barcode ? ` • ${escapeHtml(p.barcode)}` : ''}${!isService && activeBatches > 0 ? ` • ${activeBatches} ${activeBatches === 1 ? 'batch' : 'batches'}` : ''}</p>
              </div>
            </div>
            <button type="button" onclick="openProductModal(${jsArg(p.id)})" title="Edit product" aria-label="Edit product" class="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 transition cursor-pointer"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg></button>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            <div class="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30"><p class="text-[9px] font-bold text-emerald-700 dark:text-emerald-400">${isService ? 'Cost' : 'Purchase'}</p><p class="text-xs font-extrabold break-words">${formatINR(p.purchaseRate || p.avgPurchaseRate)}</p></div>
            <div class="p-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30"><p class="text-[9px] font-bold text-indigo-600 dark:text-indigo-400">${isService ? 'Rate' : 'Selling'}</p><p class="text-xs font-extrabold break-words">${formatINR(p.sellingRate)}</p></div>
            <div class="p-2 rounded-xl bg-slate-100 dark:bg-slate-800/70"><p class="text-[9px] font-bold text-slate-500">${isService ? 'Type' : 'Available'}</p><p class="text-xs font-extrabold break-words">${isService ? 'Service' : `${p.qty} <span class="text-[9px] font-semibold text-slate-500">${escapeHtml(p.unit)}</span>`}</p></div>
          </div>
          ${isService ? '' : `<div class="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
            <span>Stock value: <b class="text-slate-700 dark:text-slate-200">${formatINR(p.stockValue)}</b></span>
            ${p.mrp > 0 ? `<span>MRP: <b>${formatINR(p.mrp)}</b></span>` : ''}
          </div>`}
          <div class="grid ${p.sourceType === 'self_made' ? 'grid-cols-3' : 'grid-cols-2'} gap-2">
            <button type="button" onclick="openRateModal(${jsArg(p.id)})" class="py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition cursor-pointer">Rate</button>
            ${p.sourceType === 'self_made' ? `<button type="button" onclick="openStockLedgerModal(${jsArg(p.id)}, true)" class="py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition cursor-pointer">+ Produce</button>` : ''}
            <button type="button" onclick="openStockLedgerModal(${jsArg(p.id)})" class="py-2 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 text-xs font-bold transition cursor-pointer">Batches</button>
          </div>
        </div>`;
    }).join('');
  }

  function setProductSourceType(src: SourceType) {
    const next: SourceType =
      src === 'company' ? 'company' : src === 'self_made' ? 'self_made' : 'local';
    (document.getElementById('prod-source-type') as HTMLInputElement).value = next;
    const localBtn = document.getElementById('prod-src-local');
    const compBtn = document.getElementById('prod-src-company');
    const selfBtn = document.getElementById('prod-src-self-made');
    if (localBtn) localBtn.className = `py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${next === 'local' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-sm' : 'text-slate-500'}`;
    if (compBtn) compBtn.className = `py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${next === 'company' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-sm' : 'text-slate-500'}`;
    if (selfBtn) selfBtn.className = `py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${next === 'self_made' ? 'bg-white dark:bg-slate-900 text-violet-600 shadow-sm' : 'text-slate-500'}`;
    const wrap = document.getElementById('prod-manufacturer-wrap');
    const input = document.getElementById('prod-manufacturer') as HTMLInputElement | null;
    if (wrap) wrap.classList.toggle('hidden', next !== 'company');
    if (input) input.required = next === 'company';
    document.getElementById('prod-packaging-wrap')?.classList.remove('hidden');
    document.getElementById('prod-reorder-wrap')?.classList.remove('hidden');
    document.getElementById('prod-qty-wrap')?.classList.remove('hidden');
    document.getElementById('prod-expiry-wrap')?.classList.remove('hidden');
    const qtyInput = document.getElementById('prod-qty') as HTMLInputElement | null;
    const isEditing = Boolean(String((document.getElementById('prod-edit-id') as HTMLInputElement | null)?.value || '').trim());
    if (qtyInput) qtyInput.required = !isEditing;
    const ingHeading = document.getElementById('prod-ing-heading');
    if (ingHeading) ingHeading.textContent = 'Ingredients / Recipe (optional)';
    const ingWrap = document.getElementById('prod-ingredients-wrap');
    if (ingWrap) ingWrap.classList.toggle('hidden', next !== 'self_made');
    if (next === 'self_made') {
      renderModalIngredientSelect();
      renderModalIngredients();
    }
  }
  function syncProductUnitLabels() {
    const pkg = (document.getElementById('prod-packaging-type') as HTMLInputElement | null)?.value === 'packaged' ? 'packaged' : 'loose';
    const baseUnit = String((document.getElementById('prod-unit') as HTMLSelectElement | null)?.value || 'pcs').trim() || 'pcs';
    const packUnit = String((document.getElementById('prod-pack-unit') as HTMLSelectElement | null)?.value || 'pouch').trim() || 'pouch';
    const packSize = Math.max(0.001, parseFloat((document.getElementById('prod-pack-size') as HTMLInputElement | null)?.value || '1') || 1);
    const activeUnit = pkg === 'packaged' ? packUnit : baseUnit;
    const setText = (id: string, text: string) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    setText('prod-unit-label', pkg === 'packaged' ? 'Size Unit' : 'Unit');
    setText('prod-pack-size-unit', baseUnit);
    setText('prod-reorder-unit', activeUnit);
    setText('prod-pur-unit', activeUnit);
    setText('prod-sell-unit', activeUnit);
    setText('prod-qty-unit', activeUnit);
    setText('prod-ing-parent-unit', activeUnit);
    setText('prod-pack-summary', `Stock & rates are counted per ${packUnit} (${packSize} ${baseUnit} ${packUnit}).`);
  }
  function setProductPackagingType(pkg: PackagingType) {
    const next: PackagingType = pkg === 'packaged' ? 'packaged' : 'loose';
    (document.getElementById('prod-packaging-type') as HTMLInputElement).value = next;
    const looseBtn = document.getElementById('prod-pkg-loose');
    const pkgBtn = document.getElementById('prod-pkg-packaged');
    if (looseBtn) looseBtn.className = `py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${next === 'loose' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-sm' : 'text-slate-500'}`;
    if (pkgBtn) pkgBtn.className = `py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${next === 'packaged' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-sm' : 'text-slate-500'}`;
    document.getElementById('prod-pack-wrap')?.classList.toggle('hidden', next !== 'packaged');
    syncProductUnitLabels();
  }
  function openBarcodeScanner(target = 'product') {
    window.dispatchEvent(new CustomEvent(BARCODE_OPEN_EVENT, { detail: { target } }));
  }
  function handleBarcodeScanned(raw: string, target: string) {
    const code = String(raw || '').trim();
    if (!code) return;
    if (target === 'product') {
      const editId = String((document.getElementById('prod-edit-id') as HTMLInputElement | null)?.value || '').trim();
      const existing = (state.products as ProductRecord[]).find(
        p => p.barcode && p.barcode.toLowerCase() === code.toLowerCase() && p.id !== editId,
      );
      if (existing) {
        showToast(`Barcode already linked to "${existing.name}" (${existing.sku})`, 'error');
      } else {
        const barcodeInput = document.getElementById('prod-barcode') as HTMLInputElement | null;
        if (barcodeInput) barcodeInput.value = code;
        showToast(`Barcode scanned: ${code}`);
      }
      return;
    }
    if (target === 'picker') {
      const codeLower = code.toLowerCase();
      const match = (state.products as ProductRecord[]).find(
        p => p.isActive !== false && (
          (p.barcode && p.barcode.toLowerCase() === codeLower) ||
          (p.sku && p.sku.toLowerCase() === codeLower)
        ),
      );
      if (match) {
        selectPickerItem(match.id);
        showToast(`Selected "${match.name}"`);
        return;
      }
      const searchEl = document.getElementById('item-picker-search') as HTMLInputElement | null;
      if (searchEl) searchEl.value = code;
      renderItemPicker();
      showToast(`No product matches "${code}"`);
      return;
    }
    if (target === 'stock') {
      const codeLower = code.toLowerCase();
      const match = (state.products as ProductRecord[]).find(
        p => p.isActive !== false && (
          (p.barcode && p.barcode.toLowerCase() === codeLower) ||
          (p.sku && p.sku.toLowerCase() === codeLower)
        ),
      );
      if (match) {
        openStockLedgerModal(match.id);
        showToast(`Opened "${match.name}"`);
        return;
      }
      openProductModal('');
      const barcodeInput = document.getElementById('prod-barcode') as HTMLInputElement | null;
      if (barcodeInput) barcodeInput.value = code;
      showToast(`New barcode: ${code}`);
    }
  }
  let modalProductImages: string[] = [];
  let modalProductIngredients: ProductIngredient[] = [];
  function computeModalIngredientsCost(): number {
    return Math.round(modalProductIngredients.reduce((sum, ing) => {
      const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
      const rate = Number(ip?.avgPurchaseRate || ip?.purchaseRate || 0);
      return sum + (Number(ing.qtyPerUnit || 0) * rate);
    }, 0) * 100) / 100;
  }
  function renderModalIngredientSelect() {
    const sel = document.getElementById('prod-ingredient-select') as HTMLSelectElement | null;
    if (!sel) return;
    const editId = String((document.getElementById('prod-edit-id') as HTMLInputElement | null)?.value || '').trim();
    const usedIds = new Set(modalProductIngredients.map((i) => i.productId));
    const candidates = (state.products as ProductRecord[])
      .filter((p) => p.isActive !== false && p.id !== editId && !usedIds.has(p.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    sel.innerHTML = candidates.length
      ? `<option value="">Select ingredient product…</option>` + candidates.map((p) =>
          `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(p.unit)} • ${p.qty} avail)</option>`,
        ).join('')
      : `<option value="">No other products available</option>`;
  }
  function renderModalIngredients() {
    const listEl = document.getElementById('prod-ingredients-list');
    const costEl = document.getElementById('prod-ing-cost-preview');
    const useCostBtn = document.getElementById('prod-ing-use-cost-btn');
    if (listEl) {
      if (!modalProductIngredients.length) {
        listEl.innerHTML = `<p class="text-[10px] text-slate-400 italic py-1">No ingredients wired yet. Add products below or leave empty.</p>`;
      } else {
        listEl.innerHTML = modalProductIngredients.map((ing, idx) => {
          const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
          const nm = ip?.name || ing.productName || 'Item';
          const u = ip?.unit || ing.unit || 'pcs';
          const rate = Number(ip?.avgPurchaseRate || ip?.purchaseRate || 0);
          const lineCost = Math.round(Number(ing.qtyPerUnit || 0) * rate * 100) / 100;
          return `<div class="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-violet-200/70 dark:border-violet-900/40 text-xs">
            <div class="min-w-0 flex-1">
              <p class="font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(nm)}</p>
              <p class="text-[9px] text-slate-400">${ip ? `${ip.qty} ${escapeHtml(u)} in stock` : 'Removed product'}${lineCost > 0 ? ` • Est. ${formatINR(lineCost)}` : ''}</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <input type="number" step="0.001" min="0.001" value="${ing.qtyPerUnit}" oninput="updateModalIngredientQty(${idx}, this.value)" aria-label="Ingredient quantity" class="w-16 px-2 py-1 text-[11px] font-bold text-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-violet-500" />
              <span class="text-[10px] font-semibold text-slate-500 w-9 truncate">${escapeHtml(u)}</span>
              <button type="button" onclick="removeModalIngredient(${idx})" aria-label="Remove ingredient" class="w-6 h-6 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-sm leading-none cursor-pointer">&times;</button>
            </div>
          </div>`;
        }).join('');
      }
    }
    const totalCost = computeModalIngredientsCost();
    if (costEl) costEl.textContent = totalCost > 0 ? `Est. ${formatINR(totalCost)}` : '';
    const isEditing = Boolean(String((document.getElementById('prod-edit-id') as HTMLInputElement | null)?.value || '').trim());
    if (useCostBtn) useCostBtn.classList.toggle('hidden', totalCost <= 0 || isEditing);
  }
  function addModalIngredient() {
    const sel = document.getElementById('prod-ingredient-select') as HTMLSelectElement | null;
    const qtyEl = document.getElementById('prod-ingredient-qty') as HTMLInputElement | null;
    const productId = String(sel?.value || '').trim();
    const qtyPerUnit = Math.round((parseFloat(qtyEl?.value || '0') || 0) * 1000) / 1000;
    if (!productId) { showToast('Pick an ingredient product first', 'error'); return; }
    if (qtyPerUnit <= 0) { showToast('Enter ingredient qty greater than 0', 'error'); return; }
    const p = (state.products as ProductRecord[]).find((x) => x.id === productId);
    if (!p) return;
    modalProductIngredients.push({
      productId: p.id,
      productName: p.name,
      unit: p.unit || 'pcs',
      qtyPerUnit,
    });
    if (qtyEl) qtyEl.value = '1';
    renderModalIngredientSelect();
    renderModalIngredients();
  }
  function updateModalIngredientQty(idx: number, val: string) {
    const ing = modalProductIngredients[idx];
    if (!ing) return;
    ing.qtyPerUnit = Math.max(0.001, Math.round((parseFloat(val) || 0) * 1000) / 1000);
    const totalCost = computeModalIngredientsCost();
    const costEl = document.getElementById('prod-ing-cost-preview');
    if (costEl) costEl.textContent = totalCost > 0 ? `Est. ${formatINR(totalCost)}` : '';
  }
  function removeModalIngredient(idx: number) {
    modalProductIngredients.splice(idx, 1);
    renderModalIngredientSelect();
    renderModalIngredients();
  }
  function applyIngredientCostToPurchase() {
    const cost = computeModalIngredientsCost();
    const purInput = document.getElementById('prod-purchase-price') as HTMLInputElement | null;
    if (purInput && cost > 0) {
      purInput.value = String(cost);
      showToast(`Cost set to ${formatINR(cost)}`);
    }
  }
  let modalUnsplashCandidates: UnsplashProductImage[] = [];
  let modalImagePage = 1;
  let modalImageQuery = '';
  let modalFetchingImages = false;
  let modalChangingSlot = -1;

  function renderProductModalImages() {
    const countEl = document.getElementById('prod-img-count');
    const filledCount = modalProductImages.filter(Boolean).length;
    if (countEl) {
      countEl.textContent = filledCount > 0 ? `(${filledCount}/3)` : '';
    }
    const slotsEl = document.getElementById('prod-img-slots');
    if (slotsEl) {
      slotsEl.innerHTML = [0, 1, 2].map((slot) => {
        const url = modalProductImages[slot] || '';
        const busy = modalChangingSlot === slot;
        return `
          <div class="space-y-1">
            <div class="relative aspect-square rounded-xl overflow-hidden border ${url ? 'border-emerald-400 dark:border-emerald-600' : 'border-dashed border-slate-300 dark:border-slate-600'} bg-slate-200/70 dark:bg-slate-700/60 flex items-center justify-center">
              ${url
                ? `<img src="${escapeHtml(url)}" alt="Image ${slot + 1}" class="w-full h-full object-cover" /><button type="button" onclick="removeProductImage(${slot})" aria-label="Remove image ${slot + 1}" class="absolute top-1 right-1 w-4 h-4 rounded-full bg-slate-900/80 text-white text-[10px] leading-none flex items-center justify-center cursor-pointer">&times;</button>`
                : `<span class="text-[10px] font-bold text-slate-400">${busy ? '...' : `Photo ${slot + 1}`}</span>`}
            </div>
            <button type="button" ${busy ? 'disabled' : ''} onclick="changeProductImageSlot(${slot})" class="w-full py-1 rounded-lg bg-white hover:bg-emerald-50 dark:bg-slate-900 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-600 text-[10px] font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer disabled:opacity-50">${busy ? '...' : 'Change'}</button>
          </div>
        `;
      }).join('');
    }
    const attrEl = document.getElementById('prod-unsplash-attr');
    if (attrEl) attrEl.classList.toggle('hidden', filledCount === 0 && modalUnsplashCandidates.length === 0);
  }

  function getModalImageQuery(): string {
    const name = String((document.getElementById('prod-name') as HTMLInputElement | null)?.value || '').trim();
    const brand = String((document.getElementById('prod-manufacturer') as HTMLInputElement | null)?.value || '').trim();
    return name ? (brand ? `${brand} ${name}` : name) : '';
  }

  async function ensureModalImagePool(forceNextPage = false): Promise<UnsplashProductImage[]> {
    const q = getModalImageQuery();
    if (!q) {
      showToast('Enter product name first', 'error');
      document.getElementById('prod-name')?.focus();
      return [];
    }
    if (!isUnsplashConfigured()) {
      showToast('Add VITE_UNSPLASH_ACCESS_KEY or VITE_PIXABAY_API_KEY to .env', 'error');
      return [];
    }
    if (q.toLowerCase() !== modalImageQuery.toLowerCase()) {
      modalImageQuery = q;
      modalImagePage = 1;
      modalUnsplashCandidates = [];
    }
    if (forceNextPage) modalImagePage += 1;
    const pool = await fetchProductImages(q, 9, {
      page: modalImagePage,
      existing: forceNextPage ? modalUnsplashCandidates : [],
    });
    modalUnsplashCandidates = pool;
    return pool;
  }

  function pickNextUnusedImage(pool: UnsplashProductImage[], slot: number): string {
    if (pool.length === 0) return '';
    const current = modalProductImages[slot] || '';
    const usedByOthers = new Set(modalProductImages.filter((u, i) => i !== slot && Boolean(u)));
    const curIdx = current ? pool.findIndex((p) => p.url === current) : -1;
    for (let offset = 1; offset <= pool.length; offset++) {
      const candidate = pool[(curIdx + offset) % pool.length];
      if (candidate && !usedByOthers.has(candidate.url) && candidate.url !== current) {
        return candidate.url;
      }
    }
    return '';
  }

  async function changeProductImageSlot(slot: number) {
    if (modalChangingSlot !== -1 || slot < 0 || slot > 2) return;
    modalChangingSlot = slot;
    renderProductModalImages();
    try {
      const q = getModalImageQuery();
      if (!q) {
        showToast('Enter product name first', 'error');
        document.getElementById('prod-name')?.focus();
        return;
      }
      // 1) Try cached/DB pool first (0 external API calls).
      let pool = modalUnsplashCandidates;
      if (pool.length === 0 || q.toLowerCase() !== modalImageQuery.toLowerCase()) {
        pool = await ensureModalImagePool(false);
      }
      let nextUrl = pickNextUnusedImage(pool, slot);
      // 2) Only fetch next API page if all cached images are already used (and cache back to DB!).
      if (!nextUrl) {
        pool = await ensureModalImagePool(true);
        nextUrl = pickNextUnusedImage(pool, slot);
      }
      if (!nextUrl) {
        showToast('No more unique images found');
        return;
      }
      const next = [modalProductImages[0] || '', modalProductImages[1] || '', modalProductImages[2] || ''];
      next[slot] = nextUrl;
      modalProductImages = next;
    } catch (err: any) {
      showToast(err?.message || 'Could not change image', 'error');
    } finally {
      modalChangingSlot = -1;
      renderProductModalImages();
    }
  }

  function removeProductImage(slot: number) {
    const next = [modalProductImages[0] || '', modalProductImages[1] || '', modalProductImages[2] || ''];
    next[slot] = '';
    modalProductImages = next;
    renderProductModalImages();
  }

  async function fetchProductImagesForModal() {
    if (modalFetchingImages) return;
    const btn = document.getElementById('prod-fetch-imgs-btn') as HTMLButtonElement | null;
    modalFetchingImages = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Loading...'; }
    try {
      const photos = await ensureModalImagePool(false);
      if (photos.length === 0) {
        showToast('No images found for this product');
        return;
      }
      const next = [modalProductImages[0] || '', modalProductImages[1] || '', modalProductImages[2] || ''];
      const used = new Set(next.filter(Boolean));
      for (let i = 0; i < 3; i++) {
        if (next[i]) continue;
        const pick = photos.find((p) => !used.has(p.url));
        if (pick) {
          next[i] = pick.url;
          used.add(pick.url);
        }
      }
      modalProductImages = next;
      showToast(`Loaded ${next.filter(Boolean).length}/3 photos (cached in DB)`);
      renderProductModalImages();
    } catch (err: any) {
      showToast(err?.message || 'Could not fetch images', 'error');
    } finally {
      modalFetchingImages = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Fetch 3'; }
    }
  }

  function openProductModal(editId = '') {
    syncManufacturerDatalist();
    const catOptions = state.categories.length ? state.categories : ['General'];
    const catSel = document.getElementById('prod-cat') as HTMLSelectElement;
    catSel.innerHTML = catOptions.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    const wrap = document.getElementById('prod-price-qty-wrap');
    const priceInput = document.getElementById('prod-price') as HTMLInputElement;
    const qtyInput = document.getElementById('prod-qty') as HTMLInputElement;
    const purInput = document.getElementById('prod-purchase-price') as HTMLInputElement;
    const setVal = (id: string, v: string) => { const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null; if (el) el.value = v; };
    setVal('prod-edit-id', editId);
    if (editId) {
      const p: ProductRecord | undefined = state.products.find(x => x.id === editId);
      if (!p) return;
      if (p.category && !catOptions.includes(p.category)) {
        catSel.innerHTML = [p.category, ...catOptions].map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
      }
      document.getElementById('prod-modal-title')!.textContent = 'Edit Product';
      setVal('prod-name', p.name);
      setVal('prod-manufacturer', p.manufacturer || '');
      setVal('prod-cat', p.category);
      setVal('prod-unit', p.baseUnit || p.unit || 'pcs');
      setVal('prod-pack-size', String(p.packSize || 1));
      setVal('prod-pack-unit', p.packUnit || 'packet');
      setVal('prod-mrp', p.mrp > 0 ? String(p.mrp) : '');
      setVal('prod-sku', p.sku || '');
      setVal('prod-barcode', p.barcode || '');
      setVal('prod-hsn', p.hsnCode || '');
      setVal('prod-tax-rate', p.taxRate > 0 ? String(p.taxRate) : '');
      setVal('prod-reorder', String(p.reorderLevel ?? 5));
      modalProductIngredients = Array.isArray(p.ingredients)
        ? p.ingredients.map((ing) => ({ ...ing }))
        : [];
      const autoDeductEl = document.getElementById('prod-auto-deduct-ingredients') as HTMLInputElement | null;
      if (autoDeductEl) autoDeductEl.checked = p.autoDeductIngredients !== false;
      setProductSourceType(p.sourceType);
      setProductPackagingType(p.packagingType);
      modalProductImages = Array.isArray(p.images) ? p.images.map(sanitizeImageUrl).filter(Boolean).slice(0, 3) : [];
      modalUnsplashCandidates = [];
      modalImagePage = 1;
      modalImageQuery = '';
      modalChangingSlot = -1;
      renderProductModalImages();
      wrap?.classList.add('hidden');
      priceInput.required = false;
      qtyInput.required = false;
    } else {
      document.getElementById('prod-modal-title')!.textContent = 'Add Product';
      setVal('prod-name', '');
      setVal('prod-manufacturer', '');
      setVal('prod-unit', 'pcs');
      setVal('prod-pack-size', '1');
      setVal('prod-pack-unit', 'pouch');
      setVal('prod-mrp', '');
      setVal('prod-sku', '');
      setVal('prod-barcode', '');
      setVal('prod-hsn', '');
      setVal('prod-tax-rate', '');
      setVal('prod-reorder', '5');
      if (purInput) purInput.value = '';
      priceInput.value = '';
      qtyInput.value = '';
      setVal('prod-expiry', '');
      modalProductIngredients = [];
      const autoDeductEl = document.getElementById('prod-auto-deduct-ingredients') as HTMLInputElement | null;
      if (autoDeductEl) autoDeductEl.checked = true;
      setProductSourceType('local');
      setProductPackagingType('loose');
      modalProductImages = [];
      modalUnsplashCandidates = [];
      modalImagePage = 1;
      modalImageQuery = '';
      modalChangingSlot = -1;
      renderProductModalImages();
      wrap?.classList.remove('hidden');
      priceInput.required = true;
      qtyInput.required = true;
    }
    openModal('product-modal');
  }
  function submitProduct(e) {
    e.preventDefault();
    const val = (id: string) => String((document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value || '').trim();
    const editId = val('prod-edit-id');
    const name = val('prod-name');
    const rawSrc = val('prod-source-type');
    const sourceType: SourceType =
      rawSrc === 'company' ? 'company' : rawSrc === 'self_made' ? 'self_made' : 'local';
    const manufacturer = sourceType === 'company' ? val('prod-manufacturer') : '';
    if (sourceType === 'company' && !manufacturer) { showToast('Enter manufacturing company / brand name', 'error'); return; }
    const hasRecipe = sourceType === 'self_made';
    const ingredients: ProductIngredient[] = hasRecipe
      ? modalProductIngredients
          .filter((ing) => ing && ing.productId && ing.productId !== editId && Number(ing.qtyPerUnit) > 0)
          .map((ing) => ({ ...ing, qtyPerUnit: Math.round(Number(ing.qtyPerUnit) * 1000) / 1000 }))
      : [];
    const autoDeductIngredients = hasRecipe
      ? Boolean((document.getElementById('prod-auto-deduct-ingredients') as HTMLInputElement | null)?.checked)
      : false;
    const packagingType: PackagingType = val('prod-packaging-type') === 'packaged' ? 'packaged' : 'loose';
    const category = val('prod-cat') || state.categories[0] || 'General';
    const baseUnit = val('prod-unit') || 'pcs';
    const packSize = packagingType === 'packaged' ? Math.max(0.001, parseFloat(val('prod-pack-size')) || 1) : 1;
    const packUnit = packagingType === 'packaged' ? (val('prod-pack-unit') || 'packet') : null;
    const mrp = Math.max(0, parseFloat(val('prod-mrp')) || 0);
    const sku = val('prod-sku');
    const barcode = val('prod-barcode');
    const hsnCode = val('prod-hsn');
    const taxRate = Math.max(0, parseFloat(val('prod-tax-rate')) || 0);
    const reorderLevel = Math.max(0, parseFloat(val('prod-reorder')) || 0);

    if (editId) {
      const p: ProductRecord | undefined = state.products.find(x => x.id === editId);
      if (p) {
        const others = (state.products as ProductRecord[]).filter(x => x.id !== editId);
        const dup = findMatchingProduct(others, { name, sku, barcode, sourceType, manufacturer, packagingType, baseUnit, packSize, packUnit });
        if (dup) {
          showToast(`Another product already matches (${dup.name} • ${dup.sku})`, 'error');
          return;
        }
        p.name = name;
        p.sourceType = sourceType;
        p.manufacturer = manufacturer;
        p.packagingType = packagingType;
        p.category = category;
        p.baseUnit = baseUnit;
        p.packSize = packSize;
        p.packUnit = packUnit;
        p.mrp = mrp;
        if (sku) p.sku = sku;
        p.barcode = barcode;
        p.hsnCode = hsnCode;
        p.taxRate = taxRate;
        p.reorderLevel = reorderLevel;
        p.ingredients = ingredients;
        p.autoDeductIngredients = autoDeductIngredients;
        p.images = modalProductImages.filter(Boolean);
        p.updatedAt = new Date().toISOString();
        recomputeProductAggregates(p);
      }
      showToast('Product updated');
    } else {
      const dup = findMatchingProduct(state.products, { name, sku, barcode, sourceType, manufacturer, packagingType, baseUnit, packSize, packUnit });
      if (dup) {
        showToast(`Product already exists (${dup.name} • ${dup.sku}). Use Purchase to add stock.`, 'error');
        return;
      }
      const purchaseRate = Math.max(0, parseFloat(val('prod-purchase-price')) || 0);
      const sellingRate = Math.max(0, parseFloat(val('prod-price')) || 0);
      const qty = Math.max(0, parseFloat(val('prod-qty')) || 0);
      const expiryDate = val('prod-expiry');
      const created = normalizeProduct({
        id: uid(),
        name,
        sku,
        barcode,
        sourceType,
        manufacturer,
        packagingType,
        category,
        baseUnit,
        packSize,
        packUnit,
        mrp,
        hsnCode,
        taxRate,
        reorderLevel,
        ingredients,
        autoDeductIngredients,
        images: modalProductImages.filter(Boolean),
        purchaseRate,
        sellingRate,
        qty: 0,
        batches: [],
        rateHistory: sellingRate > 0 ? [{ price: sellingRate, purchaseRate, date: todayISO() }] : [],
        stockHistory: [],
      }, state.products);
      if (qty > 0) {
        addProductBatch(created, {
          purchaseDate: todayISO(),
          expiryDate,
          batchCode: 'OPENING',
          purchaseRate,
          sellingRate,
          mrp,
          qty,
          notes: 'Opening stock',
        });
      }
      state.products.unshift(created);
      showToast(`Product added (${created.sku})`);
    }
    saveState(); closeModal('product-modal'); renderStock();
  }
  function renderCategoryManageList() {
    const listEl = document.getElementById('cat-manage-list');
    if (!listEl) return;
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    if (!state.categories.length) {
      listEl.innerHTML = `<p class="text-xs text-slate-400 py-2">No categories yet.</p>`;
      return;
    }
    listEl.innerHTML = state.categories.map(c => {
      const count = state.products.filter(p => p.category === c).length;
      return `<div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2">
        <div class="min-w-0">
          <p class="text-xs font-bold break-words">${escapeHtml(c)}</p>
          <p class="text-[10px] text-slate-400">${count} ${count === 1 ? 'product' : 'products'}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="openCategoryModal(${jsArg(c)})" aria-label="Edit ${escapeHtml(c)}" title="Edit" class="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition cursor-pointer">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
          </button>
          <button type="button" onclick="deleteCategory(${jsArg(c)})" aria-label="Delete ${escapeHtml(c)}" title="Delete" class="w-7 h-7 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center transition cursor-pointer">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>
      </div>`;
    }).join('');
  }
  function openCategoryModal(editName = '') {
    const isEdit = Boolean(editName);
    (document.getElementById('cat-edit-name') as HTMLInputElement).value = editName || '';
    (document.getElementById('cat-name-input') as HTMLInputElement).value = editName || '';
    const titleEl = document.getElementById('cat-modal-title');
    if (titleEl) titleEl.textContent = isEdit ? 'Edit Category' : 'Add Category';
    const submitBtn = document.getElementById('cat-submit-btn');
    if (submitBtn) submitBtn.textContent = isEdit ? 'Save' : 'Add Category';
    const cancelBtn = document.getElementById('cat-cancel-edit-btn');
    if (cancelBtn) cancelBtn.classList.toggle('hidden', !isEdit);
    const deleteBtn = document.getElementById('cat-delete-btn');
    if (deleteBtn) deleteBtn.classList.toggle('hidden', !isEdit);
    renderCategoryManageList();
    openModal('category-modal');
    setTimeout(() => (document.getElementById('cat-name-input') as HTMLInputElement | null)?.focus(), 50);
  }
  function submitCategory(e) {
    e.preventDefault();
    const oldName = (document.getElementById('cat-edit-name') as HTMLInputElement).value.trim();
    const name = (document.getElementById('cat-name-input') as HTMLInputElement).value.trim();
    if (!name) return;
    if (name.toLowerCase() === 'all') { showToast('"All" is reserved'); return; }
    if (oldName) {
      const idx = state.categories.indexOf(oldName);
      if (idx === -1) return;
      const dup = state.categories.some((c, i) => i !== idx && c.toLowerCase() === name.toLowerCase());
      if (dup) { showToast('Category already exists'); return; }
      state.categories[idx] = name;
      state.products.forEach(p => { if (p.category === oldName) p.category = name; });
      if (activeStockCategory === oldName) activeStockCategory = name;
      if (itemPickerCategory === oldName) itemPickerCategory = name;
      saveState(); renderStock();
      openCategoryModal();
      showToast('Category updated');
    } else {
      const dup = state.categories.some(c => c.toLowerCase() === name.toLowerCase());
      if (dup) { showToast('Category already exists'); return; }
      state.categories.push(name);
      saveState(); renderStock();
      openCategoryModal();
      showToast('Category added');
    }
  }
  function deleteCategory(name: string) {
    if (!name) return;
    if (state.categories.length <= 1) { showToast('Keep at least one category'); return; }
    const affected = state.products.filter(p => p.category === name).length;
    const remaining = state.categories.filter(c => c !== name);
    const fallback = remaining[0];
    if (affected > 0 && !window.confirm(`Delete "${name}"? ${affected} ${affected === 1 ? 'product' : 'products'} will be moved to "${fallback}".`)) return;
    state.categories = remaining;
    if (affected > 0) state.products.forEach(p => { if (p.category === name) p.category = fallback; });
    if (activeStockCategory === name) activeStockCategory = 'All';
    if (itemPickerCategory === name) itemPickerCategory = 'All';
    saveState(); renderStock();
    openCategoryModal();
    showToast('Category deleted');
  }
  function deleteCurrentCategory() {
    const oldName = (document.getElementById('cat-edit-name') as HTMLInputElement).value.trim();
    if (oldName) deleteCategory(oldName);
  }
  function openRateModal(id) {
    const p: ProductRecord | undefined = state.products.find(x => x.id === id);
    if (!p) return;
    currentRateProdId = id;
    document.getElementById('rate-prod-name')!.textContent = p.name;
    const purInput = document.getElementById('rate-purchase-input') as HTMLInputElement | null;
    if (purInput) purInput.value = String(p.purchaseRate || p.avgPurchaseRate || 0);
    (document.getElementById('rate-new-input') as HTMLInputElement).value = String(p.sellingRate ?? p.price ?? 0);
    const hist = (p.rateHistory || [])
      .map((r, idx) => ({ r, idx }))
      .sort((a, b) => {
        const da = String(a.r.date || '');
        const db = String(b.r.date || '');
        if (da !== db) return db.localeCompare(da);
        return a.idx - b.idx;
      })
      .map(({ r }) => r);
    document.getElementById('rate-history-list')!.innerHTML = hist.length
      ? hist.map((r, i) => `
          <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1.5 flex-wrap">
              ${r.purchaseRate !== undefined && Number(r.purchaseRate) >= 0 ? `<span class="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold">Buy ${formatINR(r.purchaseRate)}</span>` : ''}
              <span class="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">Sell ${formatINR(r.price)}</span>
            </div>
            <span class="text-[11px] text-slate-500 shrink-0">${escapeHtml(r.date)}${i === 0 ? ' • Current' : ''}</span>
          </div>`).join('')
      : `<p class="text-xs text-slate-400">No rate history yet.</p>`;
    openModal('rate-modal');
  }
  function saveNewRate(e) {
    e.preventDefault();
    const p: ProductRecord | undefined = state.products.find(x => x.id === currentRateProdId);
    if (!p) return;
    const newPurchaseRate = Math.max(0, parseFloat((document.getElementById('rate-purchase-input') as HTMLInputElement).value) || 0);
    const newSellingRate = Math.max(0, parseFloat((document.getElementById('rate-new-input') as HTMLInputElement).value) || 0);
    const prevPurchaseRate = Number(p.purchaseRate || 0);
    const prevSellingRate = Number(p.sellingRate ?? p.price ?? 0);
    p.purchaseRate = newPurchaseRate;
    p.sellingRate = newSellingRate;
    p.price = newSellingRate;
    p.updatedAt = new Date().toISOString();
    // Keep active batches aligned when selling rate changes.
    if (newSellingRate !== prevSellingRate) {
      (p.batches || []).forEach(b => {
        if (b.status === 'active') b.sellingRate = newSellingRate;
      });
    }
    if (newPurchaseRate !== prevPurchaseRate || newSellingRate !== prevSellingRate) {
      p.rateHistory = Array.isArray(p.rateHistory) ? p.rateHistory : [];
      p.rateHistory.unshift({ price: newSellingRate, purchaseRate: newPurchaseRate, date: todayISO() });
    }
    recomputeProductAggregates(p);
    saveState();
    renderStock();
    openRateModal(p.id);
    showToast('Purchase & selling rates updated');
  }
  function openStockLedgerModal(id, openProduce = false) {
    const p: ProductRecord | undefined = state.products.find(x => x.id === id);
    if (!p) return;
    currentLedgerProdId = id;
    const hist = p.stockHistory || [];
    const totalIn = hist.filter(h => h.type === 'in' || h.type === 'return_in').reduce((s, h) => s + Number(h.qty), 0);
    const totalOut = hist.filter(h => h.type === 'out' || h.type === 'return_out').reduce((s, h) => s + Number(h.qty), 0);
    const totalAdj = hist.filter(h => h.type === 'adjusted').length;
    document.getElementById('sl-prod-name')!.textContent = p.name;
    document.getElementById('sl-prod-meta')!.textContent = `${p.sku} • ${p.sourceType === 'service' ? `Per ${p.unit}` : formatPackSummary(p)} • ${p.sourceType === 'company' ? p.manufacturer : p.sourceType === 'self_made' ? 'Self-Made' : p.sourceType === 'service' ? 'Service' : 'Local'}`;
    const ingSection = document.getElementById('sl-ingredients-section');
    const ingHeadingEl = document.getElementById('sl-ing-heading');
    const produceToggleBtn = document.getElementById('sl-produce-toggle-btn');
    const ingListEl = document.getElementById('sl-ingredients-list');
    const producePanel = document.getElementById('sl-produce-panel');
    const produceUnitEl = document.getElementById('sl-produce-unit');
    const produceDeductWrap = document.getElementById('sl-produce-deduct-wrap');
    if (producePanel) producePanel.classList.toggle('hidden', !(openProduce && p.sourceType === 'self_made'));
    if (ingSection) {
      const isSelfMade = p.sourceType === 'self_made';
      const isService = p.sourceType === 'service';
      const showSection = isSelfMade || isService;
      ingSection.classList.toggle('hidden', !showSection);
      if (ingHeadingEl) ingHeadingEl.textContent = isService ? 'Service • Materials' : 'Self-Made • Recipe';
      if (produceToggleBtn) produceToggleBtn.classList.toggle('hidden', !isSelfMade);
      if (showSection && ingListEl) {
        const ings = Array.isArray(p.ingredients) ? p.ingredients : [];
        if (produceUnitEl) produceUnitEl.textContent = p.unit || 'pcs';
        if (produceDeductWrap) produceDeductWrap.classList.toggle('hidden', ings.length === 0);
        ingListEl.innerHTML = ings.length
          ? ings.map((ing) => {
              const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId);
              const nm = ip?.name || ing.productName || 'Item';
              const u = ip?.unit || ing.unit || 'pcs';
              return `<div class="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-violet-200/60 dark:border-violet-900/40">
                <span class="font-bold text-slate-700 dark:text-slate-200 truncate">${escapeHtml(nm)}</span>
                <span class="text-slate-500 shrink-0"><b>${ing.qtyPerUnit}</b> ${escapeHtml(u)} / ${escapeHtml(p.unit)}${ip ? ` • <span class="text-[10px]">${ip.qty} avail</span>` : ''}</span>
              </div>`;
            }).join('')
          : `<p class="text-[11px] text-slate-500 dark:text-slate-400">No ${isService ? 'materials' : 'ingredients'} wired yet. Edit ${isService ? 'service' : 'product'} to link optional items.</p>`;
      }
    }
    document.getElementById('sl-in')!.textContent = String(Math.round(totalIn * 1000) / 1000);
    document.getElementById('sl-out')!.textContent = String(Math.round(totalOut * 1000) / 1000);
    document.getElementById('sl-adj')!.textContent = String(totalAdj);
    document.getElementById('sl-cur')!.textContent = `${p.qty} ${p.unit}`;
    const batchesEl = document.getElementById('sl-batches-list');
    if (batchesEl) {
      const batches = Array.isArray(p.batches) ? p.batches : [];
      batchesEl.innerHTML = batches.length
        ? batches.map(b => {
            const active = b.status === 'active' && Number(b.remainingQty) > 0.0005;
            return `<div class="p-2.5 rounded-xl border ${active ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'} flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-mono font-extrabold text-[11px]">${escapeHtml(b.batchCode)}</span>
                  <span class="px-1.5 py-0.5 rounded-full text-[8px] font-extrabold uppercase ${active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}">${escapeHtml(b.status)}</span>
                </div>
                <p class="text-[10px] text-slate-500 mt-0.5">${escapeHtml(b.purchaseDate)}${b.expiryDate ? ` • Exp ${escapeHtml(b.expiryDate)}` : ''} • Buy ${formatINR(b.purchaseRate)} • Sell ${formatINR(b.sellingRate)}</p>
              </div>
              <div class="text-right shrink-0">
                <p class="text-xs font-extrabold">${b.remainingQty}<span class="text-[10px] font-semibold text-slate-400">/${b.purchasedQty}</span></p>
                <p class="text-[9px] text-slate-400">${escapeHtml(p.unit)}</p>
              </div>
            </div>`;
          }).join('')
        : `<p class="text-center text-xs text-slate-400 py-3">No batches yet.</p>`;
    }
    document.getElementById('sl-history-list')!.innerHTML = hist.length ? hist.map(h => {
      const badge = (h.type === 'in' || h.type === 'return_in') ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : (h.type === 'out' || h.type === 'return_out') ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
      const label = h.type === 'adjusted' ? `Adjusted (${escapeHtml(h.from)} → ${escapeHtml(h.to)})` : `${escapeHtml(String(h.type || '').toUpperCase())} (${escapeHtml(h.qty)})`;
      return `<div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2 text-xs"><div class="min-w-0"><div class="flex items-center gap-1.5 flex-wrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${badge}">${label}</span>${h.batchCode ? `<span class="font-mono text-[9px] text-slate-400">${escapeHtml(h.batchCode)}</span>` : ''}</div><p class="text-[11px] text-slate-500 mt-1 break-words">${escapeHtml(h.note || '—')}</p></div><span class="text-[10px] text-slate-400 shrink-0">${escapeHtml(h.date)}</span></div>`;
    }).join('') : `<p class="text-center text-xs text-slate-400 py-4">No movements yet.</p>`;
    openModal('stock-ledger-modal');
    if (openProduce && p.sourceType === 'self_made') {
      setTimeout(() => (document.getElementById('sl-produce-qty') as HTMLInputElement | null)?.focus(), 60);
    }
  }
  function toggleProducePanel() {
    const panel = document.getElementById('sl-produce-panel');
    if (panel) panel.classList.toggle('hidden');
  }
  function submitProduceStock(e: Event) {
    e.preventDefault();
    const p: ProductRecord | undefined = (state.products as ProductRecord[]).find((x) => x.id === currentLedgerProdId);
    if (!p || p.sourceType !== 'self_made') return;
    const qty = Math.round((parseFloat((document.getElementById('sl-produce-qty') as HTMLInputElement | null)?.value || '0') || 0) * 1000) / 1000;
    if (qty <= 0) { showToast('Enter a valid produced quantity', 'error'); return; }
    const noteInput = (document.getElementById('sl-produce-note') as HTMLInputElement | null)?.value.trim() || '';
    const shouldDeduct = Boolean((document.getElementById('sl-produce-deduct') as HTMLInputElement | null)?.checked);
    const date = todayISO();
    const ings = Array.isArray(p.ingredients) ? p.ingredients : [];
    let totalIngCost = 0;
    if (shouldDeduct && ings.length > 0) {
      for (const ing of ings) {
        const ip = (state.products as ProductRecord[]).find((x) => x.id === ing.productId && x.id !== p.id);
        const deductQty = Math.round(Number(ing.qtyPerUnit || 0) * qty * 1000) / 1000;
        if (!ip || deductQty <= 0.0005) continue;
        const res = applyBatchSale(ip, deductQty, {
          date,
          note: `Produced ${qty} ${p.unit} of ${p.name}${noteInput ? ` • ${noteInput}` : ''}`,
        });
        totalIngCost += res.cogs;
      }
    }
    const unitCost = totalIngCost > 0
      ? Math.round((totalIngCost / qty) * 100) / 100
      : (p.avgPurchaseRate || p.purchaseRate || 0);
    addProductBatch(p, {
      purchaseDate: date,
      batchCode: generateBatchCode(date, p.batches, 'PROD'),
      purchaseRate: unitCost,
      sellingRate: p.sellingRate || p.price || 0,
      mrp: p.mrp || 0,
      qty,
      notes: noteInput || `Self-made production (${qty} ${p.unit})${shouldDeduct && ings.length ? ' • ingredients deducted' : ''}`,
    });
    saveState();
    renderStock();
    openStockLedgerModal(p.id);
    showToast(`Produced ${qty} ${p.unit} of ${p.name}`);
  }
  function openAdjustStockModal(id) {
    const p = state.products.find(x => x.id === id); if (!p) return;
    currentAdjustProdId = id;
    document.getElementById('adj-cur-qty')!.textContent = `${p.qty} ${p.unit}`;
    (document.getElementById('adj-new-qty') as HTMLInputElement).value = String(p.qty);
    (document.getElementById('adj-note') as HTMLInputElement).value = '';
    updateAdjDiff();
    openModal('adjust-stock-modal');
  }
  function updateAdjDiff() {
    const p = state.products.find(x => x.id === currentAdjustProdId); if (!p) return;
    const next = parseFloat((document.getElementById('adj-new-qty') as HTMLInputElement).value) || 0;
    const diff = Math.round((next - Number(p.qty)) * 1000) / 1000;
    document.getElementById('adj-diff-text')!.textContent = `Difference: ${diff >= 0 ? '+' : ''}${diff} ${p.unit}`;
  }
  function submitAdjustStock(e) {
    e.preventDefault();
    const p: ProductRecord | undefined = state.products.find(x => x.id === currentAdjustProdId);
    if (!p) return;
    const oldQty = Number(p.qty);
    const newQty = Math.max(0, Math.round((parseFloat((document.getElementById('adj-new-qty') as HTMLInputElement).value) || 0) * 1000) / 1000);
    const diff = Math.round((newQty - oldQty) * 1000) / 1000;
    const note = (document.getElementById('adj-note') as HTMLInputElement).value.trim() || 'Physical stock settled';
    if (diff > 0.0005) {
      addProductBatch(p, {
        purchaseDate: todayISO(),
        batchCode: generateBatchCode(todayISO(), p.batches, 'ADJ'),
        purchaseRate: p.avgPurchaseRate || p.purchaseRate || 0,
        sellingRate: p.sellingRate || p.price || 0,
        qty: diff,
        notes: note,
        skipLog: true,
      });
    } else if (diff < -0.0005) {
      applyBatchSale(p, Math.abs(diff), { date: todayISO(), party: note, skipLog: true });
    }
    p.stockHistory = p.stockHistory || [];
    p.stockHistory.unshift({ type: 'adjusted', qty: diff, from: oldQty, to: newQty, note, date: todayISO() });
    recomputeProductAggregates(p);
    saveState(); closeModal('adjust-stock-modal'); renderStock(); openStockLedgerModal(p.id); showToast('Stock settled!');
  }

  function renderBusinessProfile() {
    const el = document.getElementById('business-profile-full');
    if (!el) return;
    const b = state.business;
    const t = state.tax;
    const taxPillClass = t.enabled
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400';
    const taxStatusLabel = t.enabled ? `${escapeHtml(t.label)} ${t.rate}%` : 'Off';
    const taxModeLabel = t.mode === 'inclusive' ? 'Inclusive' : 'Exclusive';
    el.innerHTML = `
      <!-- BUSINESS CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-xl font-extrabold break-words">${escapeHtml(state.hasBusiness ? b.name : 'Personal Khata')}</h2>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white shrink-0">${state.hasBusiness ? 'Active' : 'Personal Mode'}</span>
            </div>
            <p class="text-xs text-emerald-100 mt-0.5">${escapeHtml(state.hasBusiness ? [b.address, b.city, b.pincode].filter(Boolean).join(' • ') || '—' : 'Set up business to unlock Sell & Stock')}</p>
            ${state.hasBusiness && b.mapUrl && /^https?:\/\//i.test(b.mapUrl)
              ? `<a href="${escapeHtml(b.mapUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white transition">
                  <svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><circle cx="12" cy="11" r="3" /></svg>
                  <span>Google Maps linked</span>
                </a>`
              : ''}
          </div>
          ${state.hasBusiness
            ? `<button type="button" onclick="openBusinessWizard(2)" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold shrink-0 transition cursor-pointer">
                <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                <span>Edit</span>
              </button>`
            : `<button type="button" onclick="openBusinessWizard(1)" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-bold shrink-0 shadow-sm transition cursor-pointer">
                <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                <span>Business Setup</span>
              </button>`}
        </div>
        <div class="p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Owner</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(b.ownerName || state.user?.name || '—')}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Phone</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(b.phone || '—')}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</p>
            <p class="text-sm font-bold mt-0.5 ${state.hasBusiness ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}">${state.hasBusiness ? `Active • ${bizOffersProducts() && bizOffersServices() ? 'Products & Services' : bizOffersProducts() ? 'Products' : 'Services'}` : 'Personal Mode'}</p>
          </div>
        </div>
      </div>

      ${state.hasBusiness ? `<!-- TAX DETAILS CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" /></svg>
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-extrabold break-words">Tax &amp; GST</h3>
                <span class="px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${taxPillClass}">${taxStatusLabel}</span>
              </div>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">Applied to bills</p>
            </div>
          </div>
          <button type="button" onclick="openTaxSetupModal()" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold shrink-0 transition cursor-pointer">
            <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
            <span>Edit</span>
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tax Label</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(t.label || 'GST')}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Rate</p>
            <p class="text-sm font-bold mt-0.5 break-words">${t.enabled ? `${escapeHtml(t.rate)}%` : 'Off'}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mode</p>
            <p class="text-sm font-bold mt-0.5 break-words">${t.enabled ? taxModeLabel : '—'}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">GSTIN / Tax No.</p>
            <p class="text-sm font-mono font-bold mt-0.5 break-words">${escapeHtml(t.number || '—')}</p>
          </div>
        </div>
      </div>` : ''}`;
  }
  function getCurrentDeviceId(): string {
    try {
      let id = localStorage.getItem('denapawna_device_id');
      if (!id) {
        id = 'dev_' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem('denapawna_device_id', id);
      }
      return id;
    } catch {
      return 'dev_local';
    }
  }
  function getCurrentDeviceInfo() {
    const ua = navigator.userAgent || '';
    const isTablet = /iPad|Tablet/i.test(ua);
    const isMobile = !isTablet && /Android|iPhone|iPod|Mobile/i.test(ua);
    const deviceType = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';
    let os = 'Unknown OS';
    if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';
    let browser = 'Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/OPR\//i.test(ua)) browser = 'Opera';
    else if (/Chrome\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua)) browser = 'Safari';
    return {
      id: getCurrentDeviceId(),
      deviceType,
      browser,
      os,
      label: `${browser} on ${os}`,
      lastActive: new Date().toISOString(),
    };
  }
  function formatRelativeActive(iso: string): string {
    if (!iso) return 'Active recently';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Active recently';
    const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
    if (diffSec < 60) return 'Active now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function getActiveDevicesList() {
    const current = getCurrentDeviceInfo();
    const others = (Array.isArray(state.activeDevices) ? state.activeDevices : []).filter(
      (d) => d && d.id && d.id !== current.id
    );
    return [{ ...current, isCurrent: true }, ...others.map((d) => ({ ...d, isCurrent: false }))];
  }
  function removeDevice(id: string) {
    if (!Array.isArray(state.activeDevices)) return;
    state.activeDevices = state.activeDevices.filter((d) => d.id !== id);
    saveState();
    renderUserProfile();
    showToast('Device removed');
  }
  function renderUserProfile() {
    const el = document.getElementById('user-profile-full');
    if (!el) return;
    const u = state.user || {};
    const initial = String(u.name || u.email || 'U').trim().charAt(0).toUpperCase();
    const devices = getActiveDevicesList();
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    const qrUrl = getUserQrUrl(u.email || '');
    const devicesHtml = devices.map((d) => {
      const icon = d.deviceType === 'mobile'
        ? `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>`
        : `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>`;
      return `
        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-9 h-9 rounded-xl ${d.isCurrent ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'} flex items-center justify-center shrink-0">
              ${icon}
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <p class="text-xs font-extrabold break-words">${escapeHtml(d.label || 'Unknown Device')}</p>
                ${d.isCurrent ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 shrink-0">This device</span>` : ''}
              </div>
              <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(d.isCurrent ? 'Active now' : formatRelativeActive(d.lastActive))}</p>
            </div>
          </div>
          ${d.isCurrent
            ? `<span class="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>Online</span>`
            : `<button type="button" onclick="removeDevice(${jsArg(d.id)})" class="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 text-[10px] font-bold shrink-0 transition cursor-pointer">Remove</button>`}
        </div>`;
    }).join('');
    el.innerHTML = `
      <!-- USER CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div class="p-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center gap-3.5">
          <div class="w-12 h-12 rounded-2xl bg-white/20 text-white flex items-center justify-center text-lg font-extrabold shrink-0">${escapeHtml(initial)}</div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-xl font-extrabold break-words">${escapeHtml(u.name || 'User')}</h2>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 text-white shrink-0">Active</span>
            </div>
            <p class="text-xs text-emerald-100 break-words mt-0.5">${escapeHtml(u.email || '—')}</p>
          </div>
          <button type="button" onclick="openUserProfileEditModal()" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold shrink-0 transition cursor-pointer">
            <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
            <span>Edit</span>
          </button>
        </div>
        <div class="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Full Name</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(u.name || '—')}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Email</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(u.email || '—')}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Mobile</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(u.phone || '—')}</p>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">WhatsApp</p>
            <p class="text-sm font-bold mt-0.5 break-words">${escapeHtml(u.whatsapp || '—')}</p>
          </div>
        </div>
      </div>

      <!-- PREFERENCES CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h3 class="text-sm font-extrabold">Personal Udhaar</h3>
            <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${userDirectTxEnabled() ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}">${userDirectTxEnabled() ? 'Enabled' : 'Off'}</span>
          </div>
          <p class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Loans, pay &amp; collect without items — manage in a modal.</p>
        </div>
        <button type="button" onclick="openPersonalUdhaarModal()" class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold shrink-0 transition cursor-pointer">${userDirectTxEnabled() ? 'Manage' : 'Enable'}</button>
      </div>

      <!-- USER QR CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-extrabold">Your User QR</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Scan to link you</p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 shrink-0">QR ID</span>
        </div>
        <div class="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
          <div id="user-qr" class="w-36 h-36 rounded-2xl bg-white p-2 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
            ${qrUrl ? '' : '<span class="text-[10px] font-semibold text-slate-400 text-center">Sign in to<br/>generate QR</span>'}
          </div>
          <div class="min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <p class="text-sm font-extrabold break-words">${escapeHtml(u.name || 'User')}</p>
            <p class="text-xs font-bold text-emerald-700 dark:text-emerald-300 break-all">${escapeHtml(u.email || '—')}</p>
            <p class="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">Scan to add as party or observer.</p>
            <div class="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
              <button type="button" onclick="shareUserQrSticker()" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer">Share</button>
              <button type="button" onclick="downloadUserQrSticker()" class="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold transition cursor-pointer">Download 4×6 Sticker</button>
            </div>
          </div>
        </div>
      </div>

      ${scannedUserResult ? `
      <!-- FETCHED USER BY QR -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 shadow-sm p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-extrabold">User Fetched by QR</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Resolved from the scanned profile QR</p>
          </div>
          <button type="button" onclick="clearScannedUser()" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold shrink-0 transition cursor-pointer">Clear</button>
        </div>
        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-3 min-w-0">
          <span class="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs font-extrabold shrink-0">${escapeHtml((scannedUserResult.name || scannedUserResult.email).trim().charAt(0).toUpperCase())}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <p class="text-sm font-bold break-words">${escapeHtml(scannedUserResult.name)}</p>
              <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold ${scannedUserResult.isRegistered ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'}">${scannedUserResult.isRegistered ? 'Registered' : 'Not Registered'}</span>
            </div>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(scannedUserResult.email)}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" onclick="startEntryWithScannedUser()" class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition cursor-pointer">Add Entry</button>
          <button type="button" onclick="addScannedUserAsObserver()" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition cursor-pointer">Add Observer</button>
        </div>
      </div>` : ''}

      <!-- LOGGED DEVICES CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-extrabold">Logged Devices</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400">Signed-in devices</p>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 shrink-0">${devices.length} active</span>
        </div>
        <div class="space-y-2">
          ${devicesHtml}
        </div>
      </div>

      <!-- DATA BACKUP & RESTORE CARD -->
      <div class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <h3 class="text-sm font-extrabold break-words">Data Backup</h3>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${state.transactions.length} entries • ${state.products.length} items • ${(state.parties || []).length} parties</p>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">JSON</span>
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button type="button" onclick="exportKhataBackup()" class="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer">Backup JSON</button>
          <button type="button" onclick="triggerRestoreBackup()" class="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer">Restore</button>
        </div>
        <input id="backup-restore-input" type="file" accept="application/json,.json" class="hidden" onchange="handleRestoreBackupFile(this)" />
      </div>`;

    userQrCleanup?.();
    userQrCleanup = undefined;
    if (qrUrl) userQrCleanup = mountUserQr(document.getElementById('user-qr'), qrUrl, 136);
  }

  // USER QR: SHARE PROFILE IDENTITY & FETCH USERS BY SCANNING
  function openUserQrScanner(target: 'profile' | 'tx' | 'observer' = 'profile') {
    userQrScanTarget = target;
    window.dispatchEvent(new Event(USER_QR_OPEN_EVENT));
  }
  function getUserStickerOptions() {
    const email = String(state.user?.email || '').trim().toLowerCase();
    const url = getUserQrUrl(email);
    if (!url) return null;
    const hasBiz = Boolean(state.hasBusiness && String(state.business?.name || '').trim());
    return {
      name: String(state.user?.name || nameFromEmail(email)),
      email,
      url,
      hasBusiness: hasBiz,
      business: hasBiz
        ? {
            name: String(state.business?.name || '').trim(),
            phone: String(state.business?.phone || '').trim(),
            address: String(state.business?.address || '').trim(),
            city: String(state.business?.city || '').trim(),
            pincode: String(state.business?.pincode || '').trim(),
            taxLabel: String(state.tax?.label || 'GST').trim(),
            taxNumber: state.tax?.enabled ? String(state.tax?.number || '').trim() : '',
          }
        : null,
    };
  }
  async function shareUserQrSticker() {
    const opts = getUserStickerOptions();
    if (!opts) { showToast('Sign in to generate your QR sticker', 'error'); return; }
    try {
      const jpgBlob = await createUserStickerJpgBlob(opts);
      const filename = getUserStickerFilename(opts.email, 'jpg', opts.hasBusiness);
      const file = new File([jpgBlob], filename, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: opts.hasBusiness && opts.business?.name
            ? `${opts.business.name} — Denapawna Business QR`
            : `${opts.name} — Denapawna Personal QR`,
          text: opts.hasBusiness && opts.business?.name
            ? `Scan to connect with ${opts.business.name} on Denapawna`
            : 'Scan my Denapawna user QR to add me easily',
        });
        return;
      }
      // File sharing unavailable on this browser: download the JPG instead.
      const jpgUrl = URL.createObjectURL(jpgBlob);
      const a = document.createElement('a');
      a.href = jpgUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(jpgUrl), 1000);
      showToast('Sticker JPG downloaded');
    } catch (err) {
      if ((err as any)?.name === 'AbortError') return;
      console.warn('User QR sticker share failed:', err);
      showToast('Could not share sticker. Try again.', 'error');
    }
  }
  async function downloadUserQrSticker() {
    const opts = getUserStickerOptions();
    if (!opts) { showToast('Sign in to generate your QR sticker', 'error'); return; }
    try {
      await downloadUserStickerPng(opts);
      showToast('4×6 sticker downloaded');
    } catch (err) {
      console.warn('User QR sticker download failed:', err);
      showToast('Could not download sticker. Try again.', 'error');
    }
  }
  function clearScannedUser() {
    scannedUserResult = null;
    renderUserProfile();
  }
  function startEntryWithScannedUser() {
    if (!scannedUserResult) return;
    if (isSelfEmail(scannedUserResult.email)) {
      showToast('You cannot select yourself for this entry', 'error');
      return;
    }
    openActiveLedgerModal();
    selectUserSuggestion('tx', scannedUserResult.name, scannedUserResult.email, scannedUserResult.isRegistered);
  }
  function addScannedUserAsObserver() {
    if (!scannedUserResult) return;
    if (isSelfEmail(scannedUserResult.email)) {
      showToast('You cannot add yourself as an observer', 'error');
      return;
    }
    openObserverModal();
    selectUserSuggestion('observer', scannedUserResult.name, scannedUserResult.email, scannedUserResult.isRegistered);
  }
  async function handleUserQrScanned(raw: string, parsedEmail: string | null) {
    const email = parsedEmail || parseUserQrValue(raw);
    if (!email) {
      showToast('That QR code does not contain a Denapawna user.', 'error');
      return;
    }
    await refreshRegisteredProfiles();
    const resolved = await lookupUserByEmail(email);
    if (userQrScanTarget === 'tx' || userQrScanTarget === 'observer') {
      if (userQrScanTarget === 'tx' && isSelfEmail(resolved.email)) {
        showToast('You cannot select yourself for this entry', 'error');
        return;
      }
      selectUserSuggestion(userQrScanTarget, resolved.name, resolved.email, resolved.isRegistered);
      showToast(`User fetched: ${resolved.name}`);
      return;
    }
    scannedUserResult = resolved;
    if (currentView === 'profile') renderUserProfile();
    else switchView('profile');
    showToast(isSelfEmail(resolved.email) ? 'This is your own user QR' : `User fetched: ${resolved.name}`);
  }
  function handleUserQrDeepLink() {
    try {
      const params = new URLSearchParams(window.location.search);
      const email = parseUserQrValue(params.get('user') || '');
      if (!email) return;
      window.history.replaceState({}, document.title, window.location.pathname);
      void refreshRegisteredProfiles().then(() => lookupUserByEmail(email)).then((resolved) => {
        scannedUserResult = resolved;
        switchView('profile');
        showToast(`User fetched: ${resolved.name}`);
      });
    } catch {}
  }

  function renderObservers() {
    const container = document.getElementById('observers-list');
    if (!container) return;
    const searchEl = document.getElementById('observers-search') as HTMLInputElement | null;
    const q = ((searchEl && searchEl.value) || '').toLowerCase().trim();
    const list = (Array.isArray(state.observers) ? state.observers : []).filter(o =>
      !q || `${o.name || ''} ${o.contact || ''} ${o.role || ''}`.toLowerCase().includes(q)
    );
    if (!list.length) {
      container.innerHTML = `<div class="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">${q ? 'No matching observers found.' : 'No observers yet. Tap <b>Add</b> to give a user view-only access in their Monitored Khatas.'}</div>`;
      return;
    }
    container.innerHTML = list.map(o => `
      <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs font-extrabold shrink-0">${escapeHtml((o.name || '?').trim().charAt(0).toUpperCase())}</div>
          <div class="min-w-0">
            <p class="text-sm font-bold break-words">${escapeHtml(o.name)}</p>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 break-words">${escapeHtml(o.contact)}${o.addedAt ? ` • Added ${escapeHtml(o.addedAt)}` : ''}</p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">${escapeHtml(o.role || 'Observer')}</span>
          <button type="button" onclick="removeObserver('${escapeHtml(o.id)}')" aria-label="Remove observer" class="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center transition cursor-pointer">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
          </button>
        </div>
      </div>`).join('');
  }
  function onObserverEmailInput() {
    if (userSuggestionBlurTimers.observer) { clearTimeout(userSuggestionBlurTimers.observer); userSuggestionBlurTimers.observer = null; }
    stripPastedGmailSuffix(document.getElementById('obs-contact') as HTMLInputElement | null);
    const nameEl = document.getElementById('obs-name') as HTMLInputElement | null;
    const regEl = document.getElementById('obs-registered') as HTMLInputElement | null;
    if (nameEl) nameEl.value = '';
    if (regEl) regEl.value = 'false';
    renderEmailLookupStatus(document.getElementById('obs-user-status'), 'hidden');
    renderUserSuggestions('observer');
  }
  function onObserverEmailBlur() {
    if (userSuggestionBlurTimers.observer) clearTimeout(userSuggestionBlurTimers.observer);
    userSuggestionBlurTimers.observer = setTimeout(() => {
      userSuggestionBlurTimers.observer = null;
      hideUserSuggestions('observer');
      const emailEl = document.getElementById('obs-contact') as HTMLInputElement | null;
      if (!String(emailEl?.value || '').trim()) {
        onObserverEmailInput();
        return;
      }
      void resolveUserEmailField({
        emailInputId: 'obs-contact',
        nameInputId: 'obs-name',
        registeredInputId: 'obs-registered',
        statusId: 'obs-user-status',
        excludeSelf: false,
      });
    }, 150);
  }
  function clearSelectedObserver() {
    if (userSuggestionBlurTimers.observer) { clearTimeout(userSuggestionBlurTimers.observer); userSuggestionBlurTimers.observer = null; }
    const nameEl = document.getElementById('obs-name') as HTMLInputElement | null;
    const contactEl = document.getElementById('obs-contact') as HTMLInputElement | null;
    const regEl = document.getElementById('obs-registered') as HTMLInputElement | null;
    if (nameEl) nameEl.value = '';
    if (contactEl) contactEl.value = '';
    if (regEl) regEl.value = 'false';
    hideUserSuggestions('observer');
    renderEmailLookupStatus(document.getElementById('obs-user-status'), 'hidden');
  }
  function openObserverModal() {
    clearSelectedObserver();
    refreshRegisteredProfiles();
    openModal('observer-modal');
    setTimeout(() => (document.getElementById('obs-contact') as HTMLInputElement | null)?.focus(), 50);
  }
  async function submitObserver(e) {
    e.preventDefault();
    const role = 'Observer';
    hideUserSuggestions('observer');
    const resolved = await resolveUserEmailField({
      emailInputId: 'obs-contact',
      nameInputId: 'obs-name',
      registeredInputId: 'obs-registered',
      statusId: 'obs-user-status',
      excludeSelf: true,
    });
    if (!resolved.ok || !resolved.name || !resolved.email) {
      if (resolved.error) showToast(resolved.error, 'error');
      (document.getElementById('obs-contact') as HTMLInputElement | null)?.focus();
      return;
    }
    const name = resolved.name;
    const contact = resolved.email;
    const isRegistered = Boolean(resolved.isRegistered);
    if (!isRegistered) upsertContact(name, contact);
    if (!Array.isArray(state.observers)) state.observers = [];
    if (state.observers.some(o => String(o.contact || '').trim().toLowerCase() === contact)) {
      showToast('This user is already an observer');
      return;
    }
    state.observers.unshift({ id: uid(), name, contact, role, addedAt: todayISO() });
    saveState();
    closeModal('observer-modal');
    renderObservers();
    showToast('Observer added!');
  }
  function removeObserver(id) {
    if (!Array.isArray(state.observers)) return;
    state.observers = state.observers.filter(o => o.id !== id);
    saveState();
    renderObservers();
    showToast('Observer removed');
  }
  function getAllMonitoredKhatas() {
    const myEmail = String(state.user?.email || '').trim().toLowerCase();
    const sharedFromObservers = (Array.isArray(state.observers) ? state.observers : [])
      .filter(o => myEmail && String(o.contact || '').trim().toLowerCase() === myEmail && state.hasBusiness && state.business?.name)
      .map(o => ({
        id: `obs_${o.id}`,
        name: state.business.name,
        ownerName: String(state.business?.ownerName || state.user?.name || '').trim(),
        contact: state.business.phone || state.business.address || 'Observer Access',
        addedAt: o.addedAt || '',
        role: o.role || 'Observer',
        transactions: Array.isArray(state.transactions) ? state.transactions : [],
        fromObserver: true,
      }));
    const myLedgerEntries = myEmail
      ? (Array.isArray(state.transactions) ? state.transactions : [])
          .filter(t => String(t?.partyEmail || '').trim().toLowerCase() === myEmail)
      : [];
    const myLedger = myLedgerEntries.length ? [{
      id: `my_ledger_${myEmail}`,
      name: 'My Ledger',
      ownerName: String(state.user?.name || nameFromEmail(myEmail)),
      contact: myEmail,
      addedAt: '',
      role: 'My Entries',
      transactions: myLedgerEntries,
      fromObserver: false,
      fromMyLedger: true,
    }] : [];
    const saved = (Array.isArray(state.monitoredKhatas) ? state.monitoredKhatas : []).map(k => ({
      ...k,
      name: String(k.businessName || k.business?.name || k.name || '').trim() || 'Business Khata',
      ownerName: String(k.ownerName || k.owner?.name || k.business?.ownerName || '').trim(),
      transactions: Array.isArray(k.transactions) ? k.transactions : [],
      fromObserver: false,
    }));
    return [...sharedKhatas, ...myLedger, ...sharedFromObservers, ...saved];
  }
  function openMonitoredKhata(id: string) {
    activeMonitoredKhataId = id;
    monitoredTab = 'all';
    const searchEl = document.getElementById('monitored-search') as HTMLInputElement | null;
    if (searchEl) searchEl.value = '';
    closeDrawer();
    switchView('monitored');
  }
  function setMonitoredTab(tab: 'all' | 'in' | 'out') {
    monitoredTab = tab;
    renderMonitoredKhatas();
  }
  function renderMonitoredKhatas() {
    const all = getAllMonitoredKhatas();
    const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
    document.querySelectorAll('[data-monitored-count]').forEach((el) => {
      const node = el as HTMLElement;
      node.textContent = String(all.length);
      node.className = `px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${all.length ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`;
    });
    document.querySelectorAll('[data-monitored-nav-list]').forEach((el) => {
      if (!all.length) {
        (el as HTMLElement).innerHTML = `<p class="px-3 py-1 text-[11px] text-slate-400">No monitored khatas yet</p>`;
        return;
      }
      (el as HTMLElement).innerHTML = all.map(k => {
        const active = currentView === 'monitored' && activeMonitoredKhataId === k.id;
        return `
          <button type="button" onclick="openMonitoredKhata(${jsArg(k.id)})" class="w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-xl transition cursor-pointer ${active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}">
            <span class="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-[11px] font-extrabold shrink-0">${escapeHtml((k.name || '?').trim().charAt(0).toUpperCase())}</span>
            <span class="min-w-0 flex-1">
              <span class="block text-xs font-bold break-words">${escapeHtml(k.name)}</span>
              <span class="block text-[10px] text-slate-400 break-words">${escapeHtml(k.ownerName ? `Owner: ${k.ownerName}` : (k.contact || 'Read Only'))}</span>
            </span>
          </button>`;
      }).join('');
    });

    const viewEl = document.getElementById('view-monitored');
    if (!viewEl) return;
    const selected = all.find(k => k.id === activeMonitoredKhataId) || all[0] || null;
    if (selected) activeMonitoredKhataId = selected.id;

    const titleEl = viewEl.querySelector('header h2');
    const subEl = viewEl.querySelector('header p');
    if (titleEl) titleEl.textContent = selected ? selected.name : 'Monitored Khata';
    if (subEl) {
      const parts: string[] = ['Read-only'];
      if (selected?.fromMyLedger) parts.push(`Entries linked to ${selected.contact}`);
      else if (selected?.ownerName) parts.push(`Owner: ${selected.ownerName}`);
      else if (selected?.contact) parts.push(selected.contact);
      subEl.textContent = selected ? parts.join(' • ') : 'Read-only observer view';
    }

    const tAll = document.getElementById('mon-tab-all-btn');
    const tIn = document.getElementById('mon-tab-in-btn');
    const tOut = document.getElementById('mon-tab-out-btn');
    if (tAll) tAll.className = `py-2 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${monitoredTab === 'all' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}`;
    if (tIn) tIn.className = `py-2 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${monitoredTab === 'in' ? 'bg-white dark:bg-slate-900 text-rose-600 shadow-sm' : 'text-slate-500'}`;
    if (tOut) tOut.className = `py-2 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${monitoredTab === 'out' ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-sm' : 'text-slate-500'}`;

    const today = todayISO();
    const dateEl = document.getElementById('mon-snapshot-date');
    if (dateEl) dateEl.textContent = `Today • ${today}`;
    const txs = selected && Array.isArray(selected.transactions) ? selected.transactions : [];
    const todayIn = txs.filter(t => !t.isDueSettlement && t.type === 'in' && t.date === today).reduce((s, t) => s + Number(t.amount || 0), 0);
    const todayOut = txs.filter(t => !t.isDueSettlement && t.type === 'out' && t.date === today).reduce((s, t) => s + Number(t.amount || 0), 0);
    const todayNet = txs.filter(t => t.date === today).reduce((s, t) => s + getTxLedgerSign(t) * Number(t.amount || 0), 0);
    const mIn = document.getElementById('mon-kpi-in'); if (mIn) mIn.textContent = formatINR(todayIn);
    const mOut = document.getElementById('mon-kpi-out'); if (mOut) mOut.textContent = formatINR(todayOut);
    const mNet = document.getElementById('mon-kpi-net');
    if (mNet) {
      mNet.textContent = formatINR(todayNet);
      mNet.className = `text-xs sm:text-base font-extrabold mt-0.5 break-words ${todayNet < 0 ? 'text-rose-600 dark:text-rose-400' : todayNet > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}`;
    }

    const container = document.getElementById('monitored-list');
    if (!container) return;
    if (!selected) {
      container.innerHTML = `<div class="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">No monitored khatas yet. Shared khatas appear here.</div>`;
      return;
    }

    const indexed = txs.map((tx, idx) => ({ tx, idx }));
    indexed.sort((a, b) => {
      const da = String(a.tx.date || '');
      const db = String(b.tx.date || '');
      if (da !== db) return da.localeCompare(db);
      return b.idx - a.idx;
    });
    let running = 0;
    const withBal = indexed.map(({ tx }) => {
      const amt = Number(tx.amount || 0);
      running += getTxLedgerSign(tx) * amt;
      return { tx, runningBalance: running };
    });
    withBal.reverse();

    const searchEl = document.getElementById('monitored-search') as HTMLInputElement | null;
    const q = ((searchEl && searchEl.value) || '').toLowerCase().trim();
    const list = withBal.filter(({ tx }) => {
      if (monitoredTab !== 'all' && tx.type !== monitoredTab) return false;
      if (!q) return true;
      const part = formatTxParticulars(tx);
      return `${tx.party || ''} ${part} ${tx.notes || ''} ${tx.mode || ''} ${tx.date || ''}`.toLowerCase().includes(q);
    });
    if (!list.length) {
      const label = monitoredTab === 'in' ? 'purchase ' : monitoredTab === 'out' ? 'sell ' : '';
      container.innerHTML = `<div class="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">${q ? 'No matching entries.' : `No ${label}entries in this khata yet.`}</div>`;
      return;
    }
    container.innerHTML = list.map(({ tx: t, runningBalance }) => {
      const part = formatTxParticulars(t);
      const modeShort = formatTxModeShort(t);
      const isIn = t.type === 'in';
      const isPlus = getTxLedgerSign(t) > 0;
      const showAllMeta = monitoredTab === 'all';
      return `
        <div class="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 min-w-0">
              ${showAllMeta && !t.isDueSettlement ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${isPlus ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300' : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'}">${isIn ? 'PURCHASE' : 'SELL'}</span>` : ''}
              ${t.isDueSettlement ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">${isPlus ? 'COLLECTED' : 'PAID'}</span>` : ''}
              <p class="text-sm font-bold break-words">${escapeHtml(t.party)}</p>
            </div>
            <p class="text-[11px] text-slate-500 break-words">${escapeHtml(formatEntryDateTime(t.date, t.time))}${modeShort ? ` • ${escapeHtml(modeShort)}` : ''}${part ? ` • ${escapeHtml(part)}` : ''}</p>
          </div>
          <div class="text-right shrink-0">
            <p class="whitespace-nowrap text-sm font-extrabold ${isPlus ? 'text-emerald-600' : 'text-rose-600'}">${isPlus ? '+' : '-'}${formatINR(t.amount)}</p>
            ${showAllMeta ? `<p class="text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap mt-0.5">Bal: <span class="${runningBalance >= 0 ? 'text-slate-700 dark:text-slate-200' : 'text-rose-600 dark:text-rose-400'}">${formatINR(runningBalance)}</span></p>` : ''}
          </div>
        </div>`;
    }).join('');
  }
  function removeMonitoredKhata(id) {
    if (!Array.isArray(state.monitoredKhatas)) return;
    state.monitoredKhatas = state.monitoredKhatas.filter(k => k.id !== id);
    saveState();
    renderMonitoredKhatas();
    showToast('Monitored khata removed');
  }

  // CUSTOMERS & SUPPLIERS (USER-WISE LEDGER, DUES & STATS)
  type PartyKind = 'customers' | 'suppliers';
  const PARTY_META: Record<PartyKind, {
    title: string; singular: string; totalLabel: string; type: string; badgeActive: string;
    gradient: string; button: string; subtext: string;
  }> = {
    customers: { title: 'Customers', singular: 'Customer', totalLabel: 'Sold', type: 'out', badgeActive: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300', gradient: 'from-emerald-600 to-teal-600', button: 'bg-emerald-600 hover:bg-emerald-700', subtext: 'text-emerald-100' },
    suppliers: { title: 'Suppliers', singular: 'Supplier', totalLabel: 'Purchased', type: 'in', badgeActive: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300', gradient: 'from-rose-600 to-pink-600', button: 'bg-rose-600 hover:bg-rose-700', subtext: 'text-rose-100' },
  };
  const normalizePartyText = (v: any) => String(v || '').trim().toLowerCase();
  const jsArg = (s: string) => escapeHtml(JSON.stringify(String(s ?? '')));
  function resolvePartyKey(t: any): string {
    const email = normalizePartyText(t?.partyEmail);
    if (email) return email;
    const name = normalizePartyText(t?.party);
    if (!name) return 'unknown';
    const byName = (Array.isArray(state.parties) ? state.parties : [])
      .find((p: any) => normalizePartyText(p?.name) === name && normalizePartyText(p?.email));
    if (byName) return normalizePartyText(byName.email);
    const contact = (Array.isArray(state.contacts) ? state.contacts : [])
      .find((c: any) => normalizePartyText(c?.name) === name && normalizePartyText(c?.email));
    if (contact) return normalizePartyText(contact.email);
    return name;
  }

  function getPartiesByKind(kind: PartyKind) {
    const wantedType = PARTY_META[kind].type;
    const txs = Array.isArray(state.transactions) ? state.transactions : [];
    const manualParties = (Array.isArray(state.parties) ? state.parties : []).filter((p: any) => p?.kind === kind);
    const registeredMap = getRegisteredUserMap();
    const sum = (arr: any[]) => arr.reduce((s, t) => s + Number(t.amount || 0), 0);
    const entries = new Map<string, { key: string; manualName: string; manualNotes: string; manual: boolean }>();
    manualParties.forEach((p: any) => {
      const key = normalizePartyText(p?.email) || normalizePartyText(p?.name);
      if (!key) return;
      entries.set(key, {
        key,
        manualName: String(p?.name || '').trim(),
        manualNotes: String(p?.notes || '').trim(),
        manual: true,
      });
    });
    txs.forEach((t: any) => {
      if (t?.isDueSettlement || t?.type !== wantedType) return;
      const key = resolvePartyKey(t);
      if (!entries.has(key)) entries.set(key, { key, manualName: '', manualNotes: '', manual: false });
    });
    const getTxDueBase = (t: any) => t?.creditAmount !== undefined ? Math.max(0, Number(t.creditAmount) || 0) : Number(t?.amount || 0);
    const dueType = kind === 'customers' ? 'out' : 'in';
    txs.forEach((t: any) => {
      if (t?.isDueSettlement || t?.type !== dueType) return;
      if (getTxDueBase(t) - Number(t.settledAmount || 0) <= 0.004) return;
      const key = resolvePartyKey(t);
      if (!entries.has(key)) entries.set(key, { key, manualName: '', manualNotes: '', manual: false });
    });
    return Array.from(entries.values()).map(info => {
      const allTx = txs.filter((t: any) => resolvePartyKey(t) === info.key);
      const kindTx = allTx.filter((t: any) => !t?.isDueSettlement && t.type === wantedType);
      const inTx = allTx.filter((t: any) => !t?.isDueSettlement && t.type === 'in');
      const outTx = allTx.filter((t: any) => !t?.isDueSettlement && t.type === 'out');
      const dated = allTx.filter((t: any) => t.date).sort((a: any, b: any) => String(b.date).localeCompare(String(a.date)));
      const latest = dated[0] || allTx[0];
      const totalIn = sum(inTx);
      const totalOut = sum(outTx);
      const latestName = String(latest?.party || '').trim();
      const fallbackName = info.key.includes('@') ? nameFromEmail(info.key) : info.key;
      const displayName = latestName && !latestName.includes('@') ? latestName : fallbackName;
      const name = info.manualName || registeredMap.get(info.key)?.name || displayName || 'Unknown';
      const net = allTx.reduce((s: number, t: any) => s + getTxLedgerSign(t) * Number(t.amount || 0), 0);
      return {
        key: info.key,
        name: name || 'Unknown',
        email: info.key.includes('@') ? info.key : String(allTx.find((t: any) => t.partyEmail)?.partyEmail || '').trim(),
        notes: info.manualNotes,
        manual: info.manual,
        entries: allTx.length,
        kindEntries: kindTx.length,
        inCount: inTx.length,
        outCount: outTx.length,
        totalIn,
        totalOut,
        totalKind: sum(kindTx),
        net,
        lastDate: String(dated[0]?.date || ''),
        txs: allTx,
      };
    }).sort((a, b) => b.totalKind - a.totalKind || b.kindEntries - a.kindEntries || a.name.localeCompare(b.name));
  }

  // DUE SETTLEMENT (OLDEST DATE FIRST, ONE ENTRY AT A TIME)
  function getPendingDues(kind: PartyKind, key: string) {
    const dueType = kind === 'customers' ? 'out' : 'in';
    const txs = Array.isArray(state.transactions) ? state.transactions : [];
    const indexed = txs.map((tx: any, idx: number) => ({ tx, idx }))
      .filter(({ tx }) => !tx?.isDueSettlement && tx?.type === dueType && resolvePartyKey(tx) === key);
    indexed.sort((a, b) => {
      const da = dateTimeKey(a.tx.date, a.tx.time);
      const db = dateTimeKey(b.tx.date, b.tx.time);
      if (da !== db) return da.localeCompare(db);
      return b.idx - a.idx;
    });
    const round2 = (n: number) => Math.round(n * 100) / 100;
    return indexed.map(({ tx }) => {
      const amount = tx?.creditAmount !== undefined ? Math.max(0, Number(tx.creditAmount) || 0) : Number(tx.amount || 0);
      const settled = Number(tx.settledAmount || 0);
      return { tx, date: String(tx.date || ''), amount, settled, remaining: round2(Math.max(0, amount - settled)) };
    }).filter(e => e.remaining > 0.004);
  }
  function allocateFIFO(dues: ReturnType<typeof getPendingDues>, amount: number) {
    const round2 = (n: number) => Math.round(n * 100) / 100;
    let left = Math.max(0, Number(amount) || 0);
    const allocations: Array<{ txId: string; amount: number; date: string; full: boolean; entryAmount: number }> = [];
    for (const entry of dues) {
      if (left <= 0.004) break;
      const take = round2(Math.min(left, entry.remaining));
      if (take <= 0.004) continue;
      allocations.push({ txId: entry.tx.id, amount: take, date: entry.date, full: take + 0.004 >= entry.remaining, entryAmount: entry.amount });
      left = round2(left - take);
    }
    return { allocations, total: round2(allocations.reduce((s, a) => s + a.amount, 0)), leftover: Math.max(0, left) };
  }
  function getDuePaymentsTotal() {
    return Math.round(duePaymentRows.reduce((s, r) => s + (Number(r.amount) || 0), 0) * 100) / 100;
  }
  function renderDuePaymentRows() {
    const wrap = document.getElementById('due-payments-list');
    if (!wrap) return;
    wrap.className = 'space-y-2.5';
    wrap.innerHTML = duePaymentRows.map((row, idx) => `
      <div class="pm-card !rounded-2xl overflow-hidden">
        <div class="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-7 h-7 rounded-xl pm-soft-card flex items-center justify-center shrink-0">
              <svg class="w-3.5 h-3.5 pm-accent-text" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2.5" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></svg>
            </span>
            <div class="min-w-0">
              <p class="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 leading-tight">Payment ${idx + 1}</p>
              <p class="text-[9px] font-semibold text-slate-400 leading-tight mt-0.5">${escapeHtml(formatBillDateTime(row.date, row.time))}</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">${escapeHtml(row.mode)}</span>
            ${duePaymentRows.length > 1 ? `<button type="button" onclick="removeDuePaymentRow(${idx})" aria-label="Remove payment" class="w-7 h-7 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center text-sm leading-none shrink-0 transition cursor-pointer">&times;</button>` : ''}
          </div>
        </div>
        <div class="p-3 grid grid-cols-2 gap-2.5">
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="due-pay-date-${idx}">Date</label>
            <input id="due-pay-date-${idx}" type="date" value="${escapeHtml(row.date)}" onchange="updateDuePaymentRow(${idx}, 'date', this.value)" aria-label="Payment date" required class="pm-field !px-2 !py-1.5 !text-[11px] min-w-0" />
          </div>
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="due-pay-time-${idx}">Time</label>
            <input id="due-pay-time-${idx}" type="time" value="${escapeHtml(row.time)}" onchange="updateDuePaymentRow(${idx}, 'time', this.value)" aria-label="Payment time" required class="pm-field !px-2 !py-1.5 !text-[11px] min-w-0" />
          </div>
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="due-pay-mode-${idx}">Mode</label>
            <select id="due-pay-mode-${idx}" onchange="updateDuePaymentRow(${idx}, 'mode', this.value)" aria-label="Payment mode" class="pm-field !px-2 !py-1.5 !text-[11px] !font-extrabold">
              ${DUE_PAYMENT_MODE_OPTIONS.map(m => `<option value="${escapeHtml(m)}" ${row.mode === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
            </select>
          </div>
          <div class="min-w-0">
            <label class="pm-label !mb-1 !text-[9px] !uppercase !tracking-wider" for="due-pay-amount-${idx}">Amount</label>
            <div class="relative">
              <span class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-extrabold pm-accent-text">₹</span>
              <input id="due-pay-amount-${idx}" type="number" step="0.01" min="0.01" value="${row.amount > 0 ? row.amount : ''}" oninput="updateDuePaymentRow(${idx}, 'amount', this.value)" placeholder="0" aria-label="Payment amount" required class="pm-field !pl-6 !px-2 !py-1.5 !text-xs !font-extrabold !text-right" />
            </div>
          </div>
        </div>
      </div>`).join('');
  }
  function addDuePaymentRow() {
    const kind = (document.getElementById('due-kind') as HTMLInputElement | null)?.value === 'suppliers' ? 'suppliers' : 'customers';
    const key = (document.getElementById('due-key') as HTMLInputElement | null)?.value || '';
    const pendingTotal = getPendingDues(kind, key).reduce((s, d) => s + d.remaining, 0);
    const rem = Math.max(0, Math.round((pendingTotal - getDuePaymentsTotal()) * 100) / 100);
    duePaymentRows.push({ date: todayISO(), time: nowTimeHHMM(), mode: dueMode || 'Cash', amount: rem });
    renderDuePaymentRows();
    updateDuePreview();
  }
  function updateDuePaymentRow(idx: number, field: 'date' | 'time' | 'mode' | 'amount', val: string) {
    const row = duePaymentRows[idx];
    if (!row) return;
    if (field === 'amount') row.amount = Math.max(0, parseFloat(val) || 0);
    else if (field === 'date') row.date = val;
    else if (field === 'time') row.time = cleanTime(val) || nowTimeHHMM();
    else { row.mode = DUE_PAYMENT_MODE_OPTIONS.includes(val) ? val : 'Cash'; dueMode = row.mode; }
    updateDuePreview();
  }
  function removeDuePaymentRow(idx: number) {
    if (duePaymentRows.length <= 1) return;
    duePaymentRows.splice(idx, 1);
    renderDuePaymentRows();
    updateDuePreview();
  }
  function fillFullDueAmount() {
    const kind = (document.getElementById('due-kind') as HTMLInputElement | null)?.value === 'suppliers' ? 'suppliers' : 'customers';
    const key = (document.getElementById('due-key') as HTMLInputElement | null)?.value || '';
    const pendingTotal = Math.round(getPendingDues(kind, key).reduce((s, d) => s + d.remaining, 0) * 100) / 100;
    if (pendingTotal > 0) {
      duePaymentRows = [{ date: duePaymentRows[0]?.date || todayISO(), time: duePaymentRows[0]?.time || nowTimeHHMM(), mode: duePaymentRows[0]?.mode || 'Cash', amount: pendingTotal }];
      renderDuePaymentRows();
      updateDuePreview();
    }
  }
  function openDueModal(kind: PartyKind, key: string) {
    const party = getPartiesByKind(kind).find(p => p.key === key);
    if (!party) return;
    const dues = getPendingDues(kind, key);
    const pendingTotal = Math.round(dues.reduce((s, e) => s + e.remaining, 0) * 100) / 100;
    if (pendingTotal <= 0.004) { showToast('No pending dues to clear'); return; }
    const meta = PARTY_META[kind];
    const isCollect = kind === 'customers';
    const set = (id: string, val: string) => { const el = document.getElementById(id); if (el) (el as HTMLInputElement).value = val; };
    set('due-kind', kind);
    set('due-key', key);
    set('due-party-name', party.name);
    set('due-party-email', party.email || (key.includes('@') ? key : ''));
    set('due-total', String(pendingTotal));
    set('due-notes', '');
    dueMode = 'Cash';
    duePaymentRows = [{ date: todayISO(), time: nowTimeHHMM(), mode: 'Cash', amount: pendingTotal }];
    const titleEl = document.getElementById('due-modal-title');
    if (titleEl) titleEl.textContent = isCollect ? 'Collect Due' : 'Pay Due';
    const subtitleEl = document.getElementById('due-modal-subtitle');
    if (subtitleEl) { subtitleEl.textContent = `${meta.singular}: ${party.name} • oldest dues cleared first`; subtitleEl.className = `text-[11px] ${meta.subtext} mt-0.5`; }
    const headerEl = document.getElementById('due-modal-header');
    if (headerEl) headerEl.className = `px-5 py-4 bg-gradient-to-r ${meta.gradient} text-white flex items-center justify-between shrink-0`;
    const submitEl = document.getElementById('due-submit-btn');
    if (submitEl) { submitEl.textContent = isCollect ? 'Collect Due' : 'Pay Due'; submitEl.className = `flex-1 py-2.5 rounded-xl ${meta.button} text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`; }
    const summaryEl = document.getElementById('due-summary');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <div class="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2">
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Pending Dues</p>
            <p class="text-sm font-extrabold text-amber-800 dark:text-amber-300 mt-0.5">${formatINR(pendingTotal)} <span class="text-[10px] font-semibold">across ${dues.length} ${dues.length === 1 ? 'entry' : 'entries'}</span></p>
          </div>
          <p class="text-[10px] font-bold text-amber-700 dark:text-amber-400 whitespace-nowrap">Oldest: ${escapeHtml(dues[0].date)}</p>
        </div>`;
    }
    renderDuePaymentRows();
    updateDuePreview();
    openModal('due-modal');
  }
  function updateDuePreview() {
    const preview = document.getElementById('due-preview');
    const submitEl = document.getElementById('due-submit-btn') as HTMLButtonElement | null;
    if (!preview) return;
    const kind = (document.getElementById('due-kind') as HTMLInputElement | null)?.value === 'suppliers' ? 'suppliers' : 'customers';
    const isCollect = kind === 'customers';
    const key = (document.getElementById('due-key') as HTMLInputElement | null)?.value || '';
    const dues = getPendingDues(kind, key);
    const pendingTotal = Math.round(dues.reduce((s, e) => s + e.remaining, 0) * 100) / 100;
    const totalEntered = getDuePaymentsTotal();
    if (!dues.length) {
      preview.innerHTML = '';
      if (submitEl) submitEl.disabled = true;
      return;
    }
    if (totalEntered <= 0) {
      preview.innerHTML = `<p class="text-[11px] font-semibold text-slate-400">Enter amount to preview.</p>`;
      if (submitEl) { submitEl.disabled = true; submitEl.textContent = isCollect ? 'Collect Due' : 'Pay Due'; }
      return;
    }
    if (totalEntered > pendingTotal + 0.004) {
      preview.innerHTML = `<p class="text-[11px] font-bold text-rose-600 dark:text-rose-400">Total payments (${formatINR(totalEntered)}) exceed pending dues (${formatINR(pendingTotal)}).</p>`;
      if (submitEl) submitEl.disabled = true;
      return;
    }
    if (submitEl) {
      submitEl.disabled = false;
      const validCount = duePaymentRows.filter(r => r.amount > 0).length;
      submitEl.textContent = validCount > 1
        ? `${isCollect ? 'Collect' : 'Pay'} ${formatINR(totalEntered)} (${validCount} dates)`
        : `${isCollect ? 'Collect' : 'Pay'} ${formatINR(totalEntered)}`;
    }
    const { allocations, total } = allocateFIFO(dues, totalEntered);
    const remainingAfter = Math.max(0, Math.round((pendingTotal - total) * 100) / 100);
    preview.innerHTML = `
      <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">Oldest date first</p>
      <div class="space-y-1">
        ${allocations.map((a, i) => {
          const hit = dues.find(d => d.tx.id === a.txId);
          const part = hit ? formatTxParticulars(hit.tx) : '';
          return `
          <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-[11px]">
            <span class="font-semibold text-slate-600 dark:text-slate-300 break-words">${i + 1}. ${escapeHtml(formatBillDate(a.date) || 'No date')}${part ? ` • ${escapeHtml(part)}` : ''} <span class="text-[10px] ${a.full ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-600 dark:text-amber-400'}">${a.full ? '(cleared)' : `(partial of ${formatINR(a.entryAmount)})`}</span></span>
            <span class="font-extrabold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">${formatINR(a.amount)}</span>
          </div>`;
        }).join('')}
      </div>
      <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
        <span class="text-slate-500 dark:text-slate-400">Remaining due after ${duePaymentRows.length > 1 ? 'all payments' : 'this'}</span>
        <span class="${remainingAfter > 0.004 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}">${formatINR(remainingAfter)}</span>
      </div>`;
  }
  let dueSubmitting = false;
  async function submitDueSettlement(e: Event) {
    e.preventDefault();
    if (dueSubmitting) return;
    const submitBtn = document.getElementById('due-submit-btn') as HTMLButtonElement | null;
    dueSubmitting = true;
    if (submitBtn) submitBtn.disabled = true;
    try {
      const kind = (document.getElementById('due-kind') as HTMLInputElement | null)?.value === 'suppliers' ? 'suppliers' : 'customers';
    const key = (document.getElementById('due-key') as HTMLInputElement | null)?.value || '';
    const partyName = (document.getElementById('due-party-name') as HTMLInputElement | null)?.value.trim() || key;
    const partyEmail = (document.getElementById('due-party-email') as HTMLInputElement | null)?.value.trim() || (key.includes('@') ? key : '');
    const notes = (document.getElementById('due-notes') as HTMLInputElement | null)?.value.trim() || '';
    const dues = getPendingDues(kind, key);
    const pendingTotal = Math.round(dues.reduce((s, d) => s + d.remaining, 0) * 100) / 100;
    if (pendingTotal <= 0.004) { showToast('No pending dues to clear', 'error'); closeModal('due-modal'); return; }
    const validRows = duePaymentRows
      .filter(r => Number(r.amount) > 0 && r.date)
      .map(r => ({ date: r.date, time: cleanTime(r.time) || nowTimeHHMM(), mode: DUE_PAYMENT_MODE_OPTIONS.includes(r.mode) ? r.mode : 'Cash', amount: Math.round(Number(r.amount) * 100) / 100 }))
      .sort((a, b) => dateTimeKey(a.date, a.time).localeCompare(dateTimeKey(b.date, b.time)));
    if (!validRows.length) { showToast('Enter at least one valid payment date and amount', 'error'); return; }
    const totalEntered = Math.round(validRows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
    if (totalEntered > pendingTotal + 0.004) { showToast(`Total payments exceed pending dues (${formatINR(pendingTotal)})`, 'error'); return; }

    const isCollect = kind === 'customers';
    // Allocate FIFO per payment date against remaining balances so each payment record is exact.
    const simDues = dues.map(d => ({ ...d }));
    let totalRecorded = 0;
    let totalAllocs = 0;
    for (const row of validRows) {
      const activeDues = simDues.filter(d => d.remaining > 0.004);
      const { allocations, total } = allocateFIFO(activeDues, row.amount);
      if (!allocations.length) continue;
      allocations.forEach(a => {
        const hit = simDues.find(d => d.tx.id === a.txId);
        if (hit) hit.remaining = Math.max(0, Math.round((hit.remaining - a.amount) * 100) / 100);
      });
      const tx = {
        id: uid(),
        createdAt: new Date().toISOString(),
        type: isCollect ? 'in' : 'out',
        amount: total,
        date: row.date,
        time: row.time,
        party: partyName,
        partyEmail,
        mode: row.mode,
        modes: [row.mode],
        payments: [{ mode: row.mode, amount: total, date: row.date, time: row.time }],
        notes,
        isDueSettlement: true,
        settlementKind: isCollect ? 'collect' : 'pay',
        allocations: allocations.map(a => ({ txId: a.txId, amount: a.amount })),
      };
      ensureBillRecord(tx, state);
      state.transactions.unshift(tx);
      totalRecorded += total;
      totalAllocs += allocations.length;
    }
    recalculateSettlements();
    saveState();
    closeModal('due-modal');
    renderAll();
    showToast(`${isCollect ? 'Collected' : 'Paid'} ${formatINR(Math.round(totalRecorded * 100) / 100)} across ${validRows.length} ${validRows.length === 1 ? 'date' : 'dates'} (${totalAllocs} ${totalAllocs === 1 ? 'allocation' : 'allocations'})`);
    } finally {
      dueSubmitting = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  function renderPartyLedgerHtml(kind: PartyKind, party: ReturnType<typeof getPartiesByKind>[number]): string {
    const meta = PARTY_META[kind];
    const wantedType = meta.type;
    const expectedSettlementKind = kind === 'customers' ? 'collect' : 'pay';
    // Customer ledger shows Sell entries (+ collected settlements);
    // Supplier ledger shows Purchase entries (+ paid settlements).
    const filteredTxs = party.txs.filter((tx: any) => {
      if (tx?.isDueSettlement) {
        return tx.settlementKind ? tx.settlementKind === expectedSettlementKind : tx.type !== wantedType;
      }
      return tx?.type === wantedType;
    });
    const indexed = filteredTxs.map((tx: any, idx: number) => ({ tx, idx }));
    indexed.sort((a: any, b: any) => {
      const da = String(a.tx.date || '');
      const db = String(b.tx.date || '');
      if (da !== db) return da.localeCompare(db);
      return b.idx - a.idx;
    });
    let running = 0;
    const withBal = indexed.map(({ tx }: any) => {
      if (tx?.isDueSettlement) {
        running -= Math.max(0, Number(tx.amount || 0));
      } else {
        const dueBase = tx?.creditAmount !== undefined ? Math.max(0, Number(tx.creditAmount) || 0) : Math.max(0, Number(tx.amount || 0));
        running += dueBase;
      }
      return { tx, runningBalance: Math.round(running * 100) / 100 };
    }).reverse();
    const dueType = kind === 'customers' ? 'out' : 'in';
    const rowsHtml = withBal.length
      ? withBal.map(({ tx: t, runningBalance }: any) => {
          const isIn = t.type === 'in';
          const isPlus = getTxLedgerSign(t) > 0;
          const part = formatTxParticulars(t);
          const modeShort = formatTxModeShort(t);
          const dueBase = t?.creditAmount !== undefined ? Math.max(0, Number(t.creditAmount) || 0) : Number(t.amount || 0);
          const isDueEntry = !t.isDueSettlement && t.type === dueType && dueBase > 0;
          const settled = Number(t.settledAmount || 0);
          const pending = Math.max(0, dueBase - settled);
          const dueBadge = t.isDueSettlement
            ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">${kind === 'customers' ? 'COLLECTED' : 'PAID'}</span>`
            : isDueEntry
              ? (pending <= 0.004
                ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">SETTLED</span>`
                : settled > 0.004
                  ? `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">PARTIAL</span>`
                  : `<span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">DUE</span>`)
              : '';
          const dueMeta = isDueEntry && pending > 0.004 && settled > 0.004 ? ` • Pending: ${formatINR(pending)}` : '';
          const settlementMeta = t.isDueSettlement && Array.isArray(t.allocations) ? ` • Cleared ${t.allocations.length} ${t.allocations.length === 1 ? 'due' : 'dues'}` : '';
          const rowTitle = part || (t.isDueSettlement ? (kind === 'customers' ? 'Due Collected' : 'Due Paid') : (isIn ? 'Purchase' : 'Sell'));
          return `
            <div onclick="openTxDetailModal(${jsArg(t.id)})" class="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 shadow-sm cursor-pointer transition flex items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  ${!t.isDueSettlement ? `<span class="w-2 h-2 rounded-full shrink-0 ${isPlus ? 'bg-emerald-500' : 'bg-rose-500'}" aria-hidden="true"></span>` : ''}
                  ${dueBadge}
                  <p class="text-sm font-bold break-words">${escapeHtml(rowTitle)}</p>
                </div>
                <p class="text-[11px] text-slate-500 break-words">${escapeHtml(formatEntryDateTime(t.date, t.time))}${modeShort ? ` • ${escapeHtml(modeShort)}` : ''}${t.notes ? ` • ${escapeHtml(t.notes)}` : ''}${dueMeta}${settlementMeta}</p>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <div class="text-right">
                  <p class="whitespace-nowrap text-sm font-extrabold ${isPlus ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">${isPlus ? '+' : '-'}${formatINR(t.amount)}</p>
                  <p class="text-[10px] font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap mt-0.5">Bal: <span class="${runningBalance >= 0 ? 'text-slate-700 dark:text-slate-200' : 'text-rose-600 dark:text-rose-400'}">${formatINR(runningBalance)}</span></p>
                </div>
                <button type="button" onclick="event.stopPropagation(); openBillForTx(${jsArg(t.id)})" title="View Bill" aria-label="View bill for this entry" class="w-8 h-8 rounded-xl ${isPlus ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300' : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'} flex items-center justify-center shrink-0 transition cursor-pointer">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                </button>
              </div>
            </div>`;
        }).join('')
      : `<div class="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">No entries for this user yet.</div>`;
    const dues = getPendingDues(kind, party.key);
    const pendingTotal = dues.reduce((s, e) => s + e.remaining, 0);
    const dueBannerHtml = pendingTotal > 0.004
      ? `<div class="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2.5">
          <p class="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Oldest due: <b>${escapeHtml(dues[0]?.date || '—')}</b></p>
          <button type="button" onclick="openDueModal('${kind}', ${jsArg(party.key)})" class="px-3.5 py-2 rounded-xl ${kind === 'customers' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'} text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0">${kind === 'customers' ? 'Collect Due' : 'Pay Due'}</button>
        </div>`
      : '';

    const savedBills = (Array.isArray(state.bills) ? state.bills : [])
      .filter((b: any) => b?.partyKey === party.key && b?.bill);
    const savedBillsHtml = savedBills.length
      ? `<div class="space-y-2">
          <div class="flex items-center justify-between px-1">
            <p class="text-xs font-extrabold uppercase tracking-wider text-slate-400">Saved Combined Bills</p>
            <span class="text-[10px] font-bold text-slate-400">${savedBills.length}</span>
          </div>
          ${savedBills.map((b: any) => {
            const count = Array.isArray(b.bill.transactions) ? b.bill.transactions.length : 0;
            const { grandTotal, isMixed } = getBillTotals(b.bill);
            return `
            <div class="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between gap-3">
              <button type="button" onclick="openSavedBill(${jsArg(b.billId)})" class="min-w-0 flex-1 text-left cursor-pointer">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-mono font-extrabold text-emerald-700 dark:text-emerald-400">#${escapeHtml(getInvoiceNumber(b.bill))}</span>
                  <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${count} ${count === 1 ? 'txn' : 'txns'}</span>
                </div>
                <p class="text-[11px] text-slate-500 dark:text-slate-400 break-words mt-0.5">${escapeHtml(Array.isArray(b.bill?.transactions) && b.bill.transactions.length > 0 ? formatBillDateRange(b.bill) : formatBillDateTime(b.bill.date, b.bill.time))}${b.bill.notes ? ` • ${escapeHtml(b.bill.notes)}` : ''}</p>
              </button>
              <div class="flex items-center gap-2 shrink-0">
                <div class="text-right">
                  <p class="text-xs font-extrabold whitespace-nowrap">${formatINR(grandTotal)}</p>
                  <p class="text-[9px] font-bold text-slate-400">${isMixed ? 'Net' : 'Total'}</p>
                </div>
                <button type="button" onclick="deleteSavedBill(${jsArg(b.billId)})" aria-label="Delete saved bill" class="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center transition cursor-pointer">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                </button>
              </div>
            </div>`;
          }).join('')}
        </div>`
      : '';

    const isSupplierLedger = kind === 'suppliers';
    const entriesSub = party.inCount > 0 && party.outCount > 0
      ? `${party.inCount} buy · ${party.outCount} sell`
      : (isSupplierLedger ? 'purchases' : 'sales');
    const kindTotal = isSupplierLedger ? party.totalIn : party.totalOut;

    return `
      <div class="space-y-3">
        <div class="grid grid-cols-3 gap-2">
          <div class="min-w-0 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
            <p class="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Entries</p>
            <p class="text-lg font-extrabold tabular-nums leading-tight mt-1">${withBal.length}</p>
            <p class="text-[9px] font-semibold text-slate-400 truncate mt-0.5">${escapeHtml(entriesSub)}</p>
          </div>
          <div class="min-w-0 p-3 rounded-2xl border ${isSupplierLedger ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/50' : 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/50'}">
            <p class="text-[9px] font-extrabold uppercase tracking-wider ${isSupplierLedger ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${isSupplierLedger ? 'Purchased' : 'Sold'}</p>
            <p class="text-[15px] sm:text-lg font-extrabold tabular-nums leading-tight mt-1 truncate">${formatINR(kindTotal)}</p>
          </div>
          <div class="min-w-0 p-3 rounded-2xl border ${pendingTotal > 0.004 ? 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/50' : 'bg-slate-50 dark:bg-slate-800/60 border-slate-100 dark:border-slate-800'}">
            <p class="text-[9px] font-extrabold uppercase tracking-wider ${pendingTotal > 0.004 ? 'text-amber-700 dark:text-amber-400' : 'text-slate-400'}">Pending</p>
            <p class="text-[15px] sm:text-lg font-extrabold tabular-nums leading-tight mt-1 truncate ${pendingTotal > 0.004 ? 'text-amber-700 dark:text-amber-300' : ''}">${formatINR(pendingTotal)}</p>
            <p class="text-[9px] font-semibold truncate mt-0.5 ${pendingTotal > 0.004 ? 'text-amber-700/80 dark:text-amber-400/80' : 'text-emerald-600 dark:text-emerald-400'}">${pendingTotal > 0.004 ? `${dues.length} due${dues.length === 1 ? '' : 's'}` : 'All cleared'}</p>
          </div>
        </div>

        ${dueBannerHtml}
        <div class="space-y-2">${rowsHtml}</div>
        ${savedBillsHtml}
      </div>`;
  }

  let activePartyModalState: { kind: PartyKind; key: string } | null = null;
  function syncPartyModalContent() {
    if (!activePartyModalState) return;
    const { kind, key } = activePartyModalState;
    const meta = PARTY_META[kind];
    const party = getPartiesByKind(kind).find(p => p.key === key);
    if (!party) {
      closePartyLedger();
      return;
    }
    const header = document.getElementById('party-modal-header');
    const avatar = document.getElementById('party-modal-avatar');
    const title = document.getElementById('party-modal-title');
    const badge = document.getElementById('party-modal-badge');
    const sub = document.getElementById('party-modal-subtitle');
    const body = document.getElementById('party-modal-body');
    const txBtn = document.getElementById('party-modal-tx-btn');
    const txLabel = document.getElementById('party-modal-tx-label');
    if (header) header.className = `px-5 py-4 bg-gradient-to-r ${meta.gradient} text-white flex items-center justify-between gap-3 shrink-0`;
    if (avatar) avatar.textContent = (party.name.trim().charAt(0) || '?').toUpperCase();
    if (title) title.textContent = party.name;
    if (badge) badge.textContent = meta.singular;
    if (sub) sub.textContent = [party.email || 'No Gmail on record', party.lastDate ? `Last: ${party.lastDate}` : '', party.notes].filter(Boolean).join(' • ');
    if (txBtn) txBtn.className = `flex-1 py-2.5 rounded-xl ${meta.button} text-white text-xs font-bold shadow-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer`;
    if (txLabel) txLabel.textContent = kind === 'suppliers' ? 'Purchase' : 'Sell';
    if (body) body.innerHTML = renderPartyLedgerHtml(kind, party);
  }

  function syncCustomerDueFilterButtons() {
    const activeStyles: Record<'all' | 'highest' | 'oldest', string> = {
      all: 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm',
      highest: 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 shadow-sm',
      oldest: 'bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 shadow-sm',
    };
    (['all', 'highest', 'oldest'] as const).forEach(f => {
      const btn = document.getElementById(`customers-filter-${f}`);
      if (!btn) return;
      const active = customerDueFilter === f;
      btn.className = `py-2 px-1 rounded-xl text-[11px] sm:text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer ${active ? activeStyles[f] : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'}`;
      btn.setAttribute('aria-pressed', String(active));
    });
  }
  function setCustomerDueFilter(filter: 'all' | 'highest' | 'oldest') {
    customerDueFilter = filter;
    renderParties('customers');
  }

  function renderParties(kind: PartyKind) {
    const meta = PARTY_META[kind];
    const parties = getPartiesByKind(kind);
    const isLocked = kind === 'customers' && !state.hasBusiness;
    const badgeCls = `${isLocked ? 'hidden ' : ''}px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${parties.length ? meta.badgeActive : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`;
    document.querySelectorAll(`[data-${kind}-count]`).forEach(el => {
      const node = el as HTMLElement;
      node.textContent = String(parties.length);
      node.className = badgeCls;
    });
    const navBase = 'drawer-btn w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition';
    const navIdle = isLocked
      ? 'text-slate-700 dark:text-slate-200 opacity-50 cursor-not-allowed'
      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';
    const navActive = kind === 'customers'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
      : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300';
    document.querySelectorAll(`button.drawer-btn[data-view="${kind}"]`).forEach(el => {
      const btn = el as HTMLButtonElement;
      const active = !isLocked && currentView === kind;
      btn.disabled = isLocked;
      btn.setAttribute('aria-disabled', String(isLocked));
      btn.title = isLocked ? 'Set up a business profile to unlock Customers' : '';
      btn.className = `${navBase} ${active ? navActive : navIdle}`;
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    const setText = (id: string, value: string) => {
      const el = document.getElementById(id); if (el) el.textContent = value;
    };
    setText(`${kind}-kpi-users`, String(parties.length));
    setText(`${kind}-kpi-entries`, String(parties.reduce((s, p) => s + p.kindEntries, 0)));
    setText(`${kind}-kpi-total`, formatINR(parties.reduce((s, p) => s + p.totalKind, 0)));

    // Keep open party modal synced when transactions/dues change
    if (activePartyModalState && activePartyModalState.kind === kind) {
      syncPartyModalContent();
    }

    const container = document.getElementById(`${kind}-list`);
    if (!container) return;
    const searchEl = document.getElementById(`${kind}-search`) as HTMLInputElement | null;
    const q = ((searchEl && searchEl.value) || '').toLowerCase().trim();
    const dueFilter = kind === 'customers' ? customerDueFilter : 'all';
    if (kind === 'customers') syncCustomerDueFilterButtons();

    const rows = parties
      .filter(p => !q || `${p.name} ${p.email} ${p.notes}`.toLowerCase().includes(q))
      .map(p => {
        const dues = getPendingDues(kind, p.key);
        return {
          p,
          pendingDue: dues.reduce((s, e) => s + e.remaining, 0),
          oldestDueDate: dues[0]?.date || '',
        };
      });
    const dueRows = rows.filter(r => r.pendingDue > 0.004);
    const oldestKey = (d: string) => d || '9999-12-31';
    let list = rows;
    if (dueFilter === 'highest') {
      list = dueRows.sort((a, b) => b.pendingDue - a.pendingDue || oldestKey(a.oldestDueDate).localeCompare(oldestKey(b.oldestDueDate)) || a.p.name.localeCompare(b.p.name));
    } else if (dueFilter === 'oldest') {
      list = dueRows.sort((a, b) => oldestKey(a.oldestDueDate).localeCompare(oldestKey(b.oldestDueDate)) || b.pendingDue - a.pendingDue || a.p.name.localeCompare(b.p.name));
    }
    const summaryEl = document.getElementById('customers-due-summary');
    if (summaryEl && kind === 'customers') {
      if (dueFilter === 'all') {
        summaryEl.classList.add('hidden');
        summaryEl.textContent = '';
      } else {
        summaryEl.classList.remove('hidden');
        const totalDue = dueRows.reduce((s, r) => s + r.pendingDue, 0);
        summaryEl.innerHTML = `${dueFilter === 'highest' ? 'Highest unpaid balance first' : 'Longest unpaid dues first'} • ${dueRows.length} ${dueRows.length === 1 ? 'customer' : 'customers'} • <span class="font-extrabold text-amber-600 dark:text-amber-400">${formatINR(totalDue)}</span> total due`;
      }
    }
    if (!list.length) {
      const hint = q
        ? dueFilter === 'all' ? `No matching ${meta.title.toLowerCase()} found.` : `No matching ${meta.title.toLowerCase()} with pending dues found.`
        : dueFilter !== 'all'
          ? `No ${meta.singular.toLowerCase()}s with pending dues yet.`
          : `No ${meta.singular.toLowerCase()}s yet. Tap + Add ${meta.singular} to add one, or ${meta.title} appear here automatically from ${meta.type === 'in' ? 'Purchase' : 'Sell'} entries.`;
      container.innerHTML = `<div class="p-8 text-center rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-400">${escapeHtml(hint)}</div>`;
      return;
    }
    const isCustomers = kind === 'customers';
    const avatarCls = isCustomers
      ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
      : 'bg-gradient-to-br from-rose-500 to-pink-600 text-white';
    const amountCls = isCustomers
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-rose-600 dark:text-rose-400';
    const accentBorder = isCustomers
      ? 'hover:border-emerald-300 dark:hover:border-emerald-700'
      : 'hover:border-rose-300 dark:hover:border-rose-700';
    const actionPrimaryCls = isCustomers
      ? 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
      : 'bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300';
    const txActionLabel = isCustomers ? 'Sell' : 'Purchase';

    container.innerHTML = list.map(({ p, pendingDue, oldestDueDate }) => {
      const statusBadge = pendingDue > 0.004
        ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 shrink-0">Due</span>`
        : p.kindEntries > 0
          ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 shrink-0">Settled</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 shrink-0">New</span>`;
      const metaSub = p.email || 'No Gmail on record';
      const rightStatLabel = pendingDue > 0.004 ? 'Pending Due' : 'Net';
      const rightStatValue = pendingDue > 0.004
        ? formatINR(pendingDue)
        : `${p.net > 0 ? '+' : ''}${formatINR(p.net)}`;
      const rightStatCls = pendingDue > 0.004
        ? 'text-amber-600 dark:text-amber-400'
        : p.net < 0
          ? 'text-rose-600 dark:text-rose-400'
          : p.net > 0
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-slate-600 dark:text-slate-300';

      return `
      <div onclick="openPartyLedger('${kind}', ${jsArg(p.key)})" class="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${accentBorder} shadow-sm hover:shadow-md cursor-pointer transition space-y-3">
        <div class="flex items-start gap-3">
          <span class="w-11 h-11 rounded-2xl ${avatarCls} flex items-center justify-center text-sm font-extrabold shadow-sm shrink-0">${escapeHtml(p.name.trim().charAt(0).toUpperCase())}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 min-w-0">
              <p class="text-sm sm:text-[15px] font-extrabold text-slate-900 dark:text-white break-words">${escapeHtml(p.name)}</p>
              ${statusBadge}
            </div>
            <p class="text-[11px] text-slate-500 dark:text-slate-400 break-words mt-0.5">${escapeHtml(metaSub)}${p.lastDate ? ` • ${escapeHtml(p.lastDate)}` : ''}</p>
            ${dueFilter !== 'all' && oldestDueDate ? `<p class="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">Due since ${escapeHtml(formatBillDate(oldestDueDate))}</p>` : ''}
            ${p.notes ? `<p class="text-[10px] text-slate-400 dark:text-slate-500 break-words mt-0.5">${escapeHtml(p.notes)}</p>` : ''}
          </div>
          <svg class="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0 mt-1" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
        </div>

        <div class="grid grid-cols-3 gap-2">
          <div class="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[9px] font-bold uppercase tracking-wider text-slate-400">Entries</p>
            <p class="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100 mt-0.5 break-words">${p.kindEntries}</p>
          </div>
          <div class="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[9px] font-bold uppercase tracking-wider text-slate-400">${meta.totalLabel}</p>
            <p class="text-xs sm:text-sm font-extrabold ${amountCls} mt-0.5 break-words">${formatINR(p.totalKind)}</p>
          </div>
          <div class="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
            <p class="text-[9px] font-bold uppercase tracking-wider text-slate-400">${rightStatLabel}</p>
            <p class="text-xs sm:text-sm font-extrabold ${rightStatCls} mt-0.5 break-words">${rightStatValue}</p>
          </div>
        </div>

        <div class="flex items-center gap-2 pt-0.5" onclick="event.stopPropagation()">
          <button type="button" onclick="event.stopPropagation(); openTxFromParty('${kind}', ${jsArg(p.key)})" class="flex-1 py-2 rounded-xl ${actionPrimaryCls} text-[11px] font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer">
            <svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" /></svg>
            ${txActionLabel}
          </button>
          ${pendingDue > 0.004 ? `<a href="${escapeHtml(buildDueReminderUrl(kind, p, pendingDue))}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="flex-1 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-900/50 text-amber-700 dark:text-amber-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer">Remind</a>` : ''}
          <button type="button" onclick="event.stopPropagation(); openPartyLedger('${kind}', ${jsArg(p.key)})" class="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center justify-center gap-1 transition cursor-pointer">
            Ledger
          </button>
        </div>
      </div>`;
    }).join('');
  }
  function buildDueReminderUrl(kind: PartyKind, party: { name: string; notes?: string }, pendingDue: number): string {
    const bizName = state.hasBusiness && state.business?.name ? String(state.business.name).trim() : 'Denapawna';
    const digitsMatch = String(party.notes || '').match(/(?:\+?91[\s-]?)?([6-9]\d{9})/);
    const phone = digitsMatch ? `91${digitsMatch[1]}` : '';
    const msg = kind === 'customers'
      ? `Namaste ${party.name},\nReminder from *${bizName}*: your pending due balance is *${formatINR(pendingDue)}*.\nKindly settle when convenient. Thank you!`
      : `Namaste ${party.name},\nNote from *${bizName}*: pending payable balance is *${formatINR(pendingDue)}*. We will update once settled. Thank you!`;
    return phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }
  // FREE 1-TAP WHATSAPP DUE REMINDER (no API key or OTP required)
  function sendDueReminder(kind: PartyKind, key: string) {
    const party = getPartiesByKind(kind).find(p => p.key === key);
    if (!party) return;
    const pendingDue = getPendingDues(kind, party.key).reduce((s, e) => s + e.remaining, 0);
    if (pendingDue <= 0.004) {
      showToast('No pending due for this contact');
      return;
    }
    window.open(buildDueReminderUrl(kind, party, pendingDue), '_blank', 'noopener,noreferrer');
  }

  // FULL JSON BACKUP & RESTORE
  function exportKhataBackup() {
    try {
      const payload = {
        app: 'denapawna',
        version: 2,
        exportedAt: new Date().toISOString(),
        state: {
          hasBusiness: Boolean(state.hasBusiness),
          business: state.business || {},
          tax: state.tax || {},
          categories: Array.isArray(state.categories) ? state.categories : [],
          products: Array.isArray(state.products) ? state.products : [],
          transactions: Array.isArray(state.transactions) ? state.transactions : [],
          bills: Array.isArray(state.bills) ? state.bills : [],
          parties: Array.isArray(state.parties) ? state.parties : [],
          observers: Array.isArray(state.observers) ? state.observers : [],
          monitoredKhatas: Array.isArray(state.monitoredKhatas) ? state.monitoredKhatas : [],
        },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `denapawna-backup-${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Backup JSON downloaded');
    } catch (err) {
      console.warn('Backup export failed:', err);
      showToast('Could not create backup', 'error');
    }
  }

  function triggerRestoreBackup() {
    const input = document.getElementById('backup-restore-input') as HTMLInputElement | null;
    if (!input) return;
    input.value = '';
    input.click();
  }

  async function handleRestoreBackupFile(input: HTMLInputElement) {
    const file = input?.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const next = parsed?.state && typeof parsed.state === 'object' ? parsed.state : parsed;
      if (!next || typeof next !== 'object' || (!Array.isArray(next.transactions) && !Array.isArray(next.products))) {
        showToast('Invalid backup JSON file', 'error');
        return;
      }
      const txCount = Array.isArray(next.transactions) ? next.transactions.length : 0;
      const prodCount = Array.isArray(next.products) ? next.products.length : 0;
      if (!window.confirm(`Restore backup with ${txCount} entries and ${prodCount} products? Current data will be replaced.`)) {
        return;
      }
      const keepUser = state.user;
      const keepDevices = state.devices;
      state.hasBusiness = Boolean(next.hasBusiness);
      if (next.business && typeof next.business === 'object') state.business = { ...state.business, ...next.business };
      if (next.tax && typeof next.tax === 'object') state.tax = { ...state.tax, ...next.tax };
      if (Array.isArray(next.categories)) state.categories = next.categories;
      if (Array.isArray(next.products)) {
        const normalized: ProductRecord[] = [];
        for (const raw of next.products) normalized.push(normalizeProduct(raw, normalized));
        state.products = normalized;
      }
      if (Array.isArray(next.transactions)) state.transactions = next.transactions;
      if (Array.isArray(next.bills)) state.bills = next.bills;
      if (Array.isArray(next.parties)) state.parties = next.parties;
      if (Array.isArray(next.observers)) state.observers = next.observers;
      if (Array.isArray(next.monitoredKhatas)) state.monitoredKhatas = next.monitoredKhatas;
      state.user = keepUser;
      state.devices = keepDevices;
      saveState();
      renderAll();
      showToast(`Backup restored (${txCount} entries, ${prodCount} items)`);
    } catch (err) {
      console.warn('Backup restore failed:', err);
      showToast('Could not read backup file', 'error');
    } finally {
      input.value = '';
    }
  }

  function printCurrentPartyStatement() {
    if (!activePartyModalState) return;
    const { kind, key } = activePartyModalState;
    const meta = PARTY_META[kind];
    const party = getPartiesByKind(kind).find(p => p.key === key);
    if (!party) return;

    const bizName = state.hasBusiness && state.business?.name ? String(state.business.name) : 'Denapawna';
    const bizLine = state.hasBusiness
      ? [state.business?.address, state.business?.city, state.business?.pincode].filter(Boolean).join(', ')
      : '';
    const bizPhone = state.hasBusiness && state.business?.phone ? `Ph: ${state.business.phone}` : '';
    const gstLine = state.hasBusiness && state.tax?.enabled && state.tax?.number
      ? `${state.tax.label || 'GST'}: ${state.tax.number}`
      : '';

    const pendingDue = getPendingDues(kind, party.key).reduce((s, e) => s + e.remaining, 0);
    const txs = [...party.txs].sort((a: any, b: any) =>
      dateTimeKey(a.date, a.time).localeCompare(dateTimeKey(b.date, b.time)) || String(a.id || '').localeCompare(String(b.id || '')),
    );
    let running = 0;
    let totalIn = 0;
    let totalOut = 0;
    const rowsHtml = txs.map((t: any) => {
      const amt = Number(t.amount || 0);
      const sign = getTxLedgerSign(t);
      running += sign * amt;
      if (t.isDueSettlement) {
        // show settlement tag cleanly
      } else if (t.type === 'out') {
        totalOut += amt;
      } else {
        totalIn += amt;
      }
      const badge = t.isDueSettlement
        ? (sign > 0 ? 'COLLECTED' : 'PAID')
        : (t.type === 'out' ? 'SELL' : 'PURCHASE');
      const itemsText = Array.isArray(t.items) && t.items.length
        ? t.items.map((i: any) => `${i.itemName} × ${i.qty}`).join(', ')
        : (t.notes || badge);
      return `
        <tr>
          <td>${escapeHtml(formatBillDateTime(t.date, t.time))}</td>
          <td><span class="tag ${sign > 0 ? 'em' : 'rs'}">${escapeHtml(badge)}</span> ${escapeHtml(itemsText)}</td>
          <td>${escapeHtml(formatTxModes(t))}</td>
          <td class="num ${sign > 0 ? 'em' : 'rs'}">${sign > 0 ? '+' : '-'}${escapeHtml(formatINR(amt))}</td>
          <td class="num">${escapeHtml((running > 0 ? '+' : '') + formatINR(running))}</td>
        </tr>`;
    }).join('');

    const generated = new Date().toLocaleString('en-IN');
    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(party.name)} - Statement</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
  header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
  h1 { margin: 0; font-size: 18px; }
  .muted { color: #64748b; font-size: 10px; }
  .party { border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
  .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; background: #f8fafc; }
  .card .k { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; }
  .card .v { font-size: 13px; font-weight: 800; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 6px 7px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; font-size: 9px; text-transform: uppercase; letter-spacing: .04em; color: #475569; }
  tfoot td { border-top: 2px solid #0f172a; border-bottom: none; font-weight: 800; background: #f8fafc; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .em { color: #059669; }
  .rs { color: #e11d48; }
  .tag { font-size: 8px; font-weight: 800; padding: 1px 4px; border-radius: 3px; border: 1px solid currentColor; margin-right: 4px; }
  @media print { body { margin: 10px; } }
</style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(bizName)}</h1>
      ${bizLine ? `<div class="muted">${escapeHtml(bizLine)}</div>` : ''}
      ${[bizPhone, gstLine].filter(Boolean).length ? `<div class="muted">${escapeHtml([bizPhone, gstLine].filter(Boolean).join(' • '))}</div>` : ''}
    </div>
    <div style="text-align:right">
      <div style="font-weight:800;letter-spacing:.08em;font-size:12px">ACCOUNT STATEMENT</div>
      <div class="muted">${escapeHtml(generated)}</div>
    </div>
  </header>
  <div class="party">
    <div>
      <div class="muted">${escapeHtml(meta.singular.toUpperCase())}</div>
      <div style="font-size:14px;font-weight:800">${escapeHtml(party.name)}</div>
      ${party.email ? `<div class="muted">${escapeHtml(party.email)}</div>` : ''}
      ${party.notes ? `<div class="muted">${escapeHtml(party.notes)}</div>` : ''}
    </div>
    <div style="text-align:right">
      <div class="muted">${txs.length} ${txs.length === 1 ? 'entry' : 'entries'}</div>
    </div>
  </div>
  <div class="grid">
    <div class="card"><div class="k">Total Sell</div><div class="v em">+${escapeHtml(formatINR(totalOut))}</div></div>
    <div class="card"><div class="k">Total Purchase</div><div class="v rs">-${escapeHtml(formatINR(totalIn))}</div></div>
    <div class="card"><div class="k">Pending Due</div><div class="v">${escapeHtml(formatINR(pendingDue))}</div></div>
    <div class="card"><div class="k">Net Balance</div><div class="v ${running >= 0 ? 'em' : 'rs'}">${escapeHtml((running > 0 ? '+' : '') + formatINR(running))}</div></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Details</th>
        <th>Mode</th>
        <th class="num">Amount</th>
        <th class="num">Balance</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="5" style="text-align:center;color:#64748b;padding:16px">No entries yet.</td></tr>'}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4">Closing Balance</td>
        <td class="num ${running >= 0 ? 'em' : 'rs'}">${escapeHtml((running > 0 ? '+' : '') + formatINR(running))}</td>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      showToast('Unable to open print preview', 'error');
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        showToast('Print failed on this browser', 'error');
      } finally {
        window.setTimeout(() => iframe.remove(), 2000);
      }
    }, 150);
  }

  function openPartyLedger(kind: PartyKind, key: string) {
    activePartyKey[kind] = String(key || '');
    activePartyModalState = { kind, key: String(key || '') };
    syncPartyModalContent();
    openModal('party-modal');
  }
  function closePartyLedger(kind?: PartyKind) {
    if (kind) activePartyKey[kind] = null;
    else { activePartyKey.customers = null; activePartyKey.suppliers = null; }
    activePartyModalState = null;
    closeModal('party-modal');
  }
  function openTxFromParty(kind: PartyKind, key: string) {
    const party = getPartiesByKind(kind).find(p => p.key === key);
    if (!party) return;
    if (kind === 'customers' && !state.hasBusiness) {
      showToast('Set up a business to record Sell entries');
      openBusinessWizard();
      return;
    }
    openActiveLedgerModal(kind === 'suppliers' ? 'in' : 'out');
    if (party.email && isValidEmail(party.email)) {
      const isReg = getRegisteredUserMap().has(normalizePartyText(party.email));
      selectUserSuggestion('tx', party.name, party.email, isReg);
      void goTxStep(2);
    } else {
      showToast(`Add a Gmail for ${party.name} to link this entry`);
    }
  }
  function openTxFromPartyModal() {
    if (!activePartyModalState) return;
    const { kind, key } = activePartyModalState;
    openTxFromParty(kind, key);
  }
  function openMultiBillFromPartyModal() {
    if (!activePartyModalState) return;
    const { kind, key } = activePartyModalState;
    const party = getPartiesByKind(kind).find(p => p.key === key);
    if (!party) return;
    openMultiBillModal(party.key, '', party.name, party.email || '');
  }
  function openAddPartyModal(kind: PartyKind) {
    if (kind === 'customers' && !state.hasBusiness) {
      showToast('Set up a business to unlock Customers');
      openBusinessWizard();
      return;
    }
    const meta = PARTY_META[kind];
    const kindInput = document.getElementById('add-party-kind') as HTMLInputElement | null;
    const header = document.getElementById('add-party-header');
    const title = document.getElementById('add-party-title');
    const sub = document.getElementById('add-party-subtitle');
    const submit = document.getElementById('add-party-submit');
    const nameEl = document.getElementById('add-party-name') as HTMLInputElement | null;
    const emailEl = document.getElementById('add-party-email') as HTMLInputElement | null;
    const notesEl = document.getElementById('add-party-notes') as HTMLInputElement | null;
    if (kindInput) kindInput.value = kind;
    if (header) header.className = `px-5 py-4 bg-gradient-to-r ${meta.gradient} text-white flex items-center justify-between gap-2`;
    if (title) title.textContent = `Add ${meta.singular}`;
    if (sub) sub.textContent = kind === 'suppliers' ? 'Save supplier for faster purchase entries' : 'Save customer for faster sell entries';
    if (submit) {
      submit.textContent = 'Save';
      submit.className = `flex-1 py-2.5 rounded-xl ${meta.button} text-white text-xs font-bold shadow-sm transition cursor-pointer`;
    }
    if (nameEl) nameEl.value = '';
    if (emailEl) emailEl.value = '';
    if (notesEl) notesEl.value = '';
    openModal('add-party-modal');
    setTimeout(() => nameEl?.focus(), 40);
  }
  function submitAddParty(e: Event) {
    e.preventDefault();
    const kind: PartyKind = (document.getElementById('add-party-kind') as HTMLInputElement | null)?.value === 'customers' ? 'customers' : 'suppliers';
    if (kind === 'customers' && !state.hasBusiness) {
      showToast('Set up a business to unlock Customers');
      openBusinessWizard();
      return;
    }
    const name = String((document.getElementById('add-party-name') as HTMLInputElement | null)?.value || '').trim();
    const email = normalizePartyText((document.getElementById('add-party-email') as HTMLInputElement | null)?.value || '');
    const notes = String((document.getElementById('add-party-notes') as HTMLInputElement | null)?.value || '').trim();
    if (!name) { showToast('Enter a name', 'error'); return; }
    if (!Array.isArray(state.parties)) state.parties = [];
    const targetKey = email || normalizePartyText(name);
    const existing = state.parties.find((p: any) =>
      p?.kind === kind && ((email && normalizePartyText(p?.email) === email) || (!email && normalizePartyText(p?.name) === targetKey))
    );
    if (existing) {
      existing.name = name;
      if (email) existing.email = email;
      existing.notes = notes;
      showToast(`${PARTY_META[kind].singular} updated`);
    } else {
      state.parties.unshift({
        id: uid(),
        kind,
        name,
        email,
        notes,
        createdAt: new Date().toISOString(),
      });
      showToast(`${PARTY_META[kind].singular} added`);
    }
    saveState();
    closeModal('add-party-modal');
    renderParties(kind);
  }

  Object.assign(window, { signInWithGoogle, logoutUser, toggleTheme, openDrawer, closeDrawer, switchView, openPersonalUdhaarModal, openStockViewFromDrawer, setLedgerTab, setLedgerMonth, setLedgerDate, setLedgerKindFilter, openActiveLedgerModal, setTxModalType, setTxEntryKind, setTxCashPurpose, goTxStep, nextTxStep, prevTxStep, renderTxStep, renderTxPartyQuick, openModal, closeModal, submitTx, openTxDetailModal, duplicateCurrentTx, deleteCurrentTx, openBillForTx, openBillFromDetail, openMultiBillModal, openMultiBillFromDetail, toggleMultiBillTx, setMultiBillSelectAll, onMultiBillDateFilterChange, submitMultiBill, openSavedBill, deleteSavedBill, shareBill, openPublicBill, openItemPickerModal, openNewItemInPicker, closeNewItemInPicker, submitNewItemInPicker, setPickerNewSourceType, setPickerNewPackagingType, syncPickerUnitLabels, renderItemPicker, selectPickerItem, recalcTxAmountFromItem, updateTxItemQty, updateTxItemPrice, removeTxItem, toggleTxItemDeductIngredients, onTxPartyEmailInput, onTxPartyEmailBlur, clearSelectedTxParty, selectUserSuggestion, toggleTxMode, updateTxModeAmount, setTxDiscountType, syncTxAmount, addTxPaymentDateRow, addRemainingTxPaymentDate, updateTxPaymentDateRow, removeTxPaymentDateRow, openProductModal, openBarcodeScanner, fetchProductImagesForModal, changeProductImageSlot, removeProductImage, setProductSourceType, setProductPackagingType, syncProductUnitLabels, addModalIngredient, updateModalIngredientQty, removeModalIngredient, applyIngredientCostToPurchase, submitProduct, openServiceModal, submitService, setServiceCategory, syncServiceUnitLabels, addServiceMaterial, updateServiceMaterialQty, removeServiceMaterial, applyServiceMaterialCost, renderServices, openCategoryModal, submitCategory, deleteCategory, deleteCurrentCategory, openRateModal, saveNewRate, openStockLedgerModal, toggleProducePanel, submitProduceStock, openAdjustStockModal, updateAdjDiff, submitAdjustStock, openBusinessWizard, showBusinessWizardStep, setNoBusinessMode, completeBusinessWizard, setBusinessOffering, openUserProfileEditModal, copyMobileToWhatsapp, submitUserProfileEdit, setUserDirectTxEnabled, openTaxSetupModal, onTaxSupplyTypeChange, onTaxSplitRateInput, toggleTaxFields, saveTaxSetup, renderLedger, clearLedgerSearch, sendDueReminder, renderStock, setStockCategory, setItemPickerCategory, renderObservers, openObserverModal, submitObserver, removeObserver, onObserverEmailInput, onObserverEmailBlur, clearSelectedObserver, renderMonitoredKhatas, openMonitoredKhata, setMonitoredTab, removeMonitoredKhata, setCustomerDueFilter, renderParties, openPartyLedger, closePartyLedger, printCurrentPartyStatement, exportKhataBackup, triggerRestoreBackup, handleRestoreBackupFile, openTxFromParty, openTxFromPartyModal, openMultiBillFromPartyModal, openAddPartyModal, submitAddParty, openDueModal, addDuePaymentRow, updateDuePaymentRow, removeDuePaymentRow, fillFullDueAmount, updateDuePreview, submitDueSettlement, removeDevice, syncNowFromCloud, shareUserQrSticker, downloadUserQrSticker, openUserQrScanner, clearScannedUser, startEntryWithScannedUser, addScannedUserAsObserver });

  // Delegate data-* handlers from TSX-rendered markup (React doesn't bind inline onclick strings).
  const runHandler = (el: Element | null, attr: string, event: Event) => {
    const target = (el as HTMLElement | null)?.closest?.('[' + attr + ']') as HTMLElement | null;
    if (!target) return false;
    const code = target.getAttribute(attr);
    if (!code) return false;
    event.preventDefault?.();
    try {
      // eslint-disable-next-line no-new-func
      const fn = new Function('event', code);
      fn.call(target, event);
    } catch (err) {
      console.error('Handler error', attr, code, err);
    }
    return true;
  };
  const onClick = (e: Event) => {
    runHandler(e.target as Element, 'data-onclick', e);
  };
  const onSubmit = (e: Event) => runHandler(e.target as Element, 'data-onsubmit', e);
  const onInput = (e: Event) => runHandler(e.target as Element, 'data-oninput', e);
  const onChange = (e: Event) => runHandler(e.target as Element, 'data-onchange', e);
  const onFocusOut = (e: Event) => runHandler(e.target as Element, 'data-onblur', e);
  function applyApprovedPurchaseRates(item: any) {
    if (!item || item.status !== 'approved') return;
    const matchTx = (Array.isArray(state.transactions) ? state.transactions : []).find(
      (t: any) => t?.type === 'in' && (
        String(t.id) === String(item.id) ||
        String(t.approvalId || '') === String(item.id) ||
        (item.tx_id && String(t.id) === String(item.tx_id))
      ),
    );
    if (!matchTx || matchTx.approvalStatus === 'approved') return;
    matchTx.approvalStatus = 'approved';
    matchTx.approvedAt = new Date().toISOString();
    let updatedCount = 0;
    const items = Array.isArray(matchTx.items) ? matchTx.items : [];
    items.forEach((it: any) => {
      const nextBuy = Math.round((Number(it?.purchaseRate ?? it?.price) || 0) * 100) / 100;
      if (nextBuy <= 0) return;
      const p: ProductRecord | undefined =
        (it.itemId ? state.products.find((x: ProductRecord) => x.id === it.itemId) : undefined) ||
        findMatchingProduct(state.products, {
          name: String(it.itemName || ''),
          barcode: it.barcode,
          sku: it.sku,
          sourceType: it.sourceType,
          manufacturer: it.manufacturer,
          packagingType: it.packagingType,
          baseUnit: it.baseUnit || it.unit,
          packSize: it.packSize,
          packUnit: it.packUnit,
        }) ||
        undefined;
      if (!p) return;
      const prevBuy = Number(p.purchaseRate || 0);
      p.purchaseRate = nextBuy;
      if (it.batchId) {
        const batch = (p.batches || []).find(b => b.id === it.batchId);
        if (batch) batch.purchaseRate = nextBuy;
      }
      if (nextBuy !== prevBuy) {
        p.rateHistory = Array.isArray(p.rateHistory) ? p.rateHistory : [];
        p.rateHistory.unshift({ price: p.sellingRate, purchaseRate: nextBuy, date: matchTx.date || todayISO() });
        updatedCount += 1;
      }
      p.updatedAt = new Date().toISOString();
      recomputeProductAggregates(p);
    });
    saveState();
    renderAll();
    if (updatedCount > 0) {
      showToast(`Purchase rate updated for ${updatedCount} ${updatedCount === 1 ? 'product' : 'products'}`);
    }
  }
  const onApprovalUpdatedEvent = (e: Event) => {
    const item = (e as CustomEvent)?.detail?.item;
    if (item?.status === 'approved') applyApprovedPurchaseRates(item);
  };
  const onBarcodeScannedEvent = (e: Event) => {
    const detail = (e as CustomEvent)?.detail || {};
    handleBarcodeScanned(String(detail.raw || ''), String(detail.target || 'product'));
  };
  const onUserQrScannedEvent = (e: Event) => {
    const detail = (e as CustomEvent)?.detail || {};
    handleUserQrScanned(String(detail.raw || ''), String(detail.email || ''));
  };
  window.addEventListener('denapawna:approval-updated', onApprovalUpdatedEvent);
  window.addEventListener(BARCODE_SCANNED_EVENT, onBarcodeScannedEvent);
  window.addEventListener(USER_QR_SCANNED_EVENT, onUserQrScannedEvent);
  document.addEventListener('click', onClick);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('focusout', onFocusOut);
  Object.defineProperty(window, 'currentLedgerProdId', { get() { return currentLedgerProdId; }, configurable: true });

  function updateApprovalsBadge(items: any[]) {
    const badge = document.getElementById('approvals-badge');
    if (!badge) return;
    const pending = (Array.isArray(items) ? items : []).filter((a) => a?.status === 'pending').length;
    badge.textContent = pending > 99 ? '99+' : String(pending);
    badge.classList.toggle('hidden', pending === 0);
    badge.classList.toggle('inline-flex', pending > 0);
  }
  function startApprovalsWebSocket() {
    if (!isSupabaseConfigured()) {
      useKhataStore.getState().setApprovalsWsStatus('disconnected');
      return null;
    }
    fetchApprovalsFromCloud()
      .then((rows) => {
        useKhataStore.getState().setApprovals(rows);
        queryClient.setQueryData(queryKeys.approvals, rows);
        updateApprovalsBadge(rows);
      })
      .catch((err) => console.warn('Approvals load failed:', err?.message || err));
    const ownerId = String(state.user?.id || '').trim() || undefined;
    return subscribeApprovalsRealtime(
      (payload) => {
        const store = useKhataStore.getState();
        if (payload.event === 'DELETE' && payload.id) {
          store.removeApproval(payload.id);
        } else if (payload.event === 'UPSERT' && payload.item) {
          const isNewPending =
            payload.item.status === 'pending' &&
            !store.approvals.some((a) => a.id === payload.item!.id);
          store.upsertApproval(payload.item);
          if (payload.item.status === 'approved') {
            applyApprovedPurchaseRates(payload.item);
          }
          if (isNewPending) {
            showToast(`New approval request: ${payload.item.title}`, 'info');
          }
        }
        queryClient.setQueryData(queryKeys.approvals, useKhataStore.getState().approvals);
        updateApprovalsBadge(useKhataStore.getState().approvals);
      },
      (wsStatus) => {
        useKhataStore.getState().setApprovalsWsStatus(wsStatus);
      },
      ownerId,
    );
  }

  loadState();
  state.theme = 'light';
  applyTheme();
  enterApp(false);
  try { handleUserQrDeepLink(); } catch {}
  updateSyncStatusUI(isSupabaseConfigured() ? 'syncing' : 'idle');
  syncSupabaseSession();
  tryCloudLoad(false);
  void refreshSharedKhatas();
  const realtimeChannel = startRealtimeSync();
  const approvalsChannel = startApprovalsWebSocket();
  const unsubStore = useKhataStore.subscribe((st) => {
    updateSyncStatusUI(st.syncStatus);
    updateApprovalsBadge(st.approvals);
  });
  return {
    getState: () => state,
    cleanup: () => {
      (window as any).__denapawnaInitialized = false;
      try { billQrCleanup?.(); } catch {}
      try { userQrCleanup?.(); } catch {}
      try { authStateSub?.unsubscribe?.(); } catch {}
      try { if (cloudSaveTimer !== null) clearTimeout(cloudSaveTimer); } catch {}
      try { if (storeListingsTimer !== null) clearTimeout(storeListingsTimer); } catch {}
      try { modalCloseTimers.forEach((t) => clearTimeout(t)); modalCloseTimers.clear(); } catch {}
      try { unsubStore(); } catch {}
      try { realtimeChannel?.unsubscribe?.(); } catch {}
      try { approvalsChannel?.unsubscribe?.(); } catch {}
      try {
        document.removeEventListener('click', onClick);
        document.removeEventListener('submit', onSubmit);
        document.removeEventListener('input', onInput);
        document.removeEventListener('change', onChange);
        document.removeEventListener('focusout', onFocusOut);
        window.removeEventListener(BARCODE_SCANNED_EVENT, onBarcodeScannedEvent);
        window.removeEventListener(USER_QR_SCANNED_EVENT, onUserQrScannedEvent);
        window.removeEventListener('denapawna:approval-updated', onApprovalUpdatedEvent);
      } catch {}
    },
  };
}

