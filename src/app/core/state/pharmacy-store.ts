import {computed, inject} from '@angular/core';
import {forkJoin, of} from 'rxjs';
import {catchError, finalize, map, shareReplay, tap} from 'rxjs/operators';
import {signalStore, withState, withComputed, withMethods, patchState} from '@ngrx/signals';
import {PharmacyApi} from '../services/pharmacy-api';
import {
  clearStoredJwt,
  readStoredJwt,
  writeStoredJwt,
} from '../services/auth-session.storage';
import {
  BatchItem,
  PrescriptionItem,
  SaleRecord,
  PurchaseOrderRecord,
  StockTransferRecord,
  ReturnItemRecord,
  AuditItemRecord,
  CartItem,
  CartAllocation,
  PosSession,
  UserRole,
  RoleConfig,
  UserProfile,
  LiveProfile,
  ProfileActivityItem,
  ProfileUpdateRequest,
  FefoNotification,
  FefoUrgency,
  StorageZone,
  ZoneBatchItem,
  HeatmapDensityLevel,
  FefoBatchSuggestion,
  PrescriptionLineRequirement,
  PrescriptionLineFulfillment,
  PrescriptionFulfillmentPlan,
  LookupValueRecord,
} from '../models/pharmacy.models';

export interface ToastMessage {
  id: number;
  title: string;
  detail?: string;
  type?: 'info' | 'success' | 'warn' | 'error';
}

export interface CopilotMessage {
  sender: 'user' | 'assistant';
  text: string;
  source?: string;
  time: string;
}

export interface PharmacySettings {
  name: string;
  phone: string;
  address: string;
  currency: string;
  lowStockAlerts: boolean;
  expiryAlerts: boolean;
  rxVerificationRequired: boolean;
}

export interface LookupGroup {
  /** Frontend / API code (e.g. generics) from LookupType.code */
  id: string;
  /** Backend enum name (e.g. GENERICS) */
  type: string;
  label: string;
  description: string;
  values: LookupValueRecord[];
}

export interface PharmacyState {
  /**
   * Authentication state – true after a successful login.
   */
  isAuthenticated: boolean;
  /**
   * Username from the backend (lower‑case email).
   */
  authUsername: string;
  /**
   * Raw list of roles returned by the backend (e.g. ['ADMIN']).
   */
  authRoles: string[];
  /**
   * Raw list of permissions returned by the backend (e.g. ['sale','inventory']).
   */
  authPermissions: string[];

  batches: BatchItem[];
  prescriptions: PrescriptionItem[];
  sales: SaleRecord[];
  purchaseOrders: PurchaseOrderRecord[];
  transfers: StockTransferRecord[];
  returns: ReturnItemRecord[];
  auditLog: AuditItemRecord[];
  cart: CartItem[];
  isLoading: boolean;
  currentRole: UserRole;
  fefoEnabled: boolean;
  acknowledgedFefoBatchIds: number[];
  toasts: ToastMessage[];
  lastReceipt: SaleRecord | null;
  jwtToken: string;
  copilotMessages: CopilotMessage[];
  settings: PharmacySettings;
  lookupGroups: LookupGroup[];
  userProfiles: Record<UserRole, UserProfile>;
  liveProfile: LiveProfile | null;
  profileActivity: ProfileActivityItem[];
  discount: number;
  /** Parallel POS checkout tabs (soft-held stock per session). */
  posSessions: PosSession[];
  activePosSessionId: string;
}

const ROLES_MAP: Record<UserRole, RoleConfig> = {
  Admin: {
    role: 'Admin',
    label: 'Administrator',
    name: 'Alex Smith',
    initials: 'AS',
    pages: [
      'dashboard',
      'pos',
      'sales-history',
      'customers',
      'inventory',
      'prescriptions',
      'purchases',
      'reorder',
      'returns',
      'copilot',
      'branches',
      'audit',
      'users',
      'roles',
      'employees',
      'reports',
      'settings',
      'profile',
    ],
    actions: [
      'sale',
      'inventory',
      'prescription',
      'purchase',
      'reorder',
      'return',
      'branch',
      'settings',
    ],
  },
  Pharmacist: {
    role: 'Pharmacist',
    label: 'Pharmacist',
    name: 'Samira Ahmed',
    initials: 'SA',
    pages: [
      'dashboard',
      'pos',
      'sales-history',
      'customers',
      'inventory',
      'prescriptions',
      'copilot',
      'returns',
      'reports',
      'profile',
    ],
    actions: ['sale', 'prescription', 'return'],
  },
  Cashier: {
    role: 'Cashier',
    label: 'Cashier',
    name: 'Rafi Hasan',
    initials: 'RH',
    pages: ['dashboard', 'pos', 'sales-history', 'customers', 'returns', 'profile'],
    actions: ['sale', 'return'],
  },
  Inventory: {
    role: 'Inventory',
    label: 'Inventory manager',
    name: 'Nabila Karim',
    initials: 'NK',
    pages: ['dashboard', 'inventory', 'purchases', 'reorder', 'branches', 'reports', 'profile'],
    actions: ['inventory', 'purchase', 'reorder', 'branch'],
  },
  BranchManager: {
    role: 'BranchManager',
    label: 'Branch manager',
    name: 'Mahmud Hasan',
    initials: 'MH',
    pages: [
      'dashboard',
      'pos',
      'sales-history',
      'customers',
      'inventory',
      'purchases',
      'reorder',
      'returns',
      'branches',
      'employees',
      'reports',
      'profile',
    ],
    actions: ['sale', 'inventory', 'purchase', 'reorder', 'return', 'branch'],
  },
};

function createPosSession(
  overrides: Partial<PosSession> = {},
): PosSession {
  const id =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    label: 'Walk-in',
    customerId: null,
    customerName: 'Walk-in customer',
    payment: 'Cash',
    cart: [],
    discount: 0,
    ...overrides,
  };
}

const bootstrapPosSession = createPosSession();

const initialState: PharmacyState = {
  batches: [],
  prescriptions: [],
  sales: [],
  purchaseOrders: [],
  transfers: [],
  returns: [],
  auditLog: [],
  cart: [],
  discount: 0,
  posSessions: [bootstrapPosSession],
  activePosSessionId: bootstrapPosSession.id,
  isLoading: false,
  currentRole: 'Admin',
  fefoEnabled: true,
  acknowledgedFefoBatchIds: [],
  toasts: [],
  jwtToken: '',
  lastReceipt: null,
  isAuthenticated: false,
  authUsername: '',
  authRoles: [],
  authPermissions: [],
  copilotMessages: [
    {
      sender: 'assistant',
      text: 'Hi! I am your AI Pharmacy Copilot. Grounded in your inventory, batch expirations, and prescription queues, I can answer operational queries, check drug safety notes, and advise on reorder prioritization. What would you like to know?',
      time: 'Ready',
      source: 'gemini-3.8-flash',
    },
  ],
  settings: {
    name: 'MediFlow Pharmacy',
    phone: '+880 1XXX-XXXXXX',
    address: 'Dhanmondi, Dhaka, Bangladesh',
    currency: 'BDT (৳)',
    lowStockAlerts: true,
    expiryAlerts: true,
    rxVerificationRequired: true,
  },
  lookupGroups: [],
  userProfiles: {
    Admin: {
      name: 'Alex Smith',
      email: 'admin@mediflow.io',
      phone: '+880 1711-234567',
      licenseNumber: 'DGDA-ADMIN-2024-001',
      branch: 'Dhanmondi (HQ)',
      shift: 'Executive Operations (08:00 - 18:00)',
      pin: '9420',
      twoFactorEnabled: true,
      avatarBg: '#D6F599',
      bio: 'Principal Pharmacy Operations Director overseeing multi-branch FEFO logistics, clinical compliance, and financial audits.',
      joinedDate: 'Jan 15, 2024',
    },
    Pharmacist: {
      name: 'Samira Ahmed',
      email: 'pharmacist@mediflow.io',
      phone: '+880 1712-345678',
      licenseNumber: 'PCB-REG-94820-DH',
      branch: 'Dhanmondi (HQ)',
      shift: 'Morning Clinical Safety (08:00 - 16:00)',
      pin: '1122',
      twoFactorEnabled: true,
      avatarBg: '#9DE8D7',
      bio: 'Licensed Clinical Pharmacist specializing in prescription review, drug interaction safety screening, and dosage appropriateness.',
      joinedDate: 'Mar 10, 2024',
    },
    Cashier: {
      name: 'Rafi Hasan',
      email: 'cashier@mediflow.io',
      phone: '+880 1713-456789',
      licenseNumber: 'POS-OP-084',
      branch: 'Dhanmondi (HQ)',
      shift: 'Retail POS Terminal 1 (09:00 - 17:00)',
      pin: '4455',
      twoFactorEnabled: false,
      avatarBg: '#FED7AA',
      bio: 'Certified POS Operator skilled in high-velocity barcode checkout, split payment processing, and customer billing reconciliation.',
      joinedDate: 'Jun 01, 2024',
    },
    Inventory: {
      name: 'Nabila Karim',
      email: 'inventory@mediflow.io',
      phone: '+880 1714-567890',
      licenseNumber: 'INV-MGR-012',
      branch: 'Uttara Hub',
      shift: 'Supply Chain & Stock Intake (07:00 - 15:00)',
      pin: '7788',
      twoFactorEnabled: true,
      avatarBg: '#BBF7D0',
      bio: 'Warehouse and inventory specialist managing FEFO lot rotation, purchase intake staging, and inter-branch stock transfers.',
      joinedDate: 'Feb 20, 2024',
    },
    BranchManager: {
      name: 'Mahmud Hasan',
      email: 'branch@mediflow.io',
      phone: '+880 1715-678901',
      licenseNumber: 'BM-MIRPUR-003',
      branch: 'Mirpur Outlet',
      shift: 'Branch Operations General (09:00 - 18:00)',
      pin: '3344',
      twoFactorEnabled: true,
      avatarBg: '#B4B8FB',
      bio: 'Regional Branch Manager tracking revenue targets, staff shift allocations, and local medication inventory availability.',
      joinedDate: 'Aug 12, 2024',
    },
  },
  liveProfile: null,
  profileActivity: [],
};

let toastCounter = 1;

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function mapLiveToUserProfile(live: LiveProfile): UserProfile {
  const joined = live.joinDate
    ? new Date(live.joinDate).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';
  return {
    name: live.fullName || live.username,
    email: live.email || live.username,
    phone: live.phone || '',
    licenseNumber: live.employeeCode || live.username,
    branch: live.branch || '',
    shift: live.shift || '',
    pin: live.pin || '',
    twoFactorEnabled: live.twoFactorEnabled,
    avatarBg: live.avatarBg || '#D6F599',
    bio: live.notes || '',
    joinedDate: joined,
    designation: live.designation || undefined,
    department: live.department || undefined,
    username: live.username,
    employeeId: live.employeeId,
    initials: initialsFromName(live.fullName || live.username),
  };
}

export const PharmacyStore = signalStore(
  {providedIn: 'root'},
  withState(initialState),
  withComputed((store) => {
    const roleConfig = computed(() => ROLES_MAP[store.currentRole()]);

    const lowStockBatches = computed(() =>
      store.batches().filter((b) => b.stock <= b.reorder),
    );

    const nearExpiryBatches = computed(() => {
      const today = Date.now();
      return store.batches().filter((b) => {
        const exp = new Date(b.expiry).getTime();
        const days = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
        return days <= 90;
      });
    });

    const attentionCount = computed(
      () =>
        new Set([
          ...lowStockBatches().map((b) => b.id),
          ...nearExpiryBatches().map((b) => b.id),
        ]).size,
    );

    const pendingRxCount = computed(
      () =>
        store
          .prescriptions()
          .filter(
            (p) => p.status === 'Pending review' || p.status === 'On hold',
          ).length,
    );

    const activePosSession = computed(() => {
      const sessions = store.posSessions();
      return (
        sessions.find((s) => s.id === store.activePosSessionId()) ||
        sessions[0] ||
        createPosSession()
      );
    });

    const cartCount = computed(() =>
      store.cart().reduce((sum, item) => sum + item.qty, 0),
    );

    const cartSubtotal = computed(() =>
      store.cart().reduce((sum, item) => sum + item.qty * item.price, 0),
    );

    const cartTotal = computed(() =>
      Math.max(0, cartSubtotal() - store.discount()),
    );

    const todayRevenue = computed(() => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      return store.sales()
        .filter((s) => {
          const t = new Date(s.date).getTime();
          return t >= start.getTime() && t < end.getTime();
        })
        .reduce((sum, s) => sum + s.total, 0);
    });

    const todaySales = computed(() => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      return store.sales().filter((s) => {
        const t = new Date(s.date).getTime();
        return t >= start.getTime() && t < end.getTime();
      }).length;
    });

    const currentProfile = computed(() => {
      const live = store.liveProfile();
      if (live) {
        return mapLiveToUserProfile(live);
      }
      return store.userProfiles()[store.currentRole()];
    });

    const profileInitials = computed(() => {
      const live = store.liveProfile();
      if (live?.fullName) {
        return initialsFromName(live.fullName);
      }
      return ROLES_MAP[store.currentRole()].initials;
    });

    const fefoNotifications = computed<FefoNotification[]>(() => {
      if (!store.settings().expiryAlerts) {
        return [];
      }
      const today = Date.now();
      const batchesWithStock = store.batches().filter((b) => b.stock > 0);

      // Sort by expiry date ascending (FEFO order)
      const sorted = [...batchesWithStock].sort((a, b) =>
        a.expiry.localeCompare(b.expiry),
      );

      // Track the earliest batch for each SKU
      const earliestSkuMap = new Map<string, number>();
      for (const b of sorted) {
        if (!earliestSkuMap.has(b.sku)) {
          earliestSkuMap.set(b.sku, b.id);
        }
      }

      // Filter to batches nearing expiry within 90 days
      const nearExp = sorted.filter((b) => {
        const exp = new Date(b.expiry).getTime();
        const days = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
        return days <= 90;
      });

      return nearExp.map((b, index) => {
        const exp = new Date(b.expiry).getTime();
        const daysRemaining = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
        let urgency: FefoUrgency = 'attention';
        let urgencyLabel = `Approaching (${daysRemaining}d)`;

        if (daysRemaining <= 30) {
          urgency = 'critical';
          urgencyLabel = `Critical (${daysRemaining}d)`;
        } else if (daysRemaining <= 60) {
          urgency = 'warning';
          urgencyLabel = `Warning (${daysRemaining}d)`;
        }

        return {
          id: `fefo-batch-${b.id}`,
          batchId: b.id,
          medicine: b.medicine,
          generic: b.generic,
          sku: b.sku,
          barcode: b.barcode,
          batch: b.batch,
          branch: b.branch,
          expiry: b.expiry,
          stock: b.stock,
          reorder: b.reorder,
          price: b.price,
          cost: b.cost,
          category: b.category,
          supplier: b.supplier,
          emoji: b.emoji,
          daysRemaining,
          urgency,
          urgencyLabel,
          atRiskValue: Math.round(b.stock * b.price * 100) / 100,
          fefoRank: index + 1,
          isEarliestForSku: earliestSkuMap.get(b.sku) === b.id,
          acknowledged: store.acknowledgedFefoBatchIds().includes(b.id),
        };
      });
    });

    const unacknowledgedFefoCount = computed(
      () => fefoNotifications().filter((n) => !n.acknowledged).length,
    );

    const criticalFefoCount = computed(
      () =>
        fefoNotifications().filter(
          (n) => n.urgency === 'critical' && !n.acknowledged,
        ).length,
    );

    const warningFefoCount = computed(
      () =>
        fefoNotifications().filter(
          (n) => n.urgency === 'warning' && !n.acknowledged,
        ).length,
    );

    const fefoAtRiskTotal = computed(() =>
      fefoNotifications().reduce((sum, n) => sum + n.atRiskValue, 0),
    );

    const storageZones = computed<StorageZone[]>(() => {
      const today = Date.now();
      const allBatches = store.batches();

      const zoneDefs = [
        {
          id: 'zone-a',
          code: 'Zone A',
          name: 'Cold-Chain Biologicals & Vaccines',
          shortDescription: 'Temperature-controlled medical refrigerator units (2°C - 8°C)',
          temperature: '2°C - 8°C (Cold Storage)',
          icon: 'ac_unit',
          shelves: ['Shelf A1 (Biologics)', 'Shelf A2 (Insulin Racks)', 'Shelf A3 (Vaccines)'],
          matchesCategory: (cat: string) =>
            cat.toLowerCase().includes('cold') ||
            cat.toLowerCase().includes('vaccine') ||
            cat.toLowerCase().includes('biologic'),
          gridArea: 'col-span-1',
        },
        {
          id: 'zone-b',
          code: 'Zone B',
          name: 'Fast-Move Counter Dispensing Bay',
          shortDescription: 'High-frequency OTC analgesics, antipyretics & acute pain relief',
          temperature: '15°C - 25°C (Controlled Room)',
          icon: 'speed',
          shelves: ['Shelf B1 (Fast-Turn)', 'Shelf B2 (Paracetamol)', 'Shelf B3 (Topical)'],
          matchesCategory: (cat: string) => cat.toLowerCase().includes('analgesic'),
          gridArea: 'col-span-1 md:col-span-2',
        },
        {
          id: 'zone-c',
          code: 'Zone C',
          name: 'Central Rx Prescription Core',
          shortDescription: 'Prescription antibiotics, quinolones, GI therapeutics & capsules',
          temperature: '15°C - 25°C (Controlled Room)',
          icon: 'medication',
          shelves: ['Shelf C1 (Antibiotics)', 'Shelf C2 (Quinolones)', 'Shelf C3 (GI Omeprazole)', 'Shelf C4 (Chronic)'],
          matchesCategory: (cat: string) =>
            cat.toLowerCase().includes('antibiotic') ||
            cat.toLowerCase().includes('gastro'),
          gridArea: 'col-span-1 md:col-span-2',
        },
        {
          id: 'zone-d',
          code: 'Zone D',
          name: 'Controlled Substances Safe Vault',
          shortDescription: 'High-security biometric safe for Schedule II-IV regulated agents',
          temperature: '15°C - 25°C (Secure Vault)',
          icon: 'lock',
          shelves: ['Vault Shelf D1 (Schedule II)', 'Vault Shelf D2 (Sedatives)'],
          matchesCategory: (cat: string) =>
            cat.toLowerCase().includes('controlled') ||
            cat.toLowerCase().includes('narcotic'),
          gridArea: 'col-span-1',
        },
        {
          id: 'zone-e',
          code: 'Zone E',
          name: 'Bulk Pallet Racking & Logistics',
          shortDescription: 'Floor racking for cartons, oral rehydration salts & vitamin cases',
          temperature: '15°C - 28°C (Bulk Warehouse)',
          icon: 'inventory_2',
          shelves: ['Pallet E1 (ORS)', 'Pallet E2 (Vitamins)', 'Rack E3 (Bulk Syrups)'],
          matchesCategory: (cat: string) =>
            cat.toLowerCase().includes('rehydration') ||
            cat.toLowerCase().includes('vitamin') ||
            cat.toLowerCase().includes('other'),
          gridArea: 'col-span-1 md:col-span-2',
        },
        {
          id: 'zone-f',
          code: 'Zone F',
          name: 'Near-Expiry Quarantine & Staging Bay',
          shortDescription: 'Dedicated quarantine rack for markdown clearance and vendor returns',
          temperature: '15°C - 22°C (Staging Bay)',
          icon: 'warning',
          shelves: ['Staging Shelf F1 (Markdown)', 'Staging Shelf F2 (Return/Disposal)'],
          matchesCategory: () => false,
          gridArea: 'col-span-1',
        },
      ];

      return zoneDefs.map((def) => {
        const matched = allBatches.filter((b) => def.matchesCategory(b.category));

        const zoneBatchItems: ZoneBatchItem[] = matched.map((b, idx) => {
          const exp = new Date(b.expiry).getTime();
          const daysRemaining = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
          const shelf = def.shelves[idx % def.shelves.length];
          const isNearExpiry = daysRemaining <= 90 && b.stock > 0;
          const atRiskValue = isNearExpiry ? Math.round(b.stock * b.price * 100) / 100 : 0;

          return {
            ...b,
            shelf,
            daysRemaining,
            isNearExpiry,
            atRiskValue,
          };
        });

        const totalBatches = zoneBatchItems.length;
        const totalUnits = zoneBatchItems.reduce((sum, b) => sum + b.stock, 0);
        const nearExpiryBatches = zoneBatchItems.filter((b) => b.isNearExpiry).length;
        const nearExpiryUnits = zoneBatchItems
          .filter((b) => b.isNearExpiry)
          .reduce((sum, b) => sum + b.stock, 0);
        const criticalUnits = zoneBatchItems
          .filter((b) => b.daysRemaining <= 30 && b.stock > 0)
          .reduce((sum, b) => sum + b.stock, 0);
        const atRiskCapital = zoneBatchItems.reduce((sum, b) => sum + b.atRiskValue, 0);

        const densityPercent =
          totalUnits > 0 ? Math.round((nearExpiryUnits / totalUnits) * 1000) / 10 : 0;

        let densityLevel: HeatmapDensityLevel = 'safe';
        let statusLabel = 'Safe Expiry Window';

        if (densityPercent >= 35 || criticalUnits > 20) {
          densityLevel = 'critical';
          statusLabel = 'Critical Expiry Hotspot';
        } else if (densityPercent >= 15 || nearExpiryUnits > 15) {
          densityLevel = 'elevated';
          statusLabel = 'Elevated Risk Density';
        } else if (densityPercent > 0) {
          densityLevel = 'moderate';
          statusLabel = 'Moderate Expiry Density';
        }

        return {
          id: def.id,
          code: def.code,
          name: def.name,
          shortDescription: def.shortDescription,
          temperature: def.temperature,
          icon: def.icon,
          shelves: def.shelves,
          totalBatches,
          totalUnits,
          nearExpiryBatches,
          nearExpiryUnits,
          criticalUnits,
          densityPercent,
          atRiskCapital,
          densityLevel,
          statusLabel,
          batches: zoneBatchItems,
          branch: 'Dhanmondi (HQ)',
          gridArea: def.gridArea,
        };
      });
    });

    const hotZonesCount = computed(
      () =>
        storageZones().filter(
          (z) => z.densityLevel === 'critical' || z.densityLevel === 'elevated',
        ).length,
    );

    const highestDensityZone = computed(() => {
      const sorted = [...storageZones()].sort(
        (a, b) => b.densityPercent - a.densityPercent,
      );
      return sorted[0];
    });

    const totalHotZoneCapital = computed(() =>
      storageZones()
        .filter(
          (z) => z.densityLevel === 'critical' || z.densityLevel === 'elevated',
        )
        .reduce((sum, z) => sum + z.atRiskCapital, 0),
    );

    return {
      roleConfig,
      currentProfile,
      profileInitials,
      lowStockBatches,
      nearExpiryBatches,
      fefoNotifications,
      unacknowledgedFefoCount,
      criticalFefoCount,
      warningFefoCount,
      fefoAtRiskTotal,
      storageZones,
      hotZonesCount,
      highestDensityZone,
      totalHotZoneCapital,
      attentionCount,
      pendingRxCount,
      activePosSession,
      cartCount,
      cartSubtotal,
      cartTotal,
      todayRevenue,
      todaySales,
    };
  }),
  withMethods((store, api = inject(PharmacyApi)) => {
    function showToast(
      title: string,
      detail?: string,
      type: ToastMessage['type'] = 'info',
    ) {
      const newToast: ToastMessage = {
        id: toastCounter++,
        title,
        detail,
        type,
      };
      patchState(store, {toasts: [...store.toasts(), newToast]});
      setTimeout(() => {
        patchState(store, {
          toasts: store.toasts().filter((t) => t.id !== newToast.id),
        });
      }, 3500);
    }

    function loadLookupGroups() {
      return forkJoin({
        types: api.getLookupTypes(),
        values: api.getLookupValues(),
      }).pipe(
        tap({
          next: ({types, values}) => {
            const groups: LookupGroup[] = types.map((t) => ({
              id: t.code,
              type: t.name,
              label: t.label,
              description: t.description,
              values: values
                .filter((v) => v.lookupType === t.name || v.lookupTypeCode === t.code)
                .sort((a, b) => a.sortOrder - b.sortOrder || a.value.localeCompare(b.value)),
            }));
            patchState(store, {lookupGroups: groups});
          },
          error: (err: Error) => {
            showToast('Lookup load failed', err.message, 'error');
          },
        }),
        catchError(() => of({types: [], values: []})),
      );
    }

    const ACTION_PERMISSION_PREFIXES: Record<string, string[]> = {
      sale: ['sale:'],
      inventory: ['batch:'],
      prescription: ['prescription:'],
      purchase: ['purchase:'],
      reorder: ['purchase:', 'batch:'],
      return: ['return:'],
      branch: ['transfer:'],
      settings: ['pharmacy_setting:', 'lookup_setting:', 'branch_setting:'],
      audit: ['ops_audit:', 'audit:'],
    };

    /** Mutating actions require write grants — read grants alone are not enough. */
    const MUTATING_ACTION_ANY: Record<string, string[]> = {
      sale: ['sale:create'],
      prescription: ['prescription:create', 'prescription:update'],
      purchase: ['purchase:create', 'purchase:update'],
      reorder: ['purchase:create'],
      return: ['return:create', 'return:update'],
      branch: ['transfer:create', 'transfer:update'],
      inventory: ['batch:create', 'batch:update'],
    };

    /** Page → any of these permissions grants menu/route access. Empty = authenticated only. */
    const PAGE_PERMISSIONS: Record<string, string[]> = {
      dashboard: [],
      profile: [],
      pos: ['sale:read', 'sale:create'],
      'sales-history': ['sale:read'],
      customers: ['customer:read'],
      inventory: ['batch:read'],
      prescriptions: ['prescription:read'],
      purchases: ['purchase:read'],
      reorder: ['purchase:read', 'batch:read'],
      returns: ['return:read'],
      copilot: ['copilot:use'],
      branches: ['transfer:read'],
      audit: ['ops_audit:read', 'audit:read'],
      users: ['user:read', 'user:create'],
      access: ['user:read', 'user:create'],
      roles: ['role:read', 'role:create'],
      employees: ['employee:read', 'employee:create'],
      reports: ['sale:read', 'batch:read', 'purchase:read'],
      settings: [
        'pharmacy_setting:read',
        'pharmacy_setting:update',
        'lookup_setting:read',
        'lookup_setting:update',
        'branch_setting:read',
        'branch_setting:create',
        'branch_setting:update',
      ],
      'pharmacy-setting': ['pharmacy_setting:read', 'pharmacy_setting:update'],
      'lookup-setting': ['lookup_setting:read', 'lookup_setting:update'],
      'branch-setting': [
        'branch_setting:read',
        'branch_setting:create',
        'branch_setting:update',
      ],
    };

    /** Same semantics as Spring hasRole('ADMIN') — accepts "ADMIN" or "ROLE_ADMIN". */
    function hasRole(role: string): boolean {
      const normalized = role.replace(/^ROLE_/i, '').toUpperCase();
      return store.authRoles().some((r) => r.toUpperCase() === normalized);
    }

    /** Same semantics as Spring hasAnyRole(...). */
    function hasAnyRole(...roles: string[]): boolean {
      return roles.some((role) => hasRole(role));
    }

    /**
     * Silent permission check (no toast).
     * Supports exact grants (sale:create), action keys (sale → sale:*), and ADMIN bypass.
     */
    function checkPermission(actionOrPermission: string): boolean {
      if (hasRole('ADMIN')) return true;
      const perms = store.authPermissions();
      if (perms.includes(actionOrPermission)) return true;
      const prefixes = ACTION_PERMISSION_PREFIXES[actionOrPermission] ?? [
        `${actionOrPermission}:`,
      ];
      return prefixes.some((prefix) =>
        perms.some((p) => p === prefix.slice(0, -1) || p.startsWith(prefix)),
      );
    }

    function auditActor(): {user: string; role: string} {
      return {
        user: store.authUsername() || 'system',
        role: store.authRoles()[0] || store.roleConfig().label,
      };
    }

    function resolveSellingBranch(): string {
      const raw =
        store.liveProfile()?.branch ||
        store.userProfiles()[store.currentRole()]?.branch ||
        'Dhanmondi';
      const cleaned = raw.split('(')[0].trim();
      if (!cleaned || cleaned.toLowerCase() === 'downtown flagship') {
        return 'Dhanmondi';
      }
      return cleaned;
    }

    /** Enforcing action check: toasts on deny. Mutating actions need write grants. */
    function canPerform(action: string): boolean {
      if (hasRole('ADMIN')) return true;
      const required = MUTATING_ACTION_ANY[action];
      const allowed = required
        ? required.some((perm) => store.authPermissions().includes(perm))
        : checkPermission(action);
      if (!allowed) {
        showToast(
          'Permission denied',
          `Your account cannot perform "${action}".`,
          'warn',
        );
      }
      return allowed;
    }

    /** Menu/route access from authRoles + authPermissions only. */
    function canAccessPage(page: string): boolean {
      if (!store.isAuthenticated()) return false;
      if (hasRole('ADMIN')) return true;

      const key = page.replace(/^\//, '').split('/')[0] || page;
      if (key === 'employees') {
        return (
          hasAnyRole('BRANCH_MANAGER') ||
          checkPermission('employee:read') ||
          checkPermission('employee:create')
        );
      }

      const required = PAGE_PERMISSIONS[key];
      if (required === undefined) return false;
      if (required.length === 0) return true;
      return required.some((perm) => checkPermission(perm));
    }

    /** Enforcing check: toasts on deny. Prefer checkPermission for silent UI gates. */
    function hasPermission(permission: string): boolean {
      const allowed = checkPermission(permission);
      if (!allowed) {
        showToast(
          'Permission denied',
          `Your account lacks permission "${permission}".`,
          'warn',
        );
      }
      return allowed;
    }

    function mapBackendRoleToUi(roles: string[] | Set<string> | unknown): UserRole {
      const list = Array.isArray(roles)
        ? roles
        : roles instanceof Set
          ? Array.from(roles)
          : roles && typeof roles === 'object'
            ? Object.values(roles as Record<string, string>)
            : [];
      const normalized = list.map((r) => String(r).toUpperCase());
      if (normalized.includes('ADMIN')) return 'Admin';
      if (normalized.includes('PHARMACIST')) return 'Pharmacist';
      if (normalized.includes('CASHIER')) return 'Cashier';
      if (normalized.includes('INVENTORY')) return 'Inventory';
      if (normalized.includes('BRANCH_MANAGER')) return 'BranchManager';
      // Safest display fallback — access control ignores currentRole.
      return 'Cashier';
    }

    function setToken(token: string) {
      writeStoredJwt(token);
      patchState(store, {jwtToken: token});
    }

    function toStringList(value: string[] | Set<string> | unknown): string[] {
      if (Array.isArray(value)) return value.map(String);
      if (value instanceof Set) return Array.from(value).map(String);
      if (value && typeof value === 'object') {
        return Object.values(value as Record<string, string>).map(String);
      }
      return [];
    }

    function applySession(session: {
      token?: string | null;
      username: string;
      roles: string[] | Set<string> | unknown;
      permissions: string[] | Set<string> | unknown;
    }) {
      const roles = toStringList(session.roles);
      const permissions = toStringList(session.permissions);
      const token = (session.token ?? store.jwtToken() ?? readStoredJwt()).trim();
      if (token) writeStoredJwt(token);
      patchState(store, {
        isAuthenticated: true,
        jwtToken: token,
        authUsername: session.username,
        authRoles: roles,
        authPermissions: permissions,
        currentRole: mapBackendRoleToUi(roles),
      });
    }

    function clearSession() {
      clearStoredJwt();
      const fresh = createPosSession();
      patchState(store, {
        isAuthenticated: false,
        jwtToken: '',
        authUsername: '',
        authRoles: [],
        authPermissions: [],
        liveProfile: null,
        profileActivity: [],
        cart: [],
        discount: 0,
        posSessions: [fresh],
        activePosSessionId: fresh.id,
        lastReceipt: null,
      });
    }

    /** Shared in-flight restore so APP_INITIALIZER + authGuard don't race duplicate /api/me calls. */
    let restoreInFlight: ReturnType<typeof restoreSessionOnce> | null = null;

    function restoreSessionOnce() {
      const stored = readStoredJwt();
      if (stored) {
        patchState(store, {jwtToken: stored});
      }
      return api.getMe().pipe(
        tap((me) => {
          applySession({
            token: me.token || stored || store.jwtToken(),
            username: me.username,
            roles: me.roles,
            permissions: me.permissions,
          });
        }),
        map(() => true),
        catchError(() => {
          clearSession();
          return of(false);
        }),
      );
    }

    /**
     * Ask the backend (/api/me) whether this browser still has a valid session.
     * Local JWT cache is optional; SESSION cookie + server grants are authoritative.
     */
    function restoreSession() {
      if (store.isAuthenticated()) {
        return of(true);
      }
      if (!restoreInFlight) {
        restoreInFlight = restoreSessionOnce().pipe(
          finalize(() => {
            restoreInFlight = null;
          }),
          shareReplay({bufferSize: 1, refCount: true}),
        );
      }
      return restoreInFlight;
    }

    function logout() {
      return api.logout().pipe(
        tap(() => clearSession()),
        catchError(() => {
          clearSession();
          return of(undefined);
        }),
      );
    }

    function setLiveProfile(profile: LiveProfile | null) {
      patchState(store, {liveProfile: profile});
    }

    function loadLiveProfile() {
      return api.getProfile().subscribe({
        next: (profile) => {
          patchState(store, {liveProfile: profile});
        },
        error: (err: Error) => {
          showToast('Profile load failed', err.message, 'error');
        },
      });
    }

    function loadProfileActivity() {
      return api.getProfileActivity(25).subscribe({
        next: (items) => {
          patchState(store, {profileActivity: items});
        },
      });
    }

    function saveLiveProfile(payload: ProfileUpdateRequest) {
      return api.updateProfile(payload).subscribe({
        next: (profile) => {
          patchState(store, {liveProfile: profile});
          showToast('Profile updated', 'Your profile was saved successfully.', 'success');
        },
        error: (err: Error) => {
          showToast('Profile update failed', err.message, 'error');
        },
      });
    }

    function changePassword(currentPassword: string, newPassword: string) {
      return api.changePassword(currentPassword, newPassword).subscribe({
        next: () => {
          showToast('Password changed', 'Your password was updated successfully.', 'success');
        },
        error: (err: Error) => {
          showToast('Password change failed', err.message, 'error');
        },
      });
    }

    /** Units held by other open POS sessions (soft hold across tabs). */
    function heldByOtherSessions(): Record<number, number> {
      const activeId = store.activePosSessionId();
      const held: Record<number, number> = {};
      for (const session of store.posSessions()) {
        if (session.id === activeId) continue;
        for (const item of session.cart) {
          for (const a of item.alloc) {
            held[a.batchId] = (held[a.batchId] || 0) + a.qty;
          }
        }
      }
      return held;
    }

    function allocateFEFO(sku: string, qty: number): CartAllocation[] | null {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const branch = resolveSellingBranch().toLowerCase();
      const held = heldByOtherSessions();
      const matchingBatches = store
        .batches()
        .filter((b) => {
          if (b.sku !== sku) return false;
          if (b.branch.toLowerCase() !== branch) return false;
          const exp = new Date(b.expiry);
          exp.setHours(0, 0, 0, 0);
          if (exp.getTime() < today.getTime()) return false;
          const available = b.stock - (held[b.id] || 0);
          return available > 0;
        })
        .sort((a, b) => a.expiry.localeCompare(b.expiry));

      const totalAvail = matchingBatches.reduce(
        (s, b) => s + Math.max(0, b.stock - (held[b.id] || 0)),
        0,
      );
      if (totalAvail < qty) return null;

      let remaining = qty;
      const alloc: CartAllocation[] = [];
      for (const b of matchingBatches) {
        if (remaining <= 0) break;
        const available = Math.max(0, b.stock - (held[b.id] || 0));
        if (available <= 0) continue;
        const take = Math.min(available, remaining);
        alloc.push({
          batchId: b.id,
          batch: b.batch,
          qty: take,
          expiry: b.expiry,
          branch: b.branch,
        });
        remaining -= take;
      }
      return alloc;
    }

    function persistActiveSession(
      overrides: Partial<PosSession> = {},
      cart = store.cart(),
      discount = store.discount(),
    ) {
      const activeId = store.activePosSessionId();
      const sessions = store.posSessions().map((s) =>
        s.id === activeId
          ? {
              ...s,
              cart,
              discount,
              ...overrides,
            }
          : s,
      );
      patchState(store, {posSessions: sessions});
      return sessions.find((s) => s.id === activeId) || null;
    }

    let holdSyncTimer: ReturnType<typeof setTimeout> | null = null;

    function scheduleHoldSync() {
      if (holdSyncTimer) clearTimeout(holdSyncTimer);
      holdSyncTimer = setTimeout(() => syncActiveHolds(), 300);
    }

    function syncActiveHolds() {
      const session =
        store.posSessions().find((s) => s.id === store.activePosSessionId()) ||
        null;
      if (!session) return;
      const lines = session.cart.flatMap((item) => item.alloc);
      api.upsertPosHolds(session.id, lines, session.customerId).subscribe({
        next: () => {
          persistActiveSession({holdSyncedAt: new Date().toISOString()});
        },
        error: (err: Error) => {
          showToast('Stock hold failed', err.message, 'warn');
        },
      });
    }

    function parsePrescriptionRequirements(rx: PrescriptionItem): PrescriptionLineRequirement[] {
      if (!rx.medicines || rx.medicines.trim().length === 0) {
        return [
          {
            rawText: 'Standard Rx Dispense',
            medicineName: 'Standard Rx Dispense',
            requestedQty: Math.max(1, rx.items || 1),
          },
        ];
      }

      const parts = rx.medicines.includes(';')
        ? rx.medicines.split(';')
        : rx.medicines.includes('\n')
          ? rx.medicines.split('\n')
          : rx.medicines.split(',');

      const cleanedParts = parts.map((p) => p.trim()).filter((p) => p.length > 0);
      if (cleanedParts.length === 0) {
        return [
          {
            rawText: rx.medicines,
            medicineName: rx.medicines,
            requestedQty: Math.max(1, rx.items || 1),
          },
        ];
      }

      const totalItems = Math.max(cleanedParts.length, rx.items || cleanedParts.length);
      const baseQty = Math.max(1, Math.floor(totalItems / cleanedParts.length));
      let remainder = totalItems - baseQty * cleanedParts.length;

      return cleanedParts.map((part) => {
        let requestedQty = baseQty;
        if (remainder > 0) {
          requestedQty += 1;
          remainder--;
        }

        const qtyMatch = part.match(
          /(?:x\s*|qty[:\s]*|[-–]\s*|\()(\d+)(?:\s*(?:tabs?|caps?|units?|pills?|sachets?|bottles?))?/i,
        );
        if (qtyMatch && qtyMatch[1]) {
          const parsed = parseInt(qtyMatch[1], 10);
          if (parsed > 0) requestedQty = parsed;
        }

        let cleanName = part
          .replace(
            /(?:x\s*|qty[:\s]*|[-–]\s*|\()(\d+)(?:\s*(?:tabs?|caps?|units?|pills?|sachets?|bottles?))?\)?/gi,
            '',
          )
          .trim();
        if (!cleanName) cleanName = part;

        return {
          rawText: part,
          medicineName: cleanName,
          requestedQty,
        };
      });
    }

    function findMatchingBatchesForQuery(
      query: string,
      allBatches: BatchItem[],
      targetBranch?: string,
    ): BatchItem[] {
      const q = query.toLowerCase().trim();
      if (!q) return [];

      const strippedQ = q
        .replace(/\b(\d+mg|\d+ml|\d+g|tabs?|caps?)\b/gi, '')
        .trim();

      // 1. Exact SKU or exact name/generic
      let matches = allBatches.filter((b) => {
        return (
          b.sku.toLowerCase() === q ||
          b.medicine.toLowerCase() === q ||
          b.generic.toLowerCase() === q
        );
      });

      // 2. Substring match
      if (matches.length === 0) {
        matches = allBatches.filter((b) => {
          const bMed = b.medicine.toLowerCase();
          const bGen = b.generic.toLowerCase();
          return (
            bMed.includes(q) ||
            bGen.includes(q) ||
            (strippedQ.length > 2 &&
              (bMed.includes(strippedQ) || bGen.includes(strippedQ)))
          );
        });
      }

      // 3. Token match
      if (matches.length === 0 && strippedQ.length > 2) {
        const tokens = strippedQ.split(/\s+/).filter((t) => t.length > 2);
        matches = allBatches.filter((b) => {
          const combined = `${b.medicine} ${b.generic} ${b.sku}`.toLowerCase();
          return tokens.some((t) => combined.includes(t));
        });
      }

      // Filter sellable stock (on hand and not expired)
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      let available = matches.filter((b) => {
        if (b.stock <= 0) return false;
        const exp = new Date(b.expiry);
        exp.setHours(0, 0, 0, 0);
        return exp.getTime() >= today.getTime();
      });

      // Prioritize targeted branch if requested
      if (targetBranch) {
        const branchBatches = available.filter(
          (b) => b.branch.toLowerCase() === targetBranch.toLowerCase(),
        );
        if (branchBatches.length > 0) {
          available = branchBatches;
        }
      }

      // FEFO Sort: strictly earliest expiry first
      return available.sort((a, b) => {
        const expDiff = a.expiry.localeCompare(b.expiry);
        if (expDiff !== 0) return expDiff;
        return a.stock - b.stock;
      });
    }

    function allocateMedicineLineFEFO(
      req: PrescriptionLineRequirement,
      allBatches: BatchItem[],
      targetBranch?: string,
      usedBatchQuantities: Record<number, number> = {},
    ): PrescriptionLineFulfillment {
      const candidateBatches = findMatchingBatchesForQuery(
        req.medicineName,
        allBatches,
        targetBranch,
      );
      const allocatedBatches: FefoBatchSuggestion[] = [];
      let remainingToAllocate = req.requestedQty;
      const today = new Date();

      for (let i = 0; i < candidateBatches.length; i++) {
        if (remainingToAllocate <= 0) break;
        const b = candidateBatches[i];
        const alreadyAllocated = usedBatchQuantities[b.id] || 0;
        const availableStock = Math.max(0, b.stock - alreadyAllocated);
        if (availableStock <= 0) continue;

        const take = Math.min(availableStock, remainingToAllocate);
        usedBatchQuantities[b.id] = alreadyAllocated + take;

        const expDate = new Date(b.expiry);
        const diffMs = expDate.getTime() - today.getTime();
        const daysToExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        const urgency: FefoUrgency =
          daysToExpiry <= 30
            ? 'critical'
            : daysToExpiry <= 90
              ? 'warning'
              : 'attention';

        let shelfLocation: string | undefined;
        try {
          const zone = store
            .storageZones()
            .find((z) => z.batches.some((item) => item.id === b.id));
          shelfLocation =
            zone?.batches.find((item) => item.id === b.id)?.shelf ||
            (zone ? `${zone.code}-A` : undefined);
        } catch {
          shelfLocation = undefined;
        }

        allocatedBatches.push({
          batchId: b.id,
          batchNumber: b.batch,
          sku: b.sku,
          medicineName: b.medicine,
          generic: b.generic,
          branch: b.branch,
          expiryDate: b.expiry,
          daysToExpiry,
          urgency,
          currentStock: b.stock,
          allocatedQty: take,
          remainingStockAfter: b.stock - usedBatchQuantities[b.id],
          unitPrice: b.price,
          cost: b.cost,
          shelfLocation,
          isEarliestExpiry: i === 0,
        });

        remainingToAllocate -= take;
      }

      const totalAllocated = req.requestedQty - remainingToAllocate;
      let status: PrescriptionLineFulfillment['status'];
      if (candidateBatches.length === 0) {
        status = 'unmatched';
      } else if (totalAllocated === 0) {
        status = 'out_of_stock';
      } else if (remainingToAllocate > 0) {
        status = 'partially_allocated';
      } else {
        status = 'fully_allocated';
      }

      return {
        requirement: {
          ...req,
          matchedSku: allocatedBatches[0]?.sku || candidateBatches[0]?.sku,
        },
        allocatedBatches,
        totalAllocated,
        isFullyAllocated: remainingToAllocate === 0,
        shortageQty: remainingToAllocate,
        status,
        earliestExpiryDate: allocatedBatches[0]?.expiryDate,
      };
    }

    function buildPrescriptionFulfillmentPlan(
      rx: PrescriptionItem,
      allBatches: BatchItem[],
      targetBranch?: string,
      customLines?: PrescriptionLineRequirement[],
    ): PrescriptionFulfillmentPlan {
      const requirements =
        customLines && customLines.length > 0
          ? customLines
          : parsePrescriptionRequirements(rx);

      const usedBatchQuantities: Record<number, number> = {};
      const lines: PrescriptionLineFulfillment[] = [];
      const warnings: string[] = [];

      let totalUnitsAllocated = 0;
      let totalCost = 0;
      let totalPrice = 0;
      let criticalBatchesCount = 0;
      let hasNearExpiryBatches = false;

      for (const req of requirements) {
        const line = allocateMedicineLineFEFO(
          req,
          allBatches,
          targetBranch,
          usedBatchQuantities,
        );
        lines.push(line);
        totalUnitsAllocated += line.totalAllocated;

        for (const alloc of line.allocatedBatches) {
          totalCost += alloc.cost * alloc.allocatedQty;
          totalPrice += alloc.unitPrice * alloc.allocatedQty;
          if (alloc.daysToExpiry <= 90) {
            hasNearExpiryBatches = true;
          }
          if (alloc.urgency === 'critical') {
            criticalBatchesCount++;
            warnings.push(
              `Batch ${alloc.batchNumber} for ${alloc.medicineName} expires in ${alloc.daysToExpiry} days (Critical FEFO Priority).`,
            );
          }
        }

        if (line.shortageQty > 0) {
          warnings.push(
            `Inventory shortage: "${req.medicineName}" requested ${req.requestedQty} units, but only ${line.totalAllocated} units could be allocated via FEFO.`,
          );
        } else if (line.status === 'unmatched') {
          warnings.push(
            `No matching inventory records found for prescribed item: "${req.medicineName}".`,
          );
        }
      }

      const allLinesFulfilled = lines.every((l) => l.isFullyAllocated);

      return {
        prescriptionId: rx.id,
        patient: rx.patient,
        doctor: rx.doctor,
        date: rx.date,
        lines,
        allLinesFulfilled,
        totalUnitsAllocated,
        totalCost: Math.round(totalCost * 100) / 100,
        totalPrice: Math.round(totalPrice * 100) / 100,
        hasNearExpiryBatches,
        criticalBatchesCount,
        warnings,
      };
    }

    return {
      showToast,
      canPerform,
      canAccessPage,
      hasRole,
      hasAnyRole,
      checkPermission,
      hasPermission,
      setToken,
      applySession,
      clearSession,
      restoreSession,
      logout,

      setRole(role: UserRole) {
        patchState(store, {currentRole: role});
        showToast(
          'Active role switched',
          `Viewing with ${ROLES_MAP[role].label} permissions profile.`,
          'info',
        );
      },

      updateUserProfile(data: Partial<UserProfile>) {
        const live = store.liveProfile();
        if (live) {
          saveLiveProfile({
            fullName: data.name ?? live.fullName,
            email: data.email ?? live.email,
            phone: data.phone ?? live.phone,
            branch: data.branch ?? live.branch ?? undefined,
            shift: data.shift ?? live.shift,
            notes: data.bio ?? live.notes,
            pin: data.pin ?? live.pin,
            twoFactorEnabled: data.twoFactorEnabled ?? live.twoFactorEnabled,
            avatarBg: data.avatarBg ?? live.avatarBg,
            designation: data.designation ?? live.designation ?? undefined,
            department: data.department ?? live.department,
          });
          return;
        }
        const role = store.currentRole();
        const current = store.userProfiles()[role];
        const updated = {...current, ...data};
        patchState(store, {
          userProfiles: {
            ...store.userProfiles(),
            [role]: updated,
          },
        });
        showToast(
          'Profile updated',
          'User profile information updated successfully.',
          'success',
        );
      },

      setLiveProfile,
      loadLiveProfile,
      loadProfileActivity,
      saveLiveProfile,
      changePassword,

      setBatches(batches: BatchItem[]) {
        patchState(store, {batches});
      },

      setPrescriptions(prescriptions: PrescriptionItem[]) {
        patchState(store, {prescriptions});
      },

      toggleFEFO() {
        const next = !store.fefoEnabled();
        patchState(store, {fefoEnabled: next});
        showToast(
          'FEFO Sorting',
          next
            ? 'First Expiry, First Out sorting is active.'
            : 'Default catalog sequence active.',
        );
      },

      setDiscount(discount: number) {
        const next = Math.max(0, discount);
        patchState(store, {discount: next});
        persistActiveSession({}, store.cart(), next);
      },

      openPosSession(customerName = 'Walk-in customer', customerId: number | null = null) {
        if (store.posSessions().length >= 6) {
          showToast(
            'Session limit',
            'Close a checkout tab before opening another (max 6).',
            'warn',
          );
          return;
        }
        persistActiveSession();
        const session = createPosSession({
          customerName,
          customerId,
          label: customerName === 'Walk-in customer' ? 'Walk-in' : customerName,
        });
        patchState(store, {
          posSessions: [...store.posSessions(), session],
          activePosSessionId: session.id,
          cart: [],
          discount: 0,
        });
        scheduleHoldSync();
        showToast('New checkout', `${session.label} tab opened.`);
      },

      switchPosSession(sessionId: string) {
        if (sessionId === store.activePosSessionId()) return;
        const target = store.posSessions().find((s) => s.id === sessionId);
        if (!target) return;
        persistActiveSession();
        patchState(store, {
          activePosSessionId: sessionId,
          cart: target.cart.map((item) => ({...item, alloc: [...item.alloc]})),
          discount: target.discount,
        });
      },

      closePosSession(sessionId: string) {
        const sessions = store.posSessions();
        if (sessions.length <= 1) {
          showToast('Cannot close', 'At least one checkout tab must stay open.', 'warn');
          return;
        }
        const closing = sessions.find((s) => s.id === sessionId);
        if (!closing) return;
        api.clearPosHolds(sessionId).subscribe();
        const remaining = sessions.filter((s) => s.id !== sessionId);
        const switchingAway = sessionId === store.activePosSessionId();
        if (switchingAway) {
          persistActiveSession();
        }
        const nextActive = switchingAway
          ? remaining[remaining.length - 1]
          : remaining.find((s) => s.id === store.activePosSessionId()) || remaining[0];
        patchState(store, {
          posSessions: remaining,
          activePosSessionId: nextActive.id,
          cart: switchingAway
            ? nextActive.cart.map((item) => ({...item, alloc: [...item.alloc]}))
            : store.cart(),
          discount: switchingAway ? nextActive.discount : store.discount(),
        });
        showToast('Checkout closed', `${closing.label} tab removed.`);
      },

      assignPosCustomer(customerId: number | null, customerName: string, payment?: string) {
        const name = customerName.trim() || 'Walk-in customer';
        const label = name === 'Walk-in customer' ? 'Walk-in' : name;
        const session = persistActiveSession({
          customerId,
          customerName: name,
          label,
          ...(payment ? {payment} : {}),
        });
        scheduleHoldSync();
        return session;
      },

      setPosPayment(payment: string) {
        persistActiveSession({payment});
      },

      acknowledgeFefoNotification(batchId: number) {
        if (!store.acknowledgedFefoBatchIds().includes(batchId)) {
          patchState(store, {
            acknowledgedFefoBatchIds: [...store.acknowledgedFefoBatchIds(), batchId],
          });
          showToast(
            'Batch Acknowledged',
            'Batch reviewed and flagged for FEFO dispensing protocol.',
            'info',
          );
        }
      },

      unacknowledgeFefoNotification(batchId: number) {
        patchState(store, {
          acknowledgedFefoBatchIds: store
            .acknowledgedFefoBatchIds()
            .filter((id) => id !== batchId),
        });
      },

      acknowledgeAllFefoNotifications() {
        const allIds = store.fefoNotifications().map((n) => n.batchId);
        patchState(store, {acknowledgedFefoBatchIds: allIds});
        showToast(
          'All Expiry Alerts Acknowledged',
          `${allIds.length} near-expiry batch alerts marked as acknowledged for this shift.`,
          'success',
        );
      },

      applyClearanceDiscount(batchId: number, discountPercent: number) {
        const batch = store.batches().find((b) => b.id === batchId);
        if (!batch) return;
        const newPrice = Math.max(
          1,
          Math.round(batch.price * (1 - discountPercent / 100) * 100) / 100,
        );
        api
          .updateBatch(
            batchId,
            {price: newPrice},
            store.authUsername() || store.roleConfig().name,
            store.authRoles()[0] || store.roleConfig().label,
          )
          .pipe(catchError(() => of(null)))
          .subscribe((updated) => {
            if (updated) {
              patchState(store, {
                batches: store.batches().map((b) => (b.id === batchId ? updated : b)),
              });
              showToast(
                'Clearance Markdown Applied',
                `${batch.medicine} (Batch ${batch.batch}) price updated to ৳${newPrice.toFixed(2)} (${discountPercent}% off).`,
                'success',
              );
            } else {
              showToast('Markdown failed', 'Could not update batch price on server.', 'error');
            }
          });
      },

      applyZoneClearanceDiscount(zoneId: string, discountPercent: number) {
        const zone = store.storageZones().find((z) => z.id === zoneId);
        if (!zone) return;

        const nearExpiryBatches = zone.batches.filter((b) => b.isNearExpiry);
        if (nearExpiryBatches.length === 0) {
          showToast(
            'No near-expiry lots',
            'All batches in this zone are currently within safe expiry windows.',
            'info',
          );
          return;
        }

        let pending = nearExpiryBatches.length;
        let okCount = 0;
        for (const zb of nearExpiryBatches) {
          const current = store.batches().find((b) => b.id === zb.id);
          if (!current) {
            pending -= 1;
            continue;
          }
          const newPrice = Math.max(
            1,
            Math.round(current.price * (1 - discountPercent / 100) * 100) / 100,
          );
          api
            .updateBatch(
              zb.id,
              {price: newPrice},
              store.authUsername() || store.roleConfig().name,
              store.authRoles()[0] || store.roleConfig().label,
            )
            .pipe(catchError(() => of(null)))
            .subscribe((updated) => {
              pending -= 1;
              if (updated) {
                okCount += 1;
                patchState(store, {
                  batches: store.batches().map((b) => (b.id === zb.id ? updated : b)),
                });
              }
              if (pending === 0) {
                showToast(
                  'Zone Markdown Applied',
                  `${zone.name}: ${okCount}/${nearExpiryBatches.length} near-expiry lots discounted by ${discountPercent}%.`,
                  okCount > 0 ? 'success' : 'error',
                );
              }
            });
        }
      },

      loadInitialData() {
        patchState(store, {isLoading: true});
        let pending = 7;
        let failed = 0;
        const done = () => {
          pending -= 1;
          if (pending > 0) return;
          patchState(store, {isLoading: false});
          if (failed > 0) {
            showToast(
              'Sync incomplete',
              `${failed} data feed(s) failed — previous values were kept where possible.`,
              'warn',
            );
          }
        };

        api.getBatches().subscribe({
          next: (batches) => {
            patchState(store, {batches});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        api.getPrescriptions().subscribe({
          next: (prescriptions) => {
            patchState(store, {prescriptions});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        api.getSales().subscribe({
          next: (sales) => {
            patchState(store, {sales});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        api.getPurchaseOrders().subscribe({
          next: (purchaseOrders) => {
            patchState(store, {purchaseOrders});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        api.getTransfers().subscribe({
          next: (transfers) => {
            patchState(store, {transfers});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        api.getReturns().subscribe({
          next: (returns) => {
            patchState(store, {returns});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        api.getAuditLog().subscribe({
          next: (auditLog) => {
            patchState(store, {auditLog});
            done();
          },
          error: () => {
            failed += 1;
            done();
          },
        });
        loadLookupGroups().subscribe();
        api.getPharmacySettings().subscribe({
          next: (settings) => patchState(store, {settings}),
          error: () => {
            /* keep local defaults if settings API unavailable */
          },
        });
      },

      loadLookupGroups,

      addToCart(sku: string) {
        if (!canPerform('sale')) return;

        const held = heldByOtherSessions();
        const availableBatches = store
          .batches()
          .filter((b) => b.sku === sku && b.stock - (held[b.id] || 0) > 0);
        if (!availableBatches.length) {
          showToast(
            'Out of stock',
            'No available batches on hand for this medicine.',
            'warn',
          );
          return;
        }

        const med = availableBatches[0];
        const existing = store.cart().find((i) => i.sku === sku);

        let updatedCart: CartItem[];
        if (existing) {
          const newQty = existing.qty + 1;
          const alloc = allocateFEFO(sku, newQty);
          if (!alloc) {
            showToast(
              'Stock limit reached',
              `Cannot add more than available on hand (held by other checkouts).`,
              'warn',
            );
            return;
          }
          updatedCart = store.cart().map((item) =>
            item.sku === sku ? {...item, qty: newQty, alloc} : item,
          );
        } else {
          const alloc = allocateFEFO(sku, 1);
          if (!alloc) {
            showToast('Stock unavailable', undefined, 'warn');
            return;
          }
          const newItem: CartItem = {
            sku,
            name: med.medicine,
            price: med.price,
            qty: 1,
            alloc,
          };
          updatedCart = [...store.cart(), newItem];
        }

        patchState(store, {cart: updatedCart});
        persistActiveSession({}, updatedCart, store.discount());
        scheduleHoldSync();

        const allocDetails = updatedCart.find((i) => i.sku === sku)?.alloc[0];
        showToast(
          'Added to POS sale',
          `${med.medicine} · FEFO batch ${allocDetails?.batch}`,
          'success',
        );
      },

      updateCartQty(sku: string, delta: number) {
        if (!canPerform('sale')) return;

        const existing = store.cart().find((i) => i.sku === sku);
        if (!existing) return;

        const nextQty = existing.qty + delta;
        let updatedCart: CartItem[];
        if (nextQty <= 0) {
          updatedCart = store.cart().filter((i) => i.sku !== sku);
          showToast('Item removed from cart');
        } else {
          const alloc = allocateFEFO(sku, nextQty);
          if (!alloc) {
            showToast(
              'Insufficient stock',
              'Available inventory batches cannot fulfill this quantity.',
              'warn',
            );
            return;
          }
          updatedCart = store
            .cart()
            .map((i) => (i.sku === sku ? {...i, qty: nextQty, alloc} : i));
        }
        patchState(store, {cart: updatedCart});
        persistActiveSession({}, updatedCart, store.discount());
        scheduleHoldSync();
      },

      clearCart() {
        const sessionId = store.activePosSessionId();
        patchState(store, {cart: [], discount: 0});
        persistActiveSession({}, [], 0);
        api.clearPosHolds(sessionId).subscribe();
        showToast('Cart cleared', 'All items removed.');
      },

      completeCheckout(customer?: string, payment?: string) {
        if (!canPerform('sale')) return;
        if (store.cart().length === 0) {
          showToast(
            'Cart is empty',
            'Scan or select at least one item before checkout.',
            'warn',
          );
          return;
        }

        const session = persistActiveSession({
          ...(customer
            ? {
                customerName: customer,
                label:
                  customer === 'Walk-in customer' ? 'Walk-in' : customer,
              }
            : {}),
          ...(payment ? {payment} : {}),
        });
        const actor = auditActor();
        const customerName =
          customer || session?.customerName || 'Walk-in customer';
        const pay = payment || session?.payment || 'Cash';
        const holdToken = session?.id || store.activePosSessionId();
        const customerId = session?.customerId ?? null;

        api
          .completeSale(
            customerName,
            pay,
            store.cart(),
            store.discount(),
            actor.user,
            actor.role,
            resolveSellingBranch(),
            customerId,
            holdToken,
          )
          .subscribe({
            next: (sale) => {
              if (sale) {
                const remaining = store
                  .posSessions()
                  .filter((s) => s.id !== holdToken);
                const nextSession =
                  remaining.length > 0 ? remaining[0] : createPosSession();
                const nextSessions =
                  remaining.length > 0 ? remaining : [nextSession];
                patchState(store, {
                  sales: [sale, ...store.sales()],
                  posSessions: nextSessions,
                  activePosSessionId: nextSession.id,
                  cart: nextSession.cart,
                  discount: nextSession.discount,
                  isLoading: false,
                  lastReceipt: sale,
                });
                api.getBatches().subscribe({
                  next: (batches) => patchState(store, {batches}),
                  error: () => undefined,
                });
                api.getAuditLog().subscribe({
                  next: (auditLog) => patchState(store, {auditLog}),
                  error: () => undefined,
                });
                showToast(
                  'Sale completed successfully',
                  `${sale.id} · ৳ ${sale.total.toFixed(2)} via ${pay}`,
                  'success',
                );
              } else {
                showToast(
                  'Checkout error',
                  'Unable to process sale on server.',
                  'error',
                );
              }
            },
            error: (err: Error) => {
              showToast(
                'Checkout error',
                err?.message || 'Unable to process sale on server.',
                'error',
              );
            },
          });
      },

      addBatch(batch: Partial<BatchItem>) {
        if (!checkPermission('batch:create')) {
          showToast('Permission denied', 'You need batch:create to add inventory.', 'warn');
          return of(null);
        }

        const user = store.authUsername() || store.roleConfig().name;
        const role = store.authRoles()[0] || store.roleConfig().label;

        return api.createBatch(batch, user, role).pipe(
          tap({
            next: (created) => {
              if (created) {
                patchState(store, {batches: [created, ...store.batches()]});
                api.getAuditLog().subscribe((auditLog) => {
                  patchState(store, {auditLog});
                });
                showToast(
                  'Batch created',
                  `${created.medicine} (${created.batch}) added to ${created.branch}.`,
                  'success',
                );
              } else {
                showToast('Batch create failed', 'Server returned no batch data.', 'error');
              }
            },
            error: (err: Error) => {
              showToast('Batch create failed', err?.message || 'Server rejected the new batch.', 'error');
            },
          }),
          // Keep subscribers getting null on error so UI can recover
          catchError(() => of(null)),
        );
      },

      updateBatch(id: number, data: Partial<BatchItem>) {
        if (!checkPermission('batch:update')) {
          showToast('Permission denied', 'You need batch:update to edit inventory.', 'warn');
          return of(null);
        }

        const previous = store.batches().find((b) => b.id === id);
        const user = store.authUsername() || store.roleConfig().name;
        const role = store.authRoles()[0] || store.roleConfig().label;

        // Optimistic UI update with rollback on failure
        patchState(store, {
          batches: store.batches().map((b) => (b.id === id ? {...b, ...data} : b)),
        });

        return api.updateBatch(id, data, user, role).pipe(
          tap({
            next: (updated) => {
              if (updated) {
                patchState(store, {
                  batches: store.batches().map((b) => (b.id === id ? updated : b)),
                });
                api.getAuditLog().subscribe((auditLog) => {
                  patchState(store, {auditLog});
                });
                showToast(
                  'Batch updated',
                  `Parameters updated for batch ${updated.batch}.`,
                  'success',
                );
              } else if (previous) {
                patchState(store, {
                  batches: store.batches().map((b) => (b.id === id ? previous : b)),
                });
                showToast('Batch update failed', 'Server returned no batch data.', 'error');
              }
            },
            error: (err: Error) => {
              if (previous) {
                patchState(store, {
                  batches: store.batches().map((b) => (b.id === id ? previous : b)),
                });
              }
              showToast('Batch update failed', err?.message || 'Server rejected the inventory change.', 'error');
            },
          }),
          catchError(() => of(null)),
        );
      },

      deleteBatch(id: number) {
        if (!checkPermission('batch:update')) {
          showToast('Permission denied', 'You need batch:update to remove inventory.', 'warn');
          return of(false);
        }

        const previous = store.batches();
        const target = previous.find((b) => b.id === id);
        patchState(store, {batches: previous.filter((b) => b.id !== id)});

        return api.deleteBatch(id).pipe(
          tap((ok) => {
            if (ok) {
              showToast(
                'Batch removed',
                target
                  ? `${target.medicine} (${target.batch}) deleted.`
                  : `Batch #${id} deleted.`,
                'success',
              );
              api.getAuditLog().subscribe((auditLog) => {
                patchState(store, {auditLog});
              });
            } else {
              patchState(store, {batches: previous});
              showToast('Delete failed', 'Server could not delete this batch.', 'error');
            }
          }),
        );
      },

      addPrescription(rx: Partial<PrescriptionItem>) {
        if (!canPerform('prescription')) return;

        const actor = auditActor();
        api.createPrescription(rx, actor.user, actor.role).subscribe({
          next: (created) => {
            if (created) {
              patchState(store, {
                prescriptions: [created, ...store.prescriptions()],
              });
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast(
                'Prescription registered',
                `${created.id} queued for clinical review.`,
                'info',
              );
            } else {
              showToast('Registration failed', 'Server returned no prescription.', 'error');
            }
          },
          error: (err: Error) => {
            showToast(
              'Registration failed',
              err?.message || 'Unable to register prescription.',
              'error',
            );
          },
        });
      },

      reviewPrescription(
        id: string,
        checks: PrescriptionItem['checks'],
        notes: string,
        outcome: string,
      ) {
        if (!canPerform('prescription')) return;

        const previous = store.prescriptions();
        patchState(store, {
          prescriptions: previous.map((p) =>
            p.id === id
              ? {
                  ...p,
                  checks: {...checks},
                  notes: notes || p.notes,
                  status: outcome as PrescriptionItem['status'],
                }
              : p,
          ),
        });

        const actor = auditActor();
        api
          .reviewPrescription(id, checks, notes, outcome, actor.user, actor.role)
          .subscribe({
            next: (updated) => {
              if (updated) {
                patchState(store, {
                  prescriptions: store
                    .prescriptions()
                    .map((p) => (p.id === id ? updated : p)),
                });
                api.getAuditLog().subscribe({
                  next: (auditLog) => patchState(store, {auditLog}),
                  error: () => undefined,
                });
                showToast(
                  'Review saved',
                  `${updated.id} status is now ${updated.status}.`,
                  'success',
                );
              } else {
                patchState(store, {prescriptions: previous});
                showToast('Review failed', 'Server returned no prescription.', 'error');
              }
            },
            error: (err: Error) => {
              patchState(store, {prescriptions: previous});
              showToast(
                'Review failed',
                err?.message || 'Unable to save prescription review.',
                'error',
              );
            },
          });
      },

      dispensePrescription(id: string) {
        if (!canPerform('prescription')) return;

        const actor = auditActor();
        api
          .dispensePrescription(
            id,
            actor.user,
            actor.role,
          )
          .subscribe((updated) => {
            if (updated) {
              patchState(store, {
                prescriptions: store
                  .prescriptions()
                  .map((p) => (p.id === id ? updated : p)),
              });
              api.getAuditLog().subscribe((auditLog) => {
                patchState(store, {auditLog});
              });
              showToast(
                'Prescription dispensed',
                `${updated.id} marked dispensed after full verification.`,
                'success',
              );
            } else {
              showToast(
                'Dispensing blocked',
                'Prescription has not satisfied all 4 clinical checks.',
                'error',
              );
            }
          });
      },

      suggestFefoBatchesForPrescription(
        prescriptionOrId: PrescriptionItem | string,
        targetBranch?: string,
      ): PrescriptionFulfillmentPlan | null {
        const rx =
          typeof prescriptionOrId === 'string'
            ? store.prescriptions().find((p) => p.id === prescriptionOrId)
            : prescriptionOrId;
        if (!rx) return null;
        return buildPrescriptionFulfillmentPlan(
          rx,
          store.batches(),
          targetBranch,
        );
      },

      allocatePrescriptionLinesFEFO(
        lines: {medicineName: string; requestedQty: number; sku?: string}[],
        targetBranch?: string,
      ): PrescriptionFulfillmentPlan {
        const dummyRx: PrescriptionItem = {
          id: 'AD-HOC-RX',
          patient: 'Prescription Dispense Request',
          doctor: store.roleConfig().name,
          date: new Date().toISOString().slice(0, 10),
          items: lines.reduce((s, l) => s + l.requestedQty, 0),
          status: 'Reviewed',
          notes: 'Automated FEFO lot allocation suggestion',
          checks: {
            identity: true,
            legibility: true,
            allergy: true,
            appropriateness: true,
          },
          medicines: lines
            .map((l) => `${l.medicineName} (${l.requestedQty}x)`)
            .join('; '),
        };
        const requirements: PrescriptionLineRequirement[] = lines.map((l) => ({
          rawText: `${l.medicineName} (${l.requestedQty}x)`,
          medicineName: l.medicineName,
          requestedQty: Math.max(1, l.requestedQty),
          matchedSku: l.sku,
        }));
        return buildPrescriptionFulfillmentPlan(
          dummyRx,
          store.batches(),
          targetBranch,
          requirements,
        );
      },

      suggestBatchAllocation(
        medicineQuery: string,
        requestedQty: number,
        targetBranch?: string,
      ): PrescriptionLineFulfillment {
        const req: PrescriptionLineRequirement = {
          rawText: `${medicineQuery} (${requestedQty} units)`,
          medicineName: medicineQuery,
          requestedQty: Math.max(1, requestedQty),
        };
        return allocateMedicineLineFEFO(req, store.batches(), targetBranch);
      },

      fulfillPrescriptionWithFefo(id: string, targetBranch?: string): boolean {
        if (!canPerform('prescription')) return false;

        const rx = store.prescriptions().find((p) => p.id === id);
        if (!rx) {
          showToast(
            'Prescription Not Found',
            `Record ${id} does not exist in active database.`,
            'error',
          );
          return false;
        }

        const plan = buildPrescriptionFulfillmentPlan(
          rx,
          store.batches(),
          targetBranch,
        );
        if (plan.lines.length === 0 || plan.totalUnitsAllocated === 0) {
          showToast(
            'FEFO Allocation Blocked',
            'No matching inventory stock available to allocate for this prescription.',
            'error',
          );
          return false;
        }

        const previousBatches = store.batches();
        const previousPrescriptions = store.prescriptions();
        const actor = auditActor();
        const deductions: Record<number, number> = {};
        for (const line of plan.lines) {
          for (const alloc of line.allocatedBatches) {
            deductions[alloc.batchId] =
              (deductions[alloc.batchId] || 0) + alloc.allocatedQty;
          }
        }

        const distinctLots = Array.from(
          new Set(
            plan.lines.flatMap((l) =>
              l.allocatedBatches.map((b) => b.batchNumber),
            ),
          ),
        ).join(', ');

        const checks = {
          identity: true,
          legibility: true,
          allergy: true,
          appropriateness: true,
        };
        const notes = rx.notes
          ? `${rx.notes} | FEFO Dispensed: ${plan.totalUnitsAllocated} units allocated from lots: ${distinctLots}`
          : `FEFO Dispensed: ${plan.totalUnitsAllocated} units allocated from lots: ${distinctLots}`;

        const optimisticBatches = previousBatches.map((b) =>
          deductions[b.id]
            ? {...b, stock: Math.max(0, b.stock - deductions[b.id])}
            : b,
        );
        const optimisticRx: PrescriptionItem = {
          ...rx,
          status: 'Dispensed',
          checks: {...checks},
          notes,
        };
        patchState(store, {
          batches: optimisticBatches,
          prescriptions: previousPrescriptions.map((p) =>
            p.id === id ? optimisticRx : p,
          ),
        });

        const batchIds = Object.keys(deductions).map((k) => Number(k));
        const rollback = () => {
          patchState(store, {
            batches: previousBatches,
            prescriptions: previousPrescriptions,
          });
        };

        const runBatchUpdates = () =>
          new Promise<void>((resolve, reject) => {
            if (batchIds.length === 0) {
              resolve();
              return;
            }
            let pending = batchIds.length;
            let failed = false;
            const finish = () => {
              if (pending > 0) return;
              if (failed) reject(new Error('Batch update failed'));
              else resolve();
            };
            for (const batchId of batchIds) {
              const current = previousBatches.find((b) => b.id === batchId);
              if (!current) {
                failed = true;
                pending -= 1;
                finish();
                continue;
              }
              const newStock = Math.max(0, current.stock - deductions[batchId]);
              api.updateBatch(batchId, {stock: newStock}, actor.user, actor.role).subscribe({
                next: (updated) => {
                  if (updated) {
                    patchState(store, {
                      batches: store
                        .batches()
                        .map((b) => (b.id === batchId ? updated : b)),
                    });
                  } else {
                    failed = true;
                  }
                  pending -= 1;
                  finish();
                },
                error: () => {
                  failed = true;
                  pending -= 1;
                  finish();
                },
              });
            }
          });

        runBatchUpdates()
          .then(
            () =>
              new Promise<void>((resolve, reject) => {
                api
                  .reviewPrescription(id, checks, notes, 'Reviewed', actor.user, actor.role)
                  .subscribe({
                    next: (updated) => {
                      if (!updated) {
                        reject(new Error('Review failed'));
                        return;
                      }
                      api.dispensePrescription(id, actor.user, actor.role).subscribe({
                        next: (dispensed) => {
                          if (!dispensed) {
                            reject(new Error('Dispense failed'));
                            return;
                          }
                          patchState(store, {
                            prescriptions: store
                              .prescriptions()
                              .map((p) => (p.id === id ? dispensed : p)),
                          });
                          api.getAuditLog().subscribe({
                            next: (auditLog) => patchState(store, {auditLog}),
                            error: () => undefined,
                          });
                          resolve();
                        },
                        error: (err: Error) => reject(err),
                      });
                    },
                    error: (err: Error) => reject(err),
                  });
              }),
          )
          .then(() => {
            showToast(
              'Prescription Fulfilled via FEFO',
              `${id} successfully dispensed: ${plan.totalUnitsAllocated} units automatically allocated from lots (${distinctLots}).`,
              'success',
            );
          })
          .catch((err: Error) => {
            rollback();
            showToast(
              'FEFO dispense failed',
              err?.message || 'Could not complete prescription fulfillment.',
              'error',
            );
          });

        return true;
      },


      createPurchaseOrder(po: Partial<PurchaseOrderRecord>) {
        if (!canPerform('reorder') && !canPerform('purchase')) return;

        const actor = auditActor();
        api.createPurchaseOrder(po, actor.user, actor.role).subscribe({
          next: (created) => {
            if (created) {
              patchState(store, {
                purchaseOrders: [created, ...store.purchaseOrders()],
              });
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast(
                'Purchase order created',
                `${created.id} staged for ${created.supplier}.`,
                'success',
              );
            }
          },
          error: (err: Error) => {
            showToast(
              'Purchase order failed',
              err?.message || 'Unable to create purchase order.',
              'error',
            );
          },
        });
      },

      receivePurchaseOrder(id: string) {
        if (!canPerform('purchase')) return;

        const actor = auditActor();
        api.receivePurchaseOrder(id, actor.user, actor.role).subscribe({
          next: (updated) => {
            if (updated) {
              patchState(store, {
                purchaseOrders: store
                  .purchaseOrders()
                  .map((p) => (p.id === id ? updated : p)),
              });
              api.getBatches().subscribe({
                next: (batches) => patchState(store, {batches}),
                error: () => undefined,
              });
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast(
                'PO marked received',
                `${updated.id} goods received into inventory.`,
                'success',
              );
            }
          },
          error: (err: Error) => {
            showToast(
              'Receive failed',
              err?.message || 'Unable to receive purchase order.',
              'error',
            );
          },
        });
      },

      createTransfer(transferData: {
        sku: string;
        batch: string;
        from: string;
        to: string;
        qty: number;
        notes?: string;
      }) {
        if (!canPerform('branch')) return;

        const actor = auditActor();
        api.createTransfer(transferData, actor.user, actor.role).subscribe({
          next: (created) => {
            if (created) {
              patchState(store, {
                transfers: [created, ...store.transfers()],
              });
              api.getBatches().subscribe({
                next: (batches) => patchState(store, {batches}),
                error: () => undefined,
              });
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast(
                'Transfer dispatched',
                `${created.id}: ${created.qty} units reserved from ${created.from}.`,
                'success',
              );
            }
          },
          error: (err: Error) => {
            showToast(
              'Transfer failed',
              err?.message || 'Unable to create stock transfer.',
              'error',
            );
          },
        });
      },

      receiveTransfer(id: string) {
        if (!canPerform('branch')) return;

        const actor = auditActor();
        api.receiveTransfer(id, actor.user, actor.role).subscribe({
          next: (updated) => {
            if (updated) {
              patchState(store, {
                transfers: store
                  .transfers()
                  .map((t) => (t.id === id ? updated : t)),
              });
              api.getBatches().subscribe({
                next: (batches) => patchState(store, {batches}),
                error: () => undefined,
              });
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast(
                'Transfer received',
                `${updated.id}: stock added to ${updated.to}.`,
                'success',
              );
            }
          },
          error: (err: Error) => {
            showToast(
              'Receive failed',
              err?.message || 'Unable to receive stock transfer.',
              'error',
            );
          },
        });
      },

      createReturn(returnData: Partial<ReturnItemRecord>) {
        if (!canPerform('return')) return;

        const actor = auditActor();
        api.createReturn(returnData, actor.user, actor.role).subscribe({
          next: (created) => {
            if (created) {
              patchState(store, {returns: [created, ...store.returns()]});
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast(
                'Return recorded',
                `${created.id} submitted for supervisor review.`,
                'info',
              );
            }
          },
          error: (err: Error) => {
            showToast(
              'Return failed',
              err?.message || 'Unable to create return.',
              'error',
            );
          },
        });
      },

      updateReturnStatus(id: string, status: 'Refunded' | 'Rejected') {
        if (!canPerform('return')) return;

        const actor = auditActor();
        api.updateReturnStatus(id, status, actor.user, actor.role).subscribe({
          next: (updated) => {
            if (updated) {
              patchState(store, {
                returns: store
                  .returns()
                  .map((r) => (r.id === id ? updated : r)),
              });
              api.getAuditLog().subscribe({
                next: (auditLog) => patchState(store, {auditLog}),
                error: () => undefined,
              });
              showToast('Return updated', `${updated.id} set to ${status}.`);
            }
          },
          error: (err: Error) => {
            showToast(
              'Return update failed',
              err?.message || 'Unable to update return status.',
              'error',
            );
          },
        });
      },

      sendCopilotMessage(prompt: string) {
        const userMsg: CopilotMessage = {
          sender: 'user',
          text: prompt,
          time: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };

        patchState(store, {
          copilotMessages: [...store.copilotMessages(), userMsg],
        });

        api.queryCopilot(prompt).subscribe((res) => {
          const aiMsg: CopilotMessage = {
            sender: 'assistant',
            text: res.reply,
            source: res.source,
            time: res.timestamp,
          };
          patchState(store, {
            copilotMessages: [...store.copilotMessages(), aiMsg],
          });
        });
      },

      loadPharmacySettings() {
        return api.getPharmacySettings().pipe(
          tap({
            next: (settings) => patchState(store, {settings}),
            error: (err: Error) => {
              showToast('Settings load failed', err.message, 'error');
            },
          }),
          catchError(() => of(null)),
        );
      },

      saveSettings(settings: PharmacySettings) {
        if (!checkPermission('pharmacy_setting:update')) {
          showToast(
            'Permission denied',
            'You need pharmacy_setting:update to save pharmacy settings.',
            'warn',
          );
          return of(null);
        }
        return api.updatePharmacySettings(settings).pipe(
          tap({
            next: (saved) => {
              patchState(store, {settings: saved});
              showToast('Settings saved', 'Pharmacy profile updated.', 'success');
            },
            error: (err: Error) => {
              showToast('Settings save failed', err.message, 'error');
            },
          }),
          catchError(() => of(null)),
        );
      },

      addLookupValue(groupId: string, value: string) {
        if (!checkPermission('lookup_setting:update')) {
          showToast(
            'Permission denied',
            'You need lookup_setting:update to change lookups.',
            'warn',
          );
          return false;
        }
        const trimmed = value.trim();
        if (!trimmed) return false;
        const group = store.lookupGroups().find((g) => g.id === groupId);
        if (!group) return false;
        if (group.values.some((v) => v.value.toLowerCase() === trimmed.toLowerCase())) {
          showToast('Duplicate value', `"${trimmed}" already exists.`, 'warn');
          return false;
        }
        api.createLookupValue({lookupType: group.type, value: trimmed}).subscribe({
          next: (created) => {
            const groups = store.lookupGroups().map((g) =>
              g.id === groupId ? {...g, values: [...g.values, created]} : g,
            );
            patchState(store, {lookupGroups: groups});
            showToast('Lookup updated', `"${trimmed}" added.`, 'success');
          },
          error: (err: Error) => {
            showToast('Lookup add failed', err.message, 'error');
          },
        });
        return true;
      },

      removeLookupValue(groupId: string, valueId: number) {
        if (!checkPermission('lookup_setting:update')) {
          showToast(
            'Permission denied',
            'You need lookup_setting:update to change lookups.',
            'warn',
          );
          return;
        }
        const group = store.lookupGroups().find((g) => g.id === groupId);
        const row = group?.values.find((v) => v.id === valueId);
        if (!row) return;
        api.deleteLookupValue(valueId).subscribe({
          next: () => {
            const groups = store.lookupGroups().map((g) =>
              g.id === groupId
                ? {...g, values: g.values.filter((v) => v.id !== valueId)}
                : g,
            );
            patchState(store, {lookupGroups: groups});
            showToast('Lookup updated', `"${row.value}" removed.`, 'success');
          },
          error: (err: Error) => {
            showToast('Lookup remove failed', err.message, 'error');
          },
        });
      },

      /** Active string values for a LookupType code (e.g. 'generics'). */
      lookupValuesFor(groupId: string): string[] {
        return (
          store.lookupGroups().find((g) => g.id === groupId)?.values.map((v) => v.value) ?? []
        );
      },
    };
  }),
);
