import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {SaleRecord} from '../../core/models/pharmacy.models';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-sales-history',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sales-history.component.html',
  styleUrls: ['./sales-history.component.scss'],
})
export class SalesHistory {
  readonly store = inject(PharmacyStore);

  readonly searchQuery = signal('');
  readonly paymentFilter = signal('all');
  readonly selectedSale = signal<SaleRecord | null>(null);
  readonly showDetailModal = signal(false);
  readonly showReceiptModal = signal(false);

  readonly paymentOptions = computed(() => {
    const modes = new Set(
      this.store
        .sales()
        .map((s) => (s.payment || '').trim())
        .filter(Boolean),
    );
    return Array.from(modes).sort((a, b) => a.localeCompare(b));
  });

  readonly filteredSales = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    const payment = this.paymentFilter();

    return this.store.sales().filter((sale) => {
      const matchPayment =
        payment === 'all' ||
        sale.payment.toLowerCase() === payment.toLowerCase();
      if (!matchPayment) return false;
      if (!q) return true;

      const itemBlob = sale.items
        .map((i) => `${i.name} ${i.sku}`)
        .join(' ')
        .toLowerCase();

      return (
        sale.id.toLowerCase().includes(q) ||
        sale.customer.toLowerCase().includes(q) ||
        sale.payment.toLowerCase().includes(q) ||
        sale.date.toLowerCase().includes(q) ||
        itemBlob.includes(q)
      );
    });
  });

  readonly totalRevenue = computed(() =>
    this.filteredSales().reduce((sum, sale) => sum + (sale.total || 0), 0),
  );

  openDetail(sale: SaleRecord) {
    this.selectedSale.set(sale);
    this.showDetailModal.set(true);
    this.showReceiptModal.set(false);
  }

  openReceipt(sale: SaleRecord) {
    this.selectedSale.set(sale);
    this.showReceiptModal.set(true);
    this.showDetailModal.set(false);
  }

  closeModals() {
    this.showDetailModal.set(false);
    this.showReceiptModal.set(false);
    this.selectedSale.set(null);
  }

  printReceipt() {
    if (!this.selectedSale()) return;
    this.showReceiptModal.set(true);
    this.showDetailModal.set(false);
    // Allow the printable sheet to paint before invoking the print dialog.
    setTimeout(() => window.print(), 50);
  }

  itemCount(sale: SaleRecord): number {
    return sale.items.reduce((sum, item) => sum + (item.qty || 0), 0);
  }
}
