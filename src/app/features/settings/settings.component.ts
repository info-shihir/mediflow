import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {MatIconModule} from '@angular/material/icon';

@Component({
  selector: 'app-settings',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss'],
})
export class Settings implements OnInit {
  readonly store = inject(PharmacyStore);
  private readonly fb = inject(FormBuilder);
  readonly saving = signal(false);

  readonly settingsForm = this.fb.group({
    name: [this.store.settings().name, Validators.required],
    phone: [this.store.settings().phone],
    address: [this.store.settings().address],
    currency: [this.store.settings().currency],
    lowStockAlerts: [this.store.settings().lowStockAlerts],
    expiryAlerts: [this.store.settings().expiryAlerts],
    rxVerificationRequired: [this.store.settings().rxVerificationRequired],
  });

  ngOnInit() {
    this.store.loadPharmacySettings().subscribe({
      next: (settings) => {
        if (!settings) return;
        this.settingsForm.patchValue(settings);
      },
    });
  }

  canSave(): boolean {
    return (
      this.store.checkPermission('pharmacy_setting:update') ||
      this.store.hasRole('ADMIN')
    );
  }

  toggle(field: 'lowStockAlerts' | 'expiryAlerts' | 'rxVerificationRequired') {
    const cur = this.settingsForm.get(field)?.value;
    this.settingsForm.patchValue({[field]: !cur});
  }

  save() {
    if (this.settingsForm.invalid || this.saving() || !this.canSave()) return;
    const val = this.settingsForm.value;
    this.saving.set(true);
    this.store
      .saveSettings({
        name: val.name!,
        phone: val.phone || '',
        address: val.address || '',
        currency: val.currency || 'BDT (৳)',
        lowStockAlerts: Boolean(val.lowStockAlerts),
        expiryAlerts: Boolean(val.expiryAlerts),
        rxVerificationRequired: Boolean(val.rxVerificationRequired),
      })
      ?.subscribe({
        next: () => this.saving.set(false),
        error: () => this.saving.set(false),
        complete: () => this.saving.set(false),
      });
  }
}
