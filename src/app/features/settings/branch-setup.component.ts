import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {BranchRecord, BranchSaveRequest} from '../../core/models/pharmacy.models';
import {PharmacyStore} from '../../core/state/pharmacy-store';

@Component({
  selector: 'app-branch-setup',
  imports: [FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './branch-setup.component.html',
  styleUrls: ['./branch-setup.component.scss'],
})
export class BranchSetup implements OnInit {
  private readonly api = inject(PharmacyApi);
  readonly store = inject(PharmacyStore);

  readonly branches = signal<BranchRecord[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly editingId = signal<number | null>(null);

  readonly statuses = ['Active', 'Inactive'];

  searchTerm = '';
  form: BranchSaveRequest = this.emptyForm();

  ngOnInit() {
    this.reload();
  }

  canCreate(): boolean {
    return (
      this.store.checkPermission('branch_setting:create') ||
      this.store.hasAnyRole('ADMIN', 'BRANCH_MANAGER')
    );
  }

  canUpdate(): boolean {
    return (
      this.store.checkPermission('branch_setting:update') ||
      this.store.hasAnyRole('ADMIN', 'BRANCH_MANAGER')
    );
  }

  reload() {
    this.loading.set(true);
    this.api.getBranches(this.searchTerm.trim()).subscribe({
      next: (list) => {
        this.branches.set(list);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openCreate() {
    this.editingId.set(null);
    this.form = this.emptyForm();
    this.formOpen.set(true);
  }

  openEdit(branch: BranchRecord) {
    this.editingId.set(branch.id);
    this.form = {
      id: branch.id,
      name: branch.name,
      address: branch.address ?? '',
      contactNumber: branch.contactNumber ?? '',
      email: branch.email ?? '',
      managerName: branch.managerName ?? '',
      status: branch.status || 'Active',
      notes: branch.notes ?? '',
    };
    this.formOpen.set(true);
  }

  closeForm() {
    this.formOpen.set(false);
    this.editingId.set(null);
    this.form = this.emptyForm();
  }

  save() {
    const payload = this.normalizeForm();
    if (!payload.name) {
      this.store.showToast('Validation', 'Branch name is required.', 'warn');
      return;
    }

    this.saving.set(true);
    const req$ = payload.id ? this.api.updateBranch(payload) : this.api.createBranch(payload);

    req$.subscribe({
      next: (saved) => {
        this.store.showToast(
          payload.id ? 'Branch updated' : 'Branch created',
          `${saved.name} (${saved.branchCode})`,
          'success',
        );
        this.saving.set(false);
        this.closeForm();
        this.reload();
      },
      error: (err: Error) => {
        this.saving.set(false);
        this.store.showToast('Save failed', err.message, 'error');
      },
    });
  }

  remove(branch: BranchRecord) {
    if (!confirm(`Deactivate branch ${branch.name}?`)) return;
    this.api.deleteBranch(branch.id).subscribe({
      next: () => {
        this.store.showToast('Branch removed', `${branch.name} deactivated.`, 'success');
        this.reload();
      },
      error: (err: Error) => {
        this.store.showToast('Delete failed', err.message, 'error');
      },
    });
  }

  private emptyForm(): BranchSaveRequest {
    return {
      name: '',
      address: '',
      contactNumber: '',
      email: '',
      managerName: '',
      status: 'Active',
      notes: '',
    };
  }

  private normalizeForm(): BranchSaveRequest {
    return {
      id: this.form.id,
      name: (this.form.name || '').trim(),
      address: (this.form.address || '').trim() || undefined,
      contactNumber: (this.form.contactNumber || '').trim() || undefined,
      email: (this.form.email || '').trim() || undefined,
      managerName: (this.form.managerName || '').trim() || undefined,
      status: this.form.status || 'Active',
      notes: (this.form.notes || '').trim() || undefined,
    };
  }
}
