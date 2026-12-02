import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {CommonModule} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {PermissionView, RoleView} from '../../core/models/pharmacy.models';
import {PharmacyStore} from '../../core/state/pharmacy-store';

interface AreaDef {
  key: string;
  label: string;
  icon: string;
  resources: string[];
}

interface PermissionItem {
  name: string;
  label: string;
  description: string;
}

interface AreaState extends AreaDef {
  items: PermissionItem[];
  selectedCount: number;
  allSelected: boolean;
}

const AREAS: AreaDef[] = [
  {key: 'pos', label: 'Point of sale', icon: 'point_of_sale', resources: ['sale']},
  {key: 'customers', label: 'Customers', icon: 'group', resources: ['customer']},
  {key: 'prescriptions', label: 'Prescriptions', icon: 'medication', resources: ['prescription']},
  {key: 'inventory', label: 'Inventory', icon: 'inventory_2', resources: ['batch']},
  {key: 'purchases', label: 'Purchases', icon: 'shopping_cart', resources: ['purchase']},
  {key: 'transfers', label: 'Transfers', icon: 'swap_horiz', resources: ['transfer']},
  {key: 'returns', label: 'Returns', icon: 'assignment_return', resources: ['return']},
  {key: 'orders', label: 'Orders', icon: 'receipt_long', resources: ['order']},
  {key: 'admin', label: 'Users & roles', icon: 'admin_panel_settings', resources: ['user', 'role', 'session']},
  {
    key: 'settings',
    label: 'Settings',
    icon: 'settings',
    resources: ['pharmacy_setting', 'lookup_setting', 'branch_setting'],
  },
  {key: 'audit', label: 'Audit', icon: 'history', resources: ['audit', 'ops_audit']},
  {key: 'copilot', label: 'Copilot', icon: 'smart_toy', resources: ['copilot']},
];

const ACTION_LABELS: Record<string, string> = {
  read: 'View',
  create: 'Create',
  update: 'Edit',
  delete: 'Delete',
  revoke: 'Revoke',
  use: 'Use',
  'read-all': 'View all',
  'manage-all': 'Manage all',
};

const RESOURCE_META: Record<string, {label: string; icon: string}> = {
  user: {label: 'Users', icon: 'group'},
  role: {label: 'Roles', icon: 'admin_panel_settings'},
  session: {label: 'Sessions', icon: 'logout'},
  audit: {label: 'Audit log', icon: 'history'},
  order: {label: 'Orders', icon: 'receipt_long'},
  batch: {label: 'Inventory', icon: 'inventory_2'},
  sale: {label: 'Point of sale', icon: 'point_of_sale'},
  prescription: {label: 'Prescriptions', icon: 'medication'},
  purchase: {label: 'Purchases', icon: 'shopping_cart'},
  transfer: {label: 'Transfers', icon: 'swap_horiz'},
  return: {label: 'Returns', icon: 'assignment_return'},
  ops_audit: {label: 'Ops audit', icon: 'fact_check'},
  copilot: {label: 'Copilot', icon: 'smart_toy'},
  pharmacy_setting: {label: 'Pharmacy Setting', icon: 'local_pharmacy'},
  lookup_setting: {label: 'Lookup Setting', icon: 'list_alt'},
  branch_setting: {label: 'Branch Setup', icon: 'store'},
};

@Component({
  selector: 'app-roles',
  imports: [CommonModule, FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roles.component.html',
  styleUrls: ['./roles.component.scss'],
})
export class Roles implements OnInit {
  private readonly api = inject(PharmacyApi);
  readonly store = inject(PharmacyStore);

  readonly roles = signal<RoleView[]>([]);
  readonly permissions = signal<PermissionView[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly savingPermissions = signal(false);
  readonly editingRoleId = signal<number | null>(null);
  readonly newRoleName = signal('');
  readonly selectedPermissions = signal(new Set<string>());
  readonly expandedAreas = signal(new Set<string>());
  readonly viewingRole = signal<RoleView | null>(null);

  readonly normalizedName = computed(() => this.toRoleCode(this.newRoleName()));
  readonly selectedCount = computed(() => this.selectedPermissions().size);

  readonly areaStates = computed((): AreaState[] => {
    const selected = this.selectedPermissions();
    const descByName = new Map(this.permissions().map((p) => [p.name, p.description ?? '']));
    const byResource = this.permissionsByResource();

    return AREAS.map((area) => {
      const names = area.resources.flatMap((res) => byResource.get(res) ?? []);
      const items: PermissionItem[] = names
        .map((name) => {
          const action = name.includes(':') ? name.split(':').slice(1).join(':') : name;
          return {
            name,
            label: ACTION_LABELS[action] ?? this.titleCase(action.replace(/-/g, ' ')),
            description: descByName.get(name) ?? '',
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      const selectedCount = items.filter((i) => selected.has(i.name)).length;
      return {
        ...area,
        items,
        selectedCount,
        allSelected: items.length > 0 && selectedCount === items.length,
      };
    });
  });

  readonly viewingPermissionGroups = computed(() => {
    const role = this.viewingRole();
    if (!role) return [];
    return this.groupPermissionNames(role.permissions);
  });

  ngOnInit() {
    this.reload();
  }

  reload() {
    this.loading.set(true);
    this.api.getRoles().subscribe({
      next: (roles) => {
        this.roles.set(roles);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
    this.api.getPermissions().subscribe((perms) => this.permissions.set(perms));
  }

  onNameInput(value: string) {
    this.newRoleName.set(value);
  }

  copyFromRoleSelect(event: Event) {
    const select = event.target as HTMLSelectElement;
    const id = Number(select.value);
    select.value = '';
    if (!id) return;
    const role = this.roles().find((r) => r.id === id);
    if (!role) return;
    this.selectedPermissions.set(new Set(role.permissions));
    this.store.showToast('Copied', `Access from ${role.name} applied.`, 'success');
  }

  isExpanded(areaKey: string): boolean {
    return this.expandedAreas().has(areaKey);
  }

  toggleExpand(areaKey: string) {
    this.expandedAreas.update((set) => {
      const next = new Set(set);
      if (next.has(areaKey)) next.delete(areaKey);
      else next.add(areaKey);
      return next;
    });
  }

  isSelected(name: string): boolean {
    return this.selectedPermissions().has(name);
  }

  togglePermission(name: string) {
    this.selectedPermissions.update((set) => {
      const next = new Set(set);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  toggleAreaAll(area: AreaState) {
    this.selectedPermissions.update((set) => {
      const next = new Set(set);
      if (area.allSelected) {
        for (const item of area.items) next.delete(item.name);
      } else {
        for (const item of area.items) next.add(item.name);
      }
      return next;
    });
  }

  openRolePermissions(role: RoleView) {
    this.viewingRole.set(role);
    this.editingRoleId.set(null);
  }

  closeRolePermissions() {
    this.viewingRole.set(null);
    this.editingRoleId.set(null);
  }

  startEditPermissions(role: RoleView) {
    this.editingRoleId.set(role.id);
    this.selectedPermissions.set(new Set(role.permissions));
  }

  cancelEditPermissions() {
    this.editingRoleId.set(null);
  }

  saveRolePermissions(role: RoleView) {
    const permissions = Array.from(this.selectedPermissions());
    if (permissions.length === 0) {
      this.store.showToast('Validation', 'Select at least one permission.', 'warn');
      return;
    }
    this.savingPermissions.set(true);
    this.api.updateRolePermissions(role.id, permissions).subscribe({
      next: (updated) => {
        this.store.showToast('Role updated', `"${updated.name}" permissions saved.`, 'success');
        this.savingPermissions.set(false);
        this.editingRoleId.set(null);
        this.viewingRole.set(updated);
        this.reload();
      },
      error: (err: Error) => {
        this.store.showToast('Update failed', err.message || 'Could not update role.', 'error');
        this.savingPermissions.set(false);
      },
    });
  }

  useAsTemplate(role: RoleView) {
    this.closeRolePermissions();
    this.selectedPermissions.set(new Set(role.permissions));
    this.store.showToast('Copied', `Access from ${role.name} applied.`, 'success');
  }

  createRole() {
    const name = this.newRoleName().trim();
    if (!name) {
      this.store.showToast('Validation', 'Role name is required.', 'warn');
      return;
    }
    if (!/^[A-Za-z][A-Za-z0-9_ ]*$/.test(name)) {
      this.store.showToast(
        'Validation',
        'Role name must start with a letter (letters, digits, underscore, spaces).',
        'warn',
      );
      return;
    }
    const permissions = Array.from(this.selectedPermissions());
    if (permissions.length === 0) {
      this.store.showToast('Validation', 'Select at least one permission.', 'warn');
      return;
    }

    this.creating.set(true);
    this.api.createRole({name, permissions}).subscribe({
      next: (role) => {
        this.store.showToast('Role created', `"${role.name}" added.`, 'success');
        this.newRoleName.set('');
        this.selectedPermissions.set(new Set());
        this.expandedAreas.set(new Set());
        this.creating.set(false);
        this.reload();
      },
      error: (err: Error) => {
        this.store.showToast('Create failed', err.message || 'Could not create role.', 'error');
        this.creating.set(false);
      },
    });
  }

  private permissionsByResource(): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const perm of this.permissions()) {
      const [resource = 'other'] = perm.name.split(':');
      const list = map.get(resource) ?? [];
      list.push(perm.name);
      map.set(resource, list);
    }
    return map;
  }

  private groupPermissionNames(names: string[]): {label: string; icon: string; items: string[]}[] {
    const byResource = new Map<string, string[]>();
    for (const name of names) {
      const [resource = 'other'] = name.split(':');
      const list = byResource.get(resource) ?? [];
      list.push(name);
      byResource.set(resource, list);
    }
    return Array.from(byResource.entries())
      .map(([resource, items]) => {
        const meta = RESOURCE_META[resource] ?? {
          label: this.titleCase(resource.replace(/_/g, ' ')),
          icon: 'lock',
        };
        return {
          label: meta.label,
          icon: meta.icon,
          items: items.sort((a, b) => a.localeCompare(b)),
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }

  private toRoleCode(raw: string): string {
    return raw
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_')
      .replace(/[^A-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  private titleCase(value: string): string {
    return value
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }
}
