import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {PharmacyApi} from '../../core/services/pharmacy-api';
import {
  BatchItem,
  CustomerRecord,
  FefoNotification,
} from '../../core/models/pharmacy.models';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-pos',
  imports: [MatIconModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'handleKeyboardShortcuts($event)',
  },
  templateUrl: './pos.component.html',
  styleUrls: ['./pos.component.scss'],
})
export class Pos implements OnInit {
  readonly store = inject(PharmacyStore);
  private readonly api = inject(PharmacyApi);
  readonly barcodeInputRef = viewChild<ElementRef<HTMLInputElement>>('barcodeInput');

  readonly posSearch = signal<string>('');
  readonly posCategory = signal<string>('all');
  readonly showReceiptModal = signal<boolean>(false);
  readonly fefoOnlyFilter = signal<boolean>(false);
  readonly dismissedBanner = signal<boolean>(false);

  readonly customers = signal<CustomerRecord[]>([]);
  readonly customerQuery = signal('');
  readonly showCustomerMenu = signal(false);
  readonly showQuickCreate = signal(false);
  readonly quickName = signal('');
  readonly quickPhone = signal('');
  readonly creatingCustomer = signal(false);

  readonly topFefoItem = computed(() => this.store.fefoNotifications()[0]);

  readonly fefoNotificationsMap = computed(() => {
    const map = new Map<string, FefoNotification>();
    for (const n of this.store.fefoNotifications()) {
      if (!map.has(n.sku)) {
        map.set(n.sku, n);
      }
    }
    return map;
  });

  readonly fefoProductSkuSet = computed(
    () => new Set(this.store.fefoNotifications().map((n) => n.sku)),
  );

  readonly nearExpiryProductCount = computed(
    () => this.fefoProductSkuSet().size,
  );

  readonly filteredCustomers = computed(() => {
    const q = this.customerQuery().toLowerCase().trim();
    const list = this.customers();
    if (!q) return list.slice(0, 8);
    return list
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.customerCode || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  });

  readonly filteredProducts = computed(() => {
    const q = this.posSearch().toLowerCase();
    const cat = this.posCategory();
    const fefoOnly = this.fefoOnlyFilter();
    const fefoSkus = this.fefoProductSkuSet();

    const uniqueMap = new Map<string, BatchItem>();
    for (const b of this.store.batches()) {
      if (b.stock > 0 && !uniqueMap.has(b.sku)) {
        uniqueMap.set(b.sku, b);
      }
    }

    return Array.from(uniqueMap.values()).filter((p) => {
      if (fefoOnly && !fefoSkus.has(p.sku)) {
        return false;
      }
      const matchQuery =
        p.medicine.toLowerCase().includes(q) ||
        p.generic.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q);
      const matchCat = cat === 'all' || p.category === cat;
      return matchQuery && matchCat;
    });
  });

  ngOnInit() {
    this.reloadCustomers();
  }

  reloadCustomers() {
    this.api.getCustomers('', 'Active').subscribe({
      next: (rows) => this.customers.set(rows),
      error: () => this.customers.set([]),
    });
  }

  getNearExpiryForSku(sku: string): FefoNotification | undefined {
    return this.fefoNotificationsMap().get(sku);
  }

  isBatchNearExpiry(batchId: number): boolean {
    return this.store.fefoNotifications().some((n) => n.batchId === batchId);
  }

  dispenseTopFefo() {
    const top = this.topFefoItem();
    if (!top) return;
    this.store.addToCart(top.sku);
    this.store.showToast(
      'FEFO Priority Dispense Loaded',
      `Loaded ${top.medicine} (Batch ${top.batch}) expiring in ${top.daysRemaining} days into current sale.`,
      'success',
    );
  }

  getStockForSku(sku: string): number {
    const held: Record<number, number> = {};
    const activeId = this.store.activePosSessionId();
    for (const session of this.store.posSessions()) {
      if (session.id === activeId) continue;
      for (const item of session.cart) {
        for (const a of item.alloc) {
          held[a.batchId] = (held[a.batchId] || 0) + a.qty;
        }
      }
    }
    return this.store
      .batches()
      .filter((b) => b.sku === sku)
      .reduce((s, b) => s + Math.max(0, b.stock - (held[b.id] || 0)), 0);
  }

  onBarcodeScan(code: string) {
    const val = code.trim().toLowerCase();
    if (!val) {
      this.store.showToast(
        'Scan code required',
        'Enter barcode or SKU (e.g. 8901001)',
        'warn',
      );
      return;
    }

    const match = this.store
      .batches()
      .find(
        (b) =>
          b.barcode.toLowerCase() === val ||
          b.sku.toLowerCase() === val ||
          b.batch.toLowerCase() === val,
      );

    if (!match) {
      this.store.showToast(
        'Product not found',
        `No medicine matches code '${code}'.`,
        'error',
      );
      return;
    }

    this.store.addToCart(match.sku);
  }

  onDiscountInput(e: Event) {
    const val = Number((e.target as HTMLInputElement).value) || 0;
    this.store.setDiscount(val);
  }

  handleKeyboardShortcuts(event: KeyboardEvent) {
    if (event.key === 'F2') {
      event.preventDefault();
      this.barcodeInputRef()?.nativeElement.focus();
    }
  }

  printReceipt() {
    window.print();
  }

  selectWalkIn() {
    this.store.assignPosCustomer(null, 'Walk-in customer');
    this.customerQuery.set('');
    this.showCustomerMenu.set(false);
  }

  selectCustomer(c: CustomerRecord) {
    this.store.assignPosCustomer(c.id, c.fullName);
    this.customerQuery.set('');
    this.showCustomerMenu.set(false);
  }

  onPaymentChange(value: string) {
    this.store.setPosPayment(value);
  }

  completeSale() {
    const session = this.store.activePosSession();
    this.store.completeCheckout(
      session?.customerName || 'Walk-in customer',
      session?.payment || 'Cash',
    );
  }

  openQuickCreate() {
    this.quickName.set(this.customerQuery().trim());
    this.quickPhone.set('');
    this.showQuickCreate.set(true);
    this.showCustomerMenu.set(false);
  }

  submitQuickCreate() {
    const name = this.quickName().trim();
    if (!name) {
      this.store.showToast('Name required', 'Enter a customer name.', 'warn');
      return;
    }
    this.creatingCustomer.set(true);
    this.api
      .createCustomer({
        fullName: name,
        phone: this.quickPhone().trim() || undefined,
        status: 'Active',
      })
      .subscribe({
        next: (created) => {
          this.customers.set(
            [...this.customers(), created].sort((a, b) =>
              a.fullName.localeCompare(b.fullName),
            ),
          );
          this.store.assignPosCustomer(created.id, created.fullName);
          this.showQuickCreate.set(false);
          this.creatingCustomer.set(false);
          this.store.showToast('Customer created', created.fullName, 'success');
        },
        error: (err: Error) => {
          this.creatingCustomer.set(false);
          this.store.showToast('Create failed', err.message, 'error');
        },
      });
  }
}
