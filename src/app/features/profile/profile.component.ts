import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {RouterLink} from '@angular/router';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {MatIconModule} from '@angular/material/icon';

type ProfileTab = 'details' | 'security' | 'permissions' | 'activity';

@Component({
  selector: 'app-profile',
  imports: [RouterLink, ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.component.html',
})
export class Profile implements OnInit {
  readonly store = inject(PharmacyStore);
  private readonly fb = inject(FormBuilder);

  readonly activeTab = signal<ProfileTab>('details');
  readonly showPin = signal(false);
  readonly newPinInput = signal('');
  readonly saving = signal(false);
  readonly changingPassword = signal(false);

  readonly profile = computed(() => this.store.currentProfile());
  readonly initials = computed(
    () => this.store.profileInitials() || this.profile().initials || '??',
  );
  readonly livePermissions = computed(() => {
    const live = this.store.liveProfile();
    if (live?.permissions?.length) return [...live.permissions].sort();
    return [...this.store.authPermissions()].sort();
  });
  readonly liveRoles = computed(() => {
    const live = this.store.liveProfile();
    if (live?.roles?.length) return live.roles;
    return this.store.authRoles();
  });
  readonly staffAuditEntries = computed(() =>
    this.store.profileActivity().map((item) => ({
      time: item.occurredAt
        ? new Date(item.occurredAt).toLocaleString()
        : '—',
      event: item.type,
      entity: item.principal,
      details: [item.detail, item.ip ? `IP ${item.ip}` : null]
        .filter(Boolean)
        .join(' · '),
    })),
  );

  readonly profileForm = this.fb.group({
    name: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    licenseNumber: [{value: '', disabled: true}],
    designation: [''],
    department: [''],
    branch: ['', Validators.required],
    shift: [''],
    bio: [''],
  });

  readonly passwordForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(12)]],
    confirmPassword: ['', Validators.required],
  });

  private lastSeedKey = '';

  constructor() {
    effect(() => {
      const live = this.store.liveProfile();
      const p = this.profile();
      const key = live
        ? `${live.username}|${live.fullName}|${live.avatarBg}|${live.pin}|${live.twoFactorEnabled}`
        : `fallback|${p.name}|${p.email}`;
      if (!p || key === this.lastSeedKey || this.profileForm.dirty) return;
      this.profileForm.reset({
        name: p.name,
        email: p.email,
        phone: p.phone,
        licenseNumber: p.licenseNumber,
        designation: p.designation || '',
        department: p.department || '',
        branch: p.branch || 'Dhanmondi (HQ)',
        shift: p.shift || '',
        bio: p.bio || '',
      });
      this.lastSeedKey = key;
    });
  }

  ngOnInit() {
    this.store.loadLiveProfile();
    this.store.loadProfileActivity();
  }

  saveProfile() {
    if (this.profileForm.invalid) return;
    const val = this.profileForm.getRawValue();
    this.saving.set(true);
    this.store.saveLiveProfile({
      fullName: val.name!,
      email: val.email!,
      phone: val.phone || null,
      designation: val.designation || undefined,
      department: val.department || null,
      branch: val.branch!,
      shift: val.shift || null,
      notes: val.bio || null,
    });
    this.profileForm.markAsPristine();
    this.saving.set(false);
  }

  cycleAvatarColor() {
    const colors = [
      '#D6F599',
      '#9DE8D7',
      '#FED7AA',
      '#BBF7D0',
      '#B4B8FB',
      '#FDE68A',
      '#FCD385',
    ];
    const current = this.profile().avatarBg;
    const next = colors[(colors.indexOf(current) + 1) % colors.length];
    this.store.saveLiveProfile({avatarBg: next});
  }

  updatePin() {
    const pin = this.newPinInput().trim();
    if (pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      this.store.showToast(
        'Invalid PIN',
        'Please enter a valid 4-digit numeric PIN.',
        'warn',
      );
      return;
    }
    this.store.saveLiveProfile({pin});
    this.newPinInput.set('');
  }

  toggle2FA() {
    this.store.saveLiveProfile({
      twoFactorEnabled: !this.profile().twoFactorEnabled,
    });
  }

  changePassword() {
    if (this.passwordForm.invalid) return;
    const {currentPassword, newPassword, confirmPassword} =
      this.passwordForm.getRawValue();
    if (newPassword !== confirmPassword) {
      this.store.showToast(
        'Password mismatch',
        'New password and confirmation do not match.',
        'warn',
      );
      return;
    }
    this.changingPassword.set(true);
    this.store.changePassword(currentPassword!, newPassword!);
    this.passwordForm.reset();
    this.changingPassword.set(false);
  }
}
