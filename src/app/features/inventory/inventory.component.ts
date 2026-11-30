import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ActivatedRoute, Router, RouterLink} from '@angular/router';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {forkJoin} from 'rxjs';
import {map, startWith} from 'rxjs/operators';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {BatchItem} from '../../core/models/pharmacy.models';
import {MatIconModule} from '@angular/material/icon';
import {StorageZoneHeatmap} from './storage-zone-heatmap.component';

type InventoryViewMode = 'fefo' | 'heatmap' | 'ledger';
type ExpiryUrgencyFilter = 'all' | 'critical' | 'warning' | 'safe';

interface FefoProgressInfo {
  days: number;
  percent: number;
  tier: 'critical' | 'warning' | 'safe';
  label: string;
  badgeClass: string;
  barClass: string;
  borderClass: string;
}

@Component({
  selector: 'app-inventory',
  imports: [ReactiveFormsModule, MatIconModule, RouterLink, StorageZoneHeatmap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inventory.component.html',
  styleUrls: ['./inventory.component.scss'],
})
export class Inventory implements OnInit {
  readonly store = inject(PharmacyStore);
  private readonly api = inject(PharmacyApi);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly activeViewMode = signal<InventoryViewMode>('fefo');
  readonly highValueOnly = signal<boolean>(false);
  readonly searchQuery = signal<string>('');
  readonly branchFilter = signal<string>('all');
  readonly urgencyFilter = signal<ExpiryUrgencyFilter>('all');

  readonly showAddModal = signal<boolean>(false);
  readonly showEditModal = signal<boolean>(false);
  readonly selectedBatch = signal<BatchItem | null>(null);
  readonly saving = signal<boolean>(false);

  /** Active branch names from Branch Setup. */
  readonly branchOptions = signal<string[]>([]);

  readonly genericOptions = computed(() => this.store.lookupValuesFor('generics'));
  readonly categoryOptions = computed(() => this.store.lookupValuesFor('categories'));
  readonly supplierOptions = computed(() => this.store.lookupValuesFor('suppliers'));

  readonly addBatchForm = this.fb.group({
    medicine: ['New Medicine', Validators.required],
    generic: [''],
    sku: ['', Validators.required],
    barcode: [''],
    batch: ['', Validators.required],
    branch: ['', Validators.required],
    expiry: ['2027-12-31', Validators.required],
    stock: [50, [Validators.required, Validators.min(0)]],
    reorder: [20, [Validators.required, Validators.min(0)]],
    price: [15, [Validators.required, Validators.min(0.01)]],
    cost: [10, [Validators.required, Validators.min(0)]],
    category: ['', Validators.required],
    supplier: [''],
  });

  readonly editBatchForm = this.fb.group({
    branch: ['', Validators.required],
    stock: [0, [Validators.required, Validators.min(0)]],
    reorder: [0, [Validators.required, Validators.min(0)]],
    expiry: ['', Validators.required],
    price: [0, [Validators.required, Validators.min(0.01)]],
    cost: [0, [Validators.required, Validators.min(0)]],
  });

  /** Keeps Create/Save button enablement reactive under OnPush. */
  readonly addFormValid = toSignal(
    this.addBatchForm.statusChanges.pipe(
      startWith(this.addBatchForm.status),
      map((status) => status === 'VALID'),
    ),
    {initialValue: this.addBatchForm.valid},
  );

  readonly editFormValid = toSignal(
    this.editBatchForm.statusChanges.pipe(
      startWith(this.editBatchForm.status),
      map((status) => status === 'VALID'),
    ),
    {initialValue: this.editBatchForm.valid},
  );

  constructor() {
    this.route.queryParams.subscribe((params) => {
      if (params['q']) {
        this.searchQuery.set(params['q']);
      }
      if (params['view'] === 'ledger') {
        this.activeViewMode.set('ledger');
      } else if (params['view'] === 'fefo') {
        this.activeViewMode.set('fefo');
      } else if (params['view'] === 'heatmap') {
        this.activeViewMode.set('heatmap');
      }
      if (params['highValue'] === 'false') {
        this.highValueOnly.set(false);
      }
    });
  }

  ngOnInit() {
    this.loadFormOptions();
  }

  loadFormOptions() {
    forkJoin({
      lookups: this.store.loadLookupGroups(),
      branches: this.api.getBranches('', 'Active'),
    }).subscribe({
      next: ({branches}) => {
        this.branchOptions.set(branches.map((b) => b.name).filter(Boolean));
        this.patchEmptyLookupDefaults();
      },
      error: () => this.branchOptions.set([]),
    });
  }

  /** After async master-data load, fill blank selects in an open Add form. */
  private patchEmptyLookupDefaults() {
    if (!this.showAddModal()) return;
    const patch: Record<string, string> = {};
    if (!String(this.addBatchForm.value.branch || '').trim() && this.branchOptions()[0]) {
      patch['branch'] = this.branchOptions()[0];
    }
    if (!String(this.addBatchForm.value.generic || '').trim() && this.genericOptions()[0]) {
      patch['generic'] = this.genericOptions()[0];
    }
    if (!String(this.addBatchForm.value.category || '').trim() && this.categoryOptions()[0]) {
      patch['category'] = this.categoryOptions()[0];
    }
    if (!String(this.addBatchForm.value.supplier || '').trim() && this.supplierOptions()[0]) {
      patch['supplier'] = this.supplierOptions()[0];
    }
    if (Object.keys(patch).length) {
      this.addBatchForm.patchValue(patch);
      this.addBatchForm.updateValueAndValidity({emitEvent: true});
    }
  }

  /** Keep current value selectable even if removed from master data. */
  optionsWithCurrent(options: string[], current: string | null | undefined): string[] {
    const value = (current || '').trim();
    if (!value) return options;
    if (options.some((o) => o.toLowerCase() === value.toLowerCase())) return options;
    return [value, ...options];
  }

  isHighValueBatch(b: BatchItem): boolean {
    // High-value defined as lot capital >= ৳ 150 or unit price >= ৳ 15
    return b.stock * b.price >= 150 || b.price >= 15;
  }

  readonly filteredBatches = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const branch = this.branchFilter();
    const urgency = this.urgencyFilter();
    const highValOnly = this.highValueOnly();

    let arr = this.store.batches().filter((b) => {
      const matchQ =
        !q ||
        b.medicine.toLowerCase().includes(q) ||
        b.sku.toLowerCase().includes(q) ||
        b.batch.toLowerCase().includes(q) ||
        b.generic.toLowerCase().includes(q);

      const matchBranch = branch === 'all' || b.branch === branch;
      const matchHighValue = !highValOnly || this.isHighValueBatch(b);

      let matchUrgency = true;
      if (urgency !== 'all') {
        const days = this.getDaysUntilExpiry(b.expiry);
        if (urgency === 'critical') matchUrgency = days <= 90;
        else if (urgency === 'warning') matchUrgency = days > 90 && days <= 180;
        else if (urgency === 'safe') matchUrgency = days > 180;
      }

      return matchQ && matchBranch && matchHighValue && matchUrgency;
    });

    // FEFO Sorting: strictly sort by earliest expiry date first
    arr = [...arr].sort((a, b) => a.expiry.localeCompare(b.expiry));

    return arr;
  });

  readonly totalHighValueCapital = computed(() => {
    return this.store
      .batches()
      .filter((b) => this.isHighValueBatch(b))
      .reduce((sum, b) => sum + b.stock * b.price, 0);
  });

  readonly highValueBatchesCount = computed(() => {
    return this.store.batches().filter((b) => this.isHighValueBatch(b)).length;
  });

  readonly atRiskCapital = computed(() => {
    const today = Date.now();
    return this.store
      .batches()
      .filter((b) => {
        const exp = new Date(b.expiry).getTime();
        const days = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
        return days <= 180 && this.isHighValueBatch(b);
      })
      .reduce((sum, b) => sum + b.stock * b.price, 0);
  });

  readonly atRiskBatchesCount = computed(() => {
    const today = Date.now();
    return this.store.batches().filter((b) => {
      const exp = new Date(b.expiry).getTime();
      const days = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
      return days <= 180 && this.isHighValueBatch(b);
    }).length;
  });

  readonly earliestBatchDays = computed(() => {
    const list = this.filteredBatches();
    if (!list.length) return 0;
    return this.getDaysUntilExpiry(list[0].expiry);
  });

  readonly earliestBatchName = computed(() => {
    const list = this.filteredBatches();
    if (!list.length) return 'No active lots';
    return `${list[0].medicine} (${list[0].batch})`;
  });

  getDaysUntilExpiry(dateStr: string): number {
    const today = Date.now();
    const exp = new Date(dateStr).getTime();
    return Math.max(0, Math.ceil((exp - today) / (1000 * 60 * 60 * 24)));
  }

  getShelflifeProgress(dateStr: string): FefoProgressInfo {
    const days = this.getDaysUntilExpiry(dateStr);
    // Baseline max window of 730 days (2 years shelf life)
    const maxDays = 730;
    const percent = Math.max(6, Math.min(100, Math.round((days / maxDays) * 100)));

    if (days <= 90) {
      return {
        days,
        percent,
        tier: 'critical',
        label: 'Critical FEFO (< 90d)',
        badgeClass: 'bg-rose-100 text-rose-900 border border-rose-200',
        barClass: 'bg-gradient-to-r from-rose-500 to-red-600',
        borderClass: 'border-rose-200 bg-rose-50/20',
      };
    } else if (days <= 180) {
      return {
        days,
        percent,
        tier: 'warning',
        label: 'Approaching Expiry (91-180d)',
        badgeClass: 'bg-amber-100 text-amber-900 border border-amber-200',
        barClass: 'bg-gradient-to-r from-amber-400 to-amber-500',
        borderClass: 'border-amber-200 bg-amber-50/20',
      };
    } else {
      return {
        days,
        percent,
        tier: 'safe',
        label: 'Stable Shelf (> 180d)',
        badgeClass: 'bg-emerald-100 text-emerald-900 border border-emerald-200',
        barClass: 'bg-gradient-to-r from-teal-400 to-emerald-500',
        borderClass: 'border-slate-200 bg-white',
      };
    }
  }

  toggleHighValueFilter() {
    this.highValueOnly.update((v) => !v);
  }

  resetFilters() {
    this.searchQuery.set('');
    this.branchFilter.set('all');
    this.urgencyFilter.set('all');
    this.highValueOnly.set(false);
  }

  allocateInPOS(batch: BatchItem) {
    this.store.addToCart(batch.sku);
    this.store.showToast(
      'Added to POS Cart (FEFO Lot)',
      `${batch.medicine} Lot ${batch.batch} queued for checkout.`,
      'success',
    );
    this.router.navigate(['/pos']);
  }

  applyFefoDiscount(batch: BatchItem) {
    const discounted = Math.round(batch.price * 0.85 * 100) / 100;
    this.store.updateBatch(batch.id, {price: discounted}).subscribe();
  }

  openAddModal() {
    this.loadFormOptions();
    this.saving.set(false);
    this.prefillAddForm();
    this.showAddModal.set(true);
  }

  private prefillAddForm() {
    const next = this.store.batches().length + 1;
    const defaultExpiry = new Date();
    defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 1);
    const branches = this.branchOptions();
    const generics = this.genericOptions();
    const categories = this.categoryOptions();
    const suppliers = this.supplierOptions();
    this.addBatchForm.reset({
      medicine: 'New Medicine',
      generic: generics[0] ?? '',
      sku: 'MED-' + String(next).padStart(3, '0'),
      barcode: '89010' + String(next).padStart(3, '0'),
      batch: 'LOT' + Math.floor(1000 + Math.random() * 9000),
      branch: branches[0] ?? '',
      expiry: defaultExpiry.toISOString().slice(0, 10),
      stock: 50,
      reorder: 20,
      price: 15,
      cost: 10,
      category: categories[0] ?? '',
      supplier: suppliers[0] ?? '',
    });
    this.addBatchForm.markAsPristine();
    this.addBatchForm.markAsUntouched();
    this.addBatchForm.updateValueAndValidity({emitEvent: true});
  }

  openEditModal(batch: BatchItem) {
    this.selectedBatch.set(batch);
    this.editBatchForm.patchValue({
      branch: batch.branch,
      stock: batch.stock,
      reorder: batch.reorder,
      expiry: batch.expiry,
      price: batch.price,
      cost: batch.cost,
    });
    this.showEditModal.set(true);
  }

  confirmDelete(batch: BatchItem) {
    if (!confirm(`Delete batch ${batch.batch} (${batch.medicine})?`)) return;
    this.store.deleteBatch(batch.id).subscribe();
  }

  submitAddBatch() {
    if (this.saving()) return;
    this.addBatchForm.markAllAsTouched();
    this.addBatchForm.updateValueAndValidity({emitEvent: true});

    const missing: string[] = [];
    if (!String(this.addBatchForm.value.medicine || '').trim()) missing.push('medicine');
    if (!String(this.addBatchForm.value.sku || '').trim()) missing.push('SKU');
    if (!String(this.addBatchForm.value.batch || '').trim()) missing.push('batch');
    if (!String(this.addBatchForm.value.branch || '').trim()) missing.push('branch');
    if (!String(this.addBatchForm.value.category || '').trim()) missing.push('category');
    if (!String(this.addBatchForm.value.expiry || '').trim()) missing.push('expiry');

    if (this.addBatchForm.invalid || missing.length) {
      const detail =
        missing.length > 0
          ? `Select/fill: ${missing.join(', ')}. If lists are empty, check Lookup Setting / Branch Setup.`
          : 'Fill all required fields before creating the batch.';
      this.store.showToast('Missing required fields', detail, 'warn');
      return;
    }

    const val = this.addBatchForm.getRawValue();
    this.saving.set(true);
    this.store
      .addBatch({
        medicine: String(val.medicine || '').trim(),
        generic: String(val.generic || '').trim(),
        sku: String(val.sku || '').trim(),
        barcode: String(val.barcode || '').trim(),
        batch: String(val.batch || '').trim(),
        branch: String(val.branch || '').trim(),
        expiry: String(val.expiry || '').trim(),
        stock: Number(val.stock),
        reorder: Number(val.reorder),
        price: Number(val.price),
        cost: Number(val.cost),
        category: String(val.category || '').trim(),
        supplier: String(val.supplier || '').trim(),
        emoji: '💊',
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          if (created) this.showAddModal.set(false);
        },
        error: () => this.saving.set(false),
      });
  }

  submitEditBatch() {
    const batch = this.selectedBatch();
    this.editBatchForm.markAllAsTouched();
    this.editBatchForm.updateValueAndValidity();
    if (!batch || this.editBatchForm.invalid || this.saving()) {
      this.store.showToast(
        'Missing required fields',
        'Check stock, price, expiry, and other edit fields.',
        'warn',
      );
      return;
    }
    const val = this.editBatchForm.getRawValue();
    this.saving.set(true);
    this.store
      .updateBatch(batch.id, {
        branch: String(val.branch || batch.branch).trim(),
        stock: Number(val.stock),
        reorder: Number(val.reorder),
        expiry: String(val.expiry || '').trim(),
        price: Number(val.price),
        cost: Number(val.cost),
      })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          if (updated) this.showEditModal.set(false);
        },
        error: () => this.saving.set(false),
      });
  }

  exportInventoryCSV() {
    const headers = [
      'FEFO_Rank',
      'Medicine',
      'Generic',
      'SKU',
      'Batch',
      'Branch',
      'Expiry',
      'Days_Left',
      'FEFO_Tier',
      'Stock',
      'Reorder',
      'Price',
      'Lot_Value',
      'High_Value',
    ];
    const rows = this.filteredBatches().map((b, idx) => {
      const fefo = this.getShelflifeProgress(b.expiry);
      const isHighVal = this.isHighValueBatch(b) ? 'YES' : 'NO';
      const lotVal = (b.stock * b.price).toFixed(2);
      return [
        idx + 1,
        `"${b.medicine}"`,
        `"${b.generic}"`,
        b.sku,
        b.batch,
        b.branch,
        b.expiry,
        fefo.days,
        fefo.tier.toUpperCase(),
        b.stock,
        b.reorder,
        b.price,
        lotVal,
        isHighVal,
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], {type: 'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mediflow-fefo-batch-ledger.csv';
    a.click();
    URL.revokeObjectURL(url);
    this.store.showToast('CSV Exported', 'Downloaded complete FEFO batch ledger.');
  }
}
