import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {BranchRecord} from '../../core/models/pharmacy.models';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-branches',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './branches.component.html',
  styleUrls: ['./branches.component.scss'],
})
export class Branches implements OnInit {
  readonly store = inject(PharmacyStore);
  private readonly api = inject(PharmacyApi);
  private readonly fb = inject(FormBuilder);

  readonly showTransferModal = signal<boolean>(false);
  readonly branchRecords = signal<BranchRecord[]>([]);

  readonly transferForm = this.fb.group({
    sku: ['', Validators.required],
    from: ['', Validators.required],
    to: ['', Validators.required],
    batch: ['', Validators.required],
    qty: [10, [Validators.required, Validators.min(1)]],
    notes: [''],
  });

  readonly pendingTransfersCount = computed(() => {
    return this.store.transfers().filter((t) => t.status !== 'Received').length;
  });

  readonly branchNames = computed(() => this.branchRecords().map((b) => b.name));

  readonly branchSummary = computed(() => {
    const branches = this.branchRecords();
    return branches.map((b) => {
      const items = this.store.batches().filter((x) => x.branch === b.name);
      return {
        name: b.name,
        manager: b.managerName || '—',
        batchCount: items.length,
        totalStock: items.reduce((s, x) => s + x.stock, 0),
        lowStockCount: items.filter((x) => x.stock <= x.reorder).length,
      };
    });
  });

  readonly branchesWithAlerts = computed(
    () => this.branchSummary().filter((b) => b.lowStockCount > 0).length,
  );

  readonly availableSkus = computed(() => {
    return Array.from(new Set(this.store.batches().map((b) => b.sku)));
  });

  ngOnInit() {
    this.api.getBranches('', 'Active').subscribe({
      next: (rows) => {
        this.branchRecords.set(rows);
        if (rows.length >= 2) {
          this.transferForm.patchValue({
            from: rows[0].name,
            to: rows[1].name,
          });
        } else if (rows.length === 1) {
          this.transferForm.patchValue({from: rows[0].name, to: rows[0].name});
        }
        const skus = this.availableSkus();
        if (skus.length) {
          this.transferForm.patchValue({sku: skus[0]});
          this.onSkuChange();
        }
      },
    });
  }

  getMedNameForSku(sku: string): string {
    return this.store.batches().find((b) => b.sku === sku)?.medicine || sku;
  }

  onSkuChange() {
    const sku = this.transferForm.value.sku;
    const origin = this.transferForm.value.from;
    const match = this.store
      .batches()
      .find((b) => b.sku === sku && b.branch === origin && b.stock > 0);
    if (match) {
      this.transferForm.patchValue({batch: match.batch});
    }
  }

  onOriginChange() {
    this.onSkuChange();
  }

  openTransferModal() {
    this.showTransferModal.set(true);
    this.onSkuChange();
  }

  submitTransfer() {
    if (this.transferForm.invalid) return;
    const val = this.transferForm.value;
    if (val.from === val.to) {
      this.store.showToast(
        'Invalid transfer route',
        'Source and destination branches must differ.',
        'warn',
      );
      return;
    }

    this.store.createTransfer({
      sku: val.sku!,
      from: val.from!,
      to: val.to!,
      batch: val.batch!,
      qty: Number(val.qty),
      notes: val.notes || '',
    });
    this.showTransferModal.set(false);
  }
}
