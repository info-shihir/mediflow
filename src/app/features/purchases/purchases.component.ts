import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import {RouterLink} from '@angular/router';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {MatIconModule} from '@angular/material/icon';
import {forkJoin, of} from 'rxjs';
import {catchError, map} from 'rxjs/operators';

interface OcrLine {
  medicine: string;
  sku: string;
  batch: string;
  qty: number;
  expiry: string;
}

@Component({
  selector: 'app-purchases',
  imports: [RouterLink, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './purchases.component.html',
  styleUrls: ['./purchases.component.scss'],
})
export class Purchases {
  readonly store = inject(PharmacyStore);

  readonly selectedFileName = signal('No file selected');
  readonly ocrExtracted = signal(false);
  readonly ocrLines = signal<OcrLine[]>([
    {
      medicine: 'Napa Extra',
      sku: 'MED-001',
      batch: 'INV-OCR-01',
      qty: 100,
      expiry: '2028-06-01',
    },
    {
      medicine: 'Seclo 20',
      sku: 'MED-014',
      batch: 'INV-OCR-02',
      qty: 60,
      expiry: '2027-12-15',
    },
  ]);

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.selectedFileName.set(file?.name || 'No file selected');
    this.ocrExtracted.set(false);
  }

  simulateExtraction() {
    this.ocrExtracted.set(true);
    this.store.showToast(
      'OCR Extraction Finished',
      'Invoice INV-2026-1048 extracted: 2 lines parsed.',
      'success',
    );
  }

  stageStockReceipt(supplier: string, invoice: string, branch: string) {
    const ops = this.ocrLines().map((line) => {
      const existing = this.store
        .batches()
        .find(
          (b) =>
            b.medicine === line.medicine &&
            b.batch === line.batch &&
            b.branch === branch,
        );

      if (existing) {
        return this.store
          .updateBatch(existing.id, {
            stock: existing.stock + line.qty,
          })
          .pipe(
            map((updated) => !!updated),
            catchError(() => of(false)),
          );
      }

      const base = this.store.batches().find((b) => b.medicine === line.medicine);
      return this.store
        .addBatch({
          medicine: line.medicine,
          generic: base?.generic || '',
          sku: line.sku,
          barcode: base?.barcode || '8901099',
          batch: line.batch,
          branch,
          expiry: line.expiry,
          stock: line.qty,
          reorder: base?.reorder || 25,
          price: base?.price || 5,
          cost: base?.cost || 3,
          category: base?.category || 'General',
          supplier: supplier || 'MedSupply Ltd.',
          emoji: base?.emoji || '💊',
        })
        .pipe(
          map((created) => !!created),
          catchError(() => of(false)),
        );
    });

    if (ops.length === 0) {
      this.store.showToast('Nothing to stage', 'No OCR lines available.', 'warn');
      return;
    }

    forkJoin(ops).subscribe((results) => {
      const addedCount = results.filter(Boolean).length;
      const failed = results.length - addedCount;
      if (addedCount > 0) {
        this.store.showToast(
          'Stock Receipt Staged',
          `Staged ${addedCount} batch line items into ${branch} from invoice ${invoice}.`,
          'success',
        );
      }
      if (failed > 0) {
        this.store.showToast(
          'Partial staging',
          `${failed} line(s) could not be saved.`,
          'warn',
        );
      }
    });
  }
}
