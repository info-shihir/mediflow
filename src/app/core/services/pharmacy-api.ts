import {Injectable, inject} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Observable, catchError, map, of, throwError} from 'rxjs';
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
        return of([]);
      }),
    );
  }

  private postData<T>(path: string, body: object): Observable<T | null> {
    return this.http.post<ApiResponse<T>>(`${this.baseUrl}${path}`, body).pipe(
      map((res) => res?.data ?? null),
      catchError((err) => {
        console.error(`Error POST ${path}:`, err);
        return of(null);
      }),
    );
  }

  getBatches(): Observable<BatchItem[]> {
    return this.searchList<BatchItem>('/inventory/batch');
  }

  createBatch(batch: Partial<BatchItem>, user: string, role: string): Observable<BatchItem | null> {
    return this.postData<BatchItem>('/inventory/batch', {...batch, user, role});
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
        map((res) => res?.data ?? null),
        catchError((err) => {
          console.error('Error updating batch:', err);
          return of(null);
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
  ): Observable<SaleRecord | null> {
    return this.postData<SaleRecord>('/pos/sale', {
      customer,
      payment,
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
      page: 0,
      size: 200,
    });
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

  getPermissions(): Observable<PermissionView[]> {
    return this.http
      .get<PermissionView[] | ApiResponse<PermissionView[]>>(`${this.baseUrl}/admin/permissions`)
      .pipe(
        map((res) => this.unwrapList(res)),
        catchError(() => of([])),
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
