import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable, catchError, map, of, switchMap, throwError} from 'rxjs';
import {
  RoleView,
  PermissionView,
  BatchItem,
  SaleRecord,
  CartItem,
  PrescriptionItem,
  PurchaseOrderRecord,
  StockTransferRecord,
  ReturnItemRecord,
  AuditItemRecord,
  AdminUserView,
  CreateAdminUserRequest,
  UpdateAdminUserRequest,
  EmployeeRecord,
  EmployeeSaveRequest,
  LiveProfile,
  ProfileActivityItem,
  ProfileUpdateRequest,
  LookupTypeView,
  LookupValueRecord,
  LookupValueSaveRequest,
  BranchRecord,
  BranchSaveRequest,
  CustomerRecord,
  CustomerSaveRequest,
  CartAllocation,
} from '../models/pharmacy.models';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

@Injectable({
  providedIn: 'root',
})
export class PharmacyApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api';

  private searchList<T>(path: string, body: object = {}): Observable<T[]> {
    return this.http.post<ApiResponse<T[]>>(`${this.baseUrl}${path}/search-list`, body).pipe(
      map((res) => res?.data ?? []),
      catchError((err) => {
        console.error(`Error searching ${path}:`, err);
        const message =
          err?.error?.message ||
          err?.message ||
          (err?.status ? `HTTP ${err.status}` : null) ||
          `Request failed: search ${path}`;
        return throwError(() => new Error(message));
      }),
    );
  }

  private postData<T>(path: string, body: object): Observable<T | null> {
    return this.http.post<ApiResponse<T>>(`${this.baseUrl}${path}`, body).pipe(
      map((res) => {
        if (res && res.success === false) {
          throw new Error(res.message || `Request failed: POST ${path}`);
        }
        return res?.data ?? null;
      }),
      catchError((err) => {
        console.error(`Error POST ${path}:`, err);
        const message =
          err?.error?.message ||
          err?.message ||
          (err?.status ? `HTTP ${err.status}` : null) ||
          `Request failed: POST ${path}`;
        return throwError(() => new Error(message));
      }),
    );
  }

  private normalizeBatch(b: BatchItem): BatchItem {
    return {
      ...b,
      id: Number(b.id),
      stock: Number(b.stock),
      reorder: Number(b.reorder),
      price: Number(b.price),
      cost: Number(b.cost),
      medicine: b.medicine ?? '',
      generic: b.generic ?? '',
      sku: b.sku ?? '',
      barcode: b.barcode ?? '',
      batch: b.batch ?? '',
      branch: b.branch ?? '',
      expiry: b.expiry ?? '',
      category: b.category ?? '',
      supplier: b.supplier ?? '',
      emoji: b.emoji || '💊',
    };
  }

  getBatches(): Observable<BatchItem[]> {
    return this.searchList<BatchItem>('/inventory/batch').pipe(
      map((rows) => rows.map((b) => this.normalizeBatch(b))),
    );
  }

  createBatch(batch: Partial<BatchItem>, user: string, role: string): Observable<BatchItem | null> {
    return this.postData<BatchItem>('/inventory/batch', {...batch, user, role}).pipe(
      map((created) => (created ? this.normalizeBatch(created) : null)),
    );
  }

  updateBatch(
    id: number,
    data: Partial<BatchItem>,
    user: string,
    role: string,
  ): Observable<BatchItem | null> {
    return this.http
      .put<ApiResponse<BatchItem>>(`${this.baseUrl}/inventory/batch`, {
        ...data,
        id,
        user,
        role,
      })
      .pipe(
        map((res) => {
          if (res && res.success === false) {
            throw new Error(res.message || 'Batch update failed');
          }
          return res?.data ? this.normalizeBatch(res.data) : null;
        }),
        catchError((err) => {
          console.error('Error updating batch:', err);
          const message =
            err?.error?.message ||
            err?.message ||
            (err?.status ? `HTTP ${err.status}` : 'Batch update failed');
          return throwError(() => new Error(message));
        }),
      );
  }

  deleteBatch(id: number): Observable<boolean> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.baseUrl}/inventory/batch`, {
        params: {id: String(id)},
      })
      .pipe(
        map((res) => res?.success !== false),
        catchError((err) => {
          console.error('Error deleting batch:', err);
          return of(false);
        }),
      );
  }

  getSales(): Observable<SaleRecord[]> {
    return this.searchList<SaleRecord>('/pos/sale');
  }

  completeSale(
    customer: string,
    payment: string,
    items: CartItem[],
    discount: number,
    user: string,
    role: string,
    branch?: string,
    customerId?: number | null,
    holdToken?: string | null,
  ): Observable<SaleRecord | null> {
    return this.postData<SaleRecord>('/pos/sale', {
      customer,
      customerId: customerId ?? undefined,
      holdToken: holdToken || undefined,
      payment,
      branch: branch || undefined,
      items: items.map((i) => ({
        name: i.name,
        sku: i.sku,
        qty: i.qty,
        price: i.price,
      })),
      discount,
      user,
      role,
    });
  }

  upsertPosHolds(
    holdToken: string,
    lines: CartAllocation[],
    customerId?: number | null,
  ): Observable<{holdToken: string; lineCount: number} | null> {
    const merged = new Map<number, {batchId: number; qty: number; branch: string}>();
    for (const line of lines) {
      const prev = merged.get(line.batchId);
      if (prev) {
        prev.qty += line.qty;
      } else {
        merged.set(line.batchId, {
          batchId: line.batchId,
          qty: line.qty,
          branch: line.branch,
        });
      }
    }
    return this.http
      .put<ApiResponse<{holdToken: string; lineCount: number}>>(`${this.baseUrl}/pos/hold`, {
        holdToken,
        customerId: customerId ?? undefined,
        lines: Array.from(merged.values()),
      })
      .pipe(
        map((res) => res?.data ?? null),
        catchError((err) => {
          console.error('Error syncing POS holds:', err);
          return throwError(
            () =>
              new Error(
                err?.error?.detail ||
                  err?.error?.message ||
                  err?.message ||
                  'Could not sync stock holds',
              ),
          );
        }),
      );
  }

  clearPosHolds(holdToken: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.baseUrl}/pos/hold`, {
        params: {holdToken},
      })
      .pipe(
        map(() => undefined),
        catchError(() => of(undefined)),
      );
  }

  getCustomers(searchTerm = '', status = 'Active'): Observable<CustomerRecord[]> {
    return this.searchList<CustomerRecord>('/customer/setup', {
      searchTerm,
      status: status || null,
      enabled: true,
      page: 0,
      size: 200,
    });
  }

  createCustomer(req: CustomerSaveRequest): Observable<CustomerRecord> {
    return this.http.post<ApiResponse<CustomerRecord>>(`${this.baseUrl}/customer/setup`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not create customer');
        return res.data;
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not create customer';
        return throwError(() => new Error(detail));
      }),
    );
  }

  updateCustomer(req: CustomerSaveRequest): Observable<CustomerRecord> {
    return this.http.put<ApiResponse<CustomerRecord>>(`${this.baseUrl}/customer/setup`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not update customer');
        return res.data;
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not update customer';
        return throwError(() => new Error(detail));
      }),
    );
  }

  deleteCustomer(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.baseUrl}/customer/setup`, {params: {id: String(id)}})
      .pipe(
        map((res) => {
          if (res && res.success === false) {
            throw new Error(res.message || 'Could not delete customer');
          }
        }),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not delete customer';
          return throwError(() => new Error(detail));
        }),
      );
  }

  getPrescriptions(): Observable<PrescriptionItem[]> {
    return this.searchList<PrescriptionItem>('/prescription/prescription');
  }

  createPrescription(
    rx: Partial<PrescriptionItem>,
    user: string,
    role: string,
  ): Observable<PrescriptionItem | null> {
    return this.postData<PrescriptionItem>('/prescription/prescription', {
      ...rx,
      user,
      role,
    });
  }

  reviewPrescription(
    id: string,
    checks: PrescriptionItem['checks'],
    notes: string,
    outcome: string,
    user: string,
    role: string,
  ): Observable<PrescriptionItem | null> {
    return this.postData<PrescriptionItem>('/prescription/prescription/review', {
      id,
      checks,
      notes,
      outcome,
      user,
      role,
    });
  }

  dispensePrescription(
    id: string,
    user: string,
    role: string,
  ): Observable<PrescriptionItem | null> {
    return this.postData<PrescriptionItem>('/prescription/prescription/dispense', {
      id,
      user,
      role,
    });
  }

  getPurchaseOrders(): Observable<PurchaseOrderRecord[]> {
    return this.searchList<PurchaseOrderRecord>('/purchase/order');
  }

  createPurchaseOrder(
    po: Partial<PurchaseOrderRecord>,
    user: string,
    role: string,
  ): Observable<PurchaseOrderRecord | null> {
    return this.postData<PurchaseOrderRecord>('/purchase/order', {
      ...po,
      user,
      role,
    });
  }

  receivePurchaseOrder(
    id: string,
    user: string,
    role: string,
  ): Observable<PurchaseOrderRecord | null> {
    return this.postData<PurchaseOrderRecord>('/purchase/order/receive', {
      id,
      user,
      role,
    });
  }

  getTransfers(): Observable<StockTransferRecord[]> {
    return this.searchList<StockTransferRecord>('/transfer/stock');
  }

  createTransfer(
    transfer: {
      sku: string;
      batch: string;
      from: string;
      to: string;
      qty: number;
      notes?: string;
    },
    user: string,
    role: string,
  ): Observable<StockTransferRecord | null> {
    return this.postData<StockTransferRecord>('/transfer/stock', {
      ...transfer,
      user,
      role,
    });
  }

  receiveTransfer(
    id: string,
    user: string,
    role: string,
  ): Observable<StockTransferRecord | null> {
    return this.postData<StockTransferRecord>('/transfer/stock/receive', {
      id,
      user,
      role,
    });
  }

  getReturns(): Observable<ReturnItemRecord[]> {
    return this.searchList<ReturnItemRecord>('/returns/return');
  }

  createReturn(
    ret: Partial<ReturnItemRecord>,
    user: string,
    role: string,
  ): Observable<ReturnItemRecord | null> {
    return this.postData<ReturnItemRecord>('/returns/return', {
      ...ret,
      user,
      role,
    });
  }

  updateReturnStatus(
    id: string,
    status: 'Refunded' | 'Rejected',
    user: string,
    role: string,
  ): Observable<ReturnItemRecord | null> {
    return this.postData<ReturnItemRecord>('/returns/return/status', {
      id,
      status,
      user,
      role,
    });
  }

  getAuditLog(): Observable<AuditItemRecord[]> {
    return this.searchList<AuditItemRecord>('/opsaudit/log');
  }

  getUsers(page = 0, size = 50): Observable<AdminUserView[]> {
    return this.http
      .get<{content?: AdminUserView[]} | AdminUserView[]>(`${this.baseUrl}/admin/users`, {
        params: {page: String(page), size: String(size)},
      })
      .pipe(
        map((res) => {
          if (Array.isArray(res)) return res.map((u) => this.normalizeUser(u));
          return (res?.content ?? []).map((u) => this.normalizeUser(u));
        }),
        catchError((err) => {
          console.error('Error listing users:', err);
          return of([]);
        }),
      );
  }

  createUser(req: CreateAdminUserRequest): Observable<AdminUserView> {
    return this.http.post<AdminUserView>(`${this.baseUrl}/admin/users`, req).pipe(
      map((res) => this.normalizeUser(res)),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not create user';
        return throwError(() => new Error(detail));
      }),
    );
  }

  setUserEnabled(id: number, enabled: boolean): Observable<AdminUserView> {
    return this.http
      .put<AdminUserView>(`${this.baseUrl}/admin/users/${id}/enabled`, {enabled})
      .pipe(
        map((res) => this.normalizeUser(res)),
        catchError((err) => {
          const detail =
            err?.error?.detail || err?.error?.message || 'Could not update user status';
          return throwError(() => new Error(detail));
        }),
      );
  }

  updateUser(id: number, req: UpdateAdminUserRequest): Observable<AdminUserView> {
    const body: UpdateAdminUserRequest = {};
    if (req.employeeId != null) body.employeeId = req.employeeId;
    if (req.roles?.length) body.roles = req.roles;
    if (typeof req.enabled === 'boolean') body.enabled = req.enabled;
    if (req.password?.trim()) body.password = req.password.trim();

    return this.http.put<AdminUserView>(`${this.baseUrl}/admin/users/${id}`, body).pipe(
      map((res) => this.normalizeUser(res)),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not update user';
        return throwError(() => new Error(detail));
      }),
    );
  }

  getEmployees(searchTerm = ''): Observable<EmployeeRecord[]> {
    return this.searchList<EmployeeRecord>('/employee/setup', {
      searchTerm,
      enabled: true,
      page: 0,
      size: 200,
    });
  }

  deleteEmployee(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.baseUrl}/employee/setup`, {params: {id: String(id)}})
      .pipe(
        map((res) => {
          if (res && res.success === false) {
            throw new Error(res.message || 'Could not delete employee');
          }
        }),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not delete employee';
          return throwError(() => new Error(detail));
        }),
      );
  }

  getPharmacySettings(): Observable<{
    id?: number;
    name: string;
    phone: string;
    address: string;
    currency: string;
    lowStockAlerts: boolean;
    expiryAlerts: boolean;
    rxVerificationRequired: boolean;
  }> {
    return this.http
      .get<
        ApiResponse<{
          id?: number;
          name: string;
          phone?: string;
          address?: string;
          currency: string;
          lowStockAlerts: boolean;
          expiryAlerts: boolean;
          rxVerificationRequired: boolean;
        }>
      >(`${this.baseUrl}/pharmacy/setting`)
      .pipe(
        map((res) => {
          const data = res?.data;
          if (!data) throw new Error(res?.message || 'Could not load pharmacy settings');
          return {
            id: data.id,
            name: data.name ?? '',
            phone: data.phone ?? '',
            address: data.address ?? '',
            currency: data.currency ?? 'BDT (৳)',
            lowStockAlerts: Boolean(data.lowStockAlerts),
            expiryAlerts: Boolean(data.expiryAlerts),
            rxVerificationRequired: Boolean(data.rxVerificationRequired),
          };
        }),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not load pharmacy settings';
          return throwError(() => new Error(detail));
        }),
      );
  }

  updatePharmacySettings(payload: {
    name: string;
    phone?: string;
    address?: string;
    currency?: string;
    lowStockAlerts?: boolean;
    expiryAlerts?: boolean;
    rxVerificationRequired?: boolean;
  }): Observable<{
    name: string;
    phone: string;
    address: string;
    currency: string;
    lowStockAlerts: boolean;
    expiryAlerts: boolean;
    rxVerificationRequired: boolean;
  }> {
    return this.http
      .put<ApiResponse<{
        name: string;
        phone?: string;
        address?: string;
        currency: string;
        lowStockAlerts: boolean;
        expiryAlerts: boolean;
        rxVerificationRequired: boolean;
      }>>(`${this.baseUrl}/pharmacy/setting`, payload)
      .pipe(
        map((res) => {
          const data = res?.data;
          if (!data) throw new Error(res?.message || 'Could not save pharmacy settings');
          return {
            name: data.name ?? '',
            phone: data.phone ?? '',
            address: data.address ?? '',
            currency: data.currency ?? 'BDT (৳)',
            lowStockAlerts: Boolean(data.lowStockAlerts),
            expiryAlerts: Boolean(data.expiryAlerts),
            rxVerificationRequired: Boolean(data.rxVerificationRequired),
          };
        }),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not save pharmacy settings';
          return throwError(() => new Error(detail));
        }),
      );
  }

  deleteBranch(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.baseUrl}/branch/setup`, {params: {id: String(id)}})
      .pipe(
        map((res) => {
          if (res && res.success === false) {
            throw new Error(res.message || 'Could not delete branch');
          }
        }),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not delete branch';
          return throwError(() => new Error(detail));
        }),
      );
  }

  createEmployee(req: EmployeeSaveRequest): Observable<EmployeeRecord> {
    return this.http.post<ApiResponse<EmployeeRecord>>(`${this.baseUrl}/employee/setup`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not create employee');
        return res.data;
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not create employee';
        return throwError(() => new Error(detail));
      }),
    );
  }

  updateEmployee(req: EmployeeSaveRequest): Observable<EmployeeRecord> {
    return this.http.put<ApiResponse<EmployeeRecord>>(`${this.baseUrl}/employee/setup`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not update employee');
        return res.data;
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not update employee';
        return throwError(() => new Error(detail));
      }),
    );
  }

  getBranches(searchTerm = '', status = ''): Observable<BranchRecord[]> {
    return this.searchList<BranchRecord>('/branch/setup', {
      searchTerm,
      status: status || null,
      page: 0,
      size: 200,
    });
  }

  createBranch(req: BranchSaveRequest): Observable<BranchRecord> {
    return this.http.post<ApiResponse<BranchRecord>>(`${this.baseUrl}/branch/setup`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not create branch');
        return res.data;
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not create branch';
        return throwError(() => new Error(detail));
      }),
    );
  }

  updateBranch(req: BranchSaveRequest): Observable<BranchRecord> {
    return this.http.put<ApiResponse<BranchRecord>>(`${this.baseUrl}/branch/setup`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not update branch');
        return res.data;
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not update branch';
        return throwError(() => new Error(detail));
      }),
    );
  }

  getLookupTypes(): Observable<LookupTypeView[]> {
    return this.http.get<ApiResponse<LookupTypeView[]>>(`${this.baseUrl}/lookup/types`).pipe(
      map((res) => res?.data ?? []),
      catchError((err) => {
        console.error('Error loading lookup types:', err);
        return of([]);
      }),
    );
  }

  getLookupValues(lookupType?: string): Observable<LookupValueRecord[]> {
    return this.http
      .post<ApiResponse<LookupValueRecord[]>>(`${this.baseUrl}/lookup/value/search-list`, {
        lookupType: lookupType ?? null,
        page: 0,
        size: 2000,
      })
      .pipe(
        map((res) => (res?.data ?? []).map((row) => this.normalizeLookupValue(row))),
        catchError((err) => {
          console.error('Error loading lookup values:', err);
          return of([]);
        }),
      );
  }

  createLookupValue(req: LookupValueSaveRequest): Observable<LookupValueRecord> {
    return this.http.post<ApiResponse<LookupValueRecord>>(`${this.baseUrl}/lookup/value`, req).pipe(
      map((res) => {
        if (!res?.data) throw new Error(res?.message || 'Could not create lookup value');
        return this.normalizeLookupValue(res.data);
      }),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not create lookup value';
        return throwError(() => new Error(detail));
      }),
    );
  }

  deleteLookupValue(id: number): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.baseUrl}/lookup/value`, {params: {id: String(id)}})
      .pipe(
        map((res) => {
          if (res && res.success === false) {
            throw new Error(res.message || 'Could not remove lookup value');
          }
        }),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not remove lookup value';
          return throwError(() => new Error(detail));
        }),
      );
  }

  private normalizeLookupValue(row: LookupValueRecord): LookupValueRecord {
    return {
      id: Number(row.id),
      lookupType: row.lookupType ?? '',
      lookupTypeCode: row.lookupTypeCode ?? '',
      lookupTypeLabel: row.lookupTypeLabel ?? '',
      value: row.value ?? '',
      sortOrder: Number(row.sortOrder ?? 0),
      enabled: row.enabled !== false,
    };
  }

  getRoles(): Observable<RoleView[]> {
    return this.http.get<RoleView[] | ApiResponse<RoleView[]>>(`${this.baseUrl}/admin/roles`).pipe(
      map((res) => this.unwrapList(res).map((r) => this.normalizeRole(r))),
      catchError(() => of([])),
    );
  }

  createRole(role: {name: string; permissions: string[]}): Observable<RoleView> {
    const payload = {
      name: role.name.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_'),
      permissions: role.permissions,
    };
    return this.http
      .post<RoleView | ApiResponse<RoleView>>(`${this.baseUrl}/admin/roles`, payload)
      .pipe(
        map((res) => this.normalizeRole(this.unwrapOne(res))),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not create role';
          return throwError(() => new Error(detail));
        }),
      );
  }

  updateRolePermissions(roleId: number, permissions: string[]): Observable<RoleView> {
    return this.http
      .put<RoleView | ApiResponse<RoleView>>(
        `${this.baseUrl}/admin/roles/${roleId}/permissions`,
        {permissions},
      )
      .pipe(
        map((res) => this.normalizeRole(this.unwrapOne(res))),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not update role permissions';
          return throwError(() => new Error(detail));
        }),
      );
  }

  getPermissions(): Observable<PermissionView[]> {
    return this.http
      .get<PermissionView[] | ApiResponse<PermissionView[]>>(`${this.baseUrl}/admin/permissions`)
      .pipe(
        map((res) => this.unwrapList(res)),
        catchError(() => of([])),
      );
  }

  ensureCsrf(): Observable<void> {
    return this.http
      .get(`${this.baseUrl}/auth/csrf`, {
        responseType: 'text',
        withCredentials: true,
      })
      .pipe(
        map(() => undefined),
        catchError(() => of(undefined)),
      );
  }

  getMe(): Observable<{
    username: string;
    roles: string[];
    permissions: string[];
    token?: string | null;
  }> {
    return this.ensureCsrf().pipe(
      switchMap(() =>
        this.http.get<
          | {
              username: string;
              roles: string[] | Set<string>;
              permissions: string[] | Set<string>;
              token?: string | null;
            }
          | ApiResponse<{
              username: string;
              roles: string[] | Set<string>;
              permissions: string[] | Set<string>;
              token?: string | null;
            }>
        >(`${this.baseUrl}/me`, {withCredentials: true}),
      ),
      map((res) => {
        const data = this.unwrapOne(res);
        if (!data?.username) {
          throw new Error('Session restore returned no user');
        }
        const roles = Array.isArray(data.roles)
          ? data.roles
          : Array.from((data.roles as Set<string>) ?? []);
        const permissions = Array.isArray(data.permissions)
          ? data.permissions
          : Array.from((data.permissions as Set<string>) ?? []);
        return {
          username: data.username,
          roles: roles.map(String),
          permissions: permissions.map(String),
          token: data.token ?? null,
        };
      }),
    );
  }

  logout(): Observable<void> {
    return this.http
      .post<unknown>(`${this.baseUrl}/auth/logout`, {}, {withCredentials: true})
      .pipe(
        map(() => undefined),
        catchError(() => of(undefined)),
      );
  }

  getProfile(): Observable<LiveProfile> {
    return this.http.get<LiveProfile | ApiResponse<LiveProfile>>(`${this.baseUrl}/profile`).pipe(
      map((res) => this.normalizeProfile(this.unwrapOne(res))),
      catchError((err) => {
        const detail =
          err?.error?.detail ||
          err?.error?.message ||
          err?.error?.title ||
          'Could not load profile';
        return throwError(() => new Error(detail));
      }),
    );
  }

  updateProfile(payload: ProfileUpdateRequest): Observable<LiveProfile> {
    return this.http
      .put<LiveProfile | ApiResponse<LiveProfile>>(`${this.baseUrl}/profile`, payload)
      .pipe(
        map((res) => this.normalizeProfile(this.unwrapOne(res))),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not update profile';
          return throwError(() => new Error(detail));
        }),
      );
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http
      .put<ApiResponse<string>>(`${this.baseUrl}/profile/password`, {
        currentPassword,
        newPassword,
      })
      .pipe(
        map(() => void 0),
        catchError((err) => {
          const detail =
            err?.error?.detail ||
            err?.error?.message ||
            err?.error?.title ||
            'Could not change password';
          return throwError(() => new Error(detail));
        }),
      );
  }

  getProfileActivity(limit = 25): Observable<ProfileActivityItem[]> {
    return this.http
      .get<ProfileActivityItem[] | ApiResponse<ProfileActivityItem[]>>(
        `${this.baseUrl}/profile/activity`,
        {params: {limit: String(limit)}},
      )
      .pipe(
        map((res) => this.unwrapList(res)),
        catchError(() => of([])),
      );
  }

  queryCopilot(message: string): Observable<{reply: string; source: string; timestamp: string}> {
    return this.http
      .post<ApiResponse<{reply: string; source: string; timestamp: string}>>(
        `${this.baseUrl}/copilot/chat`,
        {message},
      )
      .pipe(
        map((res) => res?.data ?? {reply: '', source: '', timestamp: ''}),
        catchError(() => of({reply: '', source: '', timestamp: ''})),
      );
  }

  private unwrapList<T>(res: T[] | ApiResponse<T[]>): T[] {
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  private unwrapOne<T>(res: T | ApiResponse<T>): T {
    if (res && typeof res === 'object' && 'success' in res && 'data' in res) {
      return (res as ApiResponse<T>).data;
    }
    return res as T;
  }

  private normalizeRole(
    role: RoleView | {id: number; name: string; permissions: string[] | Set<string>},
  ): RoleView {
    const permissions = Array.isArray(role.permissions)
      ? role.permissions
      : Array.from((role.permissions as Set<string>) ?? []);
    return {id: role.id, name: role.name, permissions};
  }

  private normalizeUser(
    user:
      | AdminUserView
      | {
          id: number;
          username: string;
          enabled: boolean;
          locked: boolean;
          roles: string[] | Set<string>;
          employeeId?: number | null;
          employeeCode?: string | null;
          employeeName?: string | null;
        },
  ): AdminUserView {
    const roles = Array.isArray(user.roles)
      ? user.roles
      : Array.from((user.roles as Set<string>) ?? []);
    return {
      id: user.id,
      username: user.username,
      enabled: user.enabled,
      locked: user.locked,
      roles,
      employeeId: user.employeeId ?? null,
      employeeCode: user.employeeCode ?? null,
      employeeName: user.employeeName ?? null,
    };
  }

  private normalizeProfile(
    profile: LiveProfile | Record<string, unknown>,
  ): LiveProfile {
    const raw = profile as LiveProfile & {
      roles?: string[] | Set<string>;
      permissions?: string[] | Set<string>;
    };
    const roles = Array.isArray(raw.roles)
      ? raw.roles
      : Array.from((raw.roles as Set<string>) ?? []);
    const permissions = Array.isArray(raw.permissions)
      ? raw.permissions
      : Array.from((raw.permissions as Set<string>) ?? []);
    return {
      username: String(raw.username ?? ''),
      roles,
      permissions,
      employeeId: (raw.employeeId as number | null) ?? null,
      employeeCode: (raw.employeeCode as string | null) ?? null,
      fullName: String(raw.fullName ?? raw.username ?? ''),
      email: (raw.email as string | null) ?? null,
      phone: (raw.phone as string | null) ?? null,
      designation: (raw.designation as string | null) ?? null,
      department: (raw.department as string | null) ?? null,
      branch: (raw.branch as string | null) ?? null,
      joinDate: (raw.joinDate as string | null) ?? null,
      status: (raw.status as string | null) ?? null,
      notes: (raw.notes as string | null) ?? null,
      shift: (raw.shift as string | null) ?? null,
      pin: (raw.pin as string | null) ?? null,
      twoFactorEnabled: Boolean(raw.twoFactorEnabled),
      avatarBg: String(raw.avatarBg || '#D6F599'),
    };
  }
}
