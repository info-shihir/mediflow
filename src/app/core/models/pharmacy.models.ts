export interface BatchItem {
  id: number;
  medicine: string;
  generic: string;
  sku: string;
  barcode: string;
  batch: string;
  branch: string;
  expiry: string;
  stock: number;
  reorder: number;
  price: number;
  cost: number;
  category: string;
  supplier: string;
  emoji: string;
}

export interface PrescriptionItem {
  id: string;
  patient: string;
  doctor: string;
  date: string;
  items: number;
  status: 'Pending review' | 'Reviewed' | 'Dispensed' | 'On hold';
  notes: string;
  checks: {
    identity: boolean;
    legibility: boolean;
    allergy: boolean;
    appropriateness: boolean;
  };
  medicines: string;
}

export interface CartAllocation {
  batchId: number;
  batch: string;
  qty: number;
  expiry: string;
  branch: string;
}

export interface CartItem {
  sku: string;
  name: string;
  price: number;
  qty: number;
  alloc: CartAllocation[];
}

export interface SaleRecord {
  id: string;
  date: string;
  customer: string;
  customerId?: number | null;
  payment: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  total: number;
}

/** One open POS checkout tab (customer + cart + soft-hold token). */
export interface PosSession {
  id: string;
  label: string;
  customerId: number | null;
  customerName: string;
  payment: string;
  cart: CartItem[];
  discount: number;
  holdSyncedAt?: string;
}

export interface CustomerRecord {
  id: number;
  customerCode: string;
  fullName: string;
  phone?: string;
  email?: string;
  address?: string;
  status: string;
  notes?: string;
}

export interface CustomerSaveRequest {
  id?: number;
  fullName: string;
  phone?: string;
  email?: string;
  address?: string;
  status: string;
  notes?: string;
}

export interface PurchaseOrderRecord {
  id: string;
  supplier: string;
  branch: string;
  items: number;
  lines?: {
    sku: string;
    name: string;
    qty: number;
    cost: number;
    supplier: string;
  }[];
  total: number;
  status: 'Draft' | 'Submitted' | 'Received';
}

export interface StockTransferRecord {
  id: string;
  medicine: string;
  from: string;
  to: string;
  qty: number;
  status: 'In transit' | 'Received';
  batchId: number;
  notes?: string;
}

export interface ReturnItemRecord {
  id: string;
  sale: string;
  customer: string;
  item: string;
  amount: number;
  reason: string;
  status: 'Pending approval' | 'Refunded' | 'Rejected';
  notes?: string;
}

export interface AuditItemRecord {
  time: string;
  user: string;
  role: string;
  event: string;
  entity: string;
  details: string;
}

export type UserRole =
  | 'Admin'
  | 'Pharmacist'
  | 'Cashier'
  | 'Inventory'
  | 'BranchManager';

export interface RoleConfig {
  role: UserRole;
  label: string;
  name: string;
  initials: string;
  pages: string[];
  actions: string[];
}

export interface UserProfile {
  name: string;
  email: string;
  phone: string;
  licenseNumber: string;
  branch: string;
  shift: string;
  pin: string;
  twoFactorEnabled: boolean;
  avatarBg: string;
  bio?: string;
  joinedDate: string;
  designation?: string;
  department?: string;
  username?: string;
  employeeId?: number | null;
  initials?: string;
}

export interface LiveProfile {
  username: string;
  roles: string[];
  permissions: string[];
  employeeId: number | null;
  employeeCode: string | null;
  fullName: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  department: string | null;
  branch: string | null;
  joinDate: string | null;
  status: string | null;
  notes: string | null;
  shift: string | null;
  pin: string | null;
  twoFactorEnabled: boolean;
  avatarBg: string;
}

export interface ProfileActivityItem {
  id: number;
  occurredAt: string;
  type: string;
  principal: string;
  ip: string | null;
  detail: string | null;
}

export interface ProfileUpdateRequest {
  fullName?: string;
  email?: string | null;
  phone?: string | null;
  designation?: string;
  department?: string | null;
  branch?: string;
  notes?: string | null;
  shift?: string | null;
  pin?: string | null;
  twoFactorEnabled?: boolean;
  avatarBg?: string | null;
}

export type FefoUrgency = 'critical' | 'warning' | 'attention';

export interface FefoNotification {
  id: string;
  batchId: number;
  medicine: string;
  generic: string;
  sku: string;
  barcode: string;
  batch: string;
  branch: string;
  expiry: string;
  stock: number;
  reorder: number;
  price: number;
  cost: number;
  category: string;
  supplier: string;
  emoji: string;
  daysRemaining: number;
  urgency: FefoUrgency;
  urgencyLabel: string;
  atRiskValue: number;
  fefoRank: number;
  isEarliestForSku: boolean;
  acknowledged: boolean;
}

export type HeatmapDensityLevel = 'critical' | 'elevated' | 'moderate' | 'safe';

export interface ZoneBatchItem extends BatchItem {
  shelf: string;
  daysRemaining: number;
  isNearExpiry: boolean;
  atRiskValue: number;
}

export interface StorageZone {
  id: string;
  code: string;
  name: string;
  shortDescription: string;
  temperature: string;
  icon: string;
  shelves: string[];
  totalBatches: number;
  totalUnits: number;
  nearExpiryBatches: number;
  nearExpiryUnits: number;
  criticalUnits: number;
  densityPercent: number;
  atRiskCapital: number;
  densityLevel: HeatmapDensityLevel;
  statusLabel: string;
  batches: ZoneBatchItem[];
  branch: string;
  gridArea?: string;
}

export interface RoleView {
  id: number;
  name: string;
  permissions: string[];
}

export interface PermissionView {
  name: string;
  description?: string;
}

export interface AdminUserView {
  id: number;
  username: string;
  enabled: boolean;
  locked: boolean;
  roles: string[];
  employeeId?: number | null;
  employeeCode?: string | null;
  employeeName?: string | null;
}

export interface CreateAdminUserRequest {
  employeeId: number;
  password: string;
  roles: string[];
}

export interface UpdateAdminUserRequest {
  employeeId?: number;
  roles?: string[];
  enabled?: boolean;
  password?: string;
}

export interface EmployeeRecord {
  id: number;
  employeeCode: string;
  fullName: string;
  email?: string;
  phone?: string;
  designation: string;
  department?: string;
  branch: string;
  joinDate?: string;
  status: string;
  linkedUsername?: string;
  notes?: string;
}

export interface EmployeeSaveRequest {
  id?: number;
  fullName: string;
  email?: string;
  phone?: string;
  designation: string;
  department?: string;
  branch: string;
  joinDate?: string | null;
  status: string;
  linkedUsername?: string;
  notes?: string;
}

/** Mirrors backend LookupType enum metadata. */
export interface LookupTypeView {
  name: string;
  code: string;
  label: string;
  description: string;
}

/** Persisted lookup_values row mapped to LookupType. */
export interface LookupValueRecord {
  id: number;
  lookupType: string;
  lookupTypeCode: string;
  lookupTypeLabel: string;
  value: string;
  sortOrder: number;
  enabled?: boolean;
}

export interface LookupValueSaveRequest {
  id?: number;
  lookupType: string;
  value: string;
  sortOrder?: number;
}

export interface BranchRecord {
  id: number;
  branchCode: string;
  name: string;
  address?: string;
  contactNumber?: string;
  email?: string;
  managerName?: string;
  status: string;
  notes?: string;
}

export interface BranchSaveRequest {
  id?: number;
  name: string;
  address?: string;
  contactNumber?: string;
  email?: string;
  managerName?: string;
  status: string;
  notes?: string;
}

export interface FefoBatchSuggestion {
  batchNumber: string;
  sku: string;
  medicineName: string;
  generic: string;
  branch: string;
  expiryDate: string;
  daysToExpiry: number;
  urgency: FefoUrgency;
  currentStock: number;
  allocatedQty: number;
  remainingStockAfter: number;
  unitPrice: number;
  cost: number;
  shelfLocation?: string;
  batchId: number;
  isEarliestExpiry: boolean;
}

export interface PrescriptionLineRequirement {
  rawText: string;
  medicineName: string;
  dosage?: string;
  requestedQty: number;
  matchedSku?: string;
}

export interface PrescriptionLineFulfillment {
  requirement: PrescriptionLineRequirement;
  allocatedBatches: FefoBatchSuggestion[];
  totalAllocated: number;
  isFullyAllocated: boolean;
  shortageQty: number;
  status: 'fully_allocated' | 'partially_allocated' | 'out_of_stock' | 'unmatched';
  earliestExpiryDate?: string;
}

export interface PrescriptionFulfillmentPlan {
  prescriptionId: string;
  patient: string;
  doctor: string;
  date: string;
  lines: PrescriptionLineFulfillment[];
  allLinesFulfilled: boolean;
  totalUnitsAllocated: number;
  totalCost: number;
  totalPrice: number;
  hasNearExpiryBatches: boolean;
  criticalBatchesCount: number;
  warnings: string[];
}



