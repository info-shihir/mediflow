import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {NavigationEnd, Router, RouterLink, RouterLinkActive} from '@angular/router';
import {filter} from 'rxjs/operators';
import {PharmacyStore} from '../core/state/pharmacy-store';
import {MatIconModule} from '@angular/material/icon';

@Component({

  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './sidebar.component.html',

  styleUrls: ['./sidebar.component.scss'],
})
export class Sidebar {
  readonly store = inject(PharmacyStore);
  private readonly router = inject(Router);
  readonly isOpen = input<boolean>(false);
  readonly closeSidebar = output<void>();
  readonly settingsOpen = signal(false);

  readonly displayName = computed(
    () => this.store.currentProfile().name || this.store.roleConfig().name,
  );

  readonly userEmail = computed(() => {
    const live = this.store.liveProfile();
    if (live?.email) return live.email;
    if (this.store.authUsername()) return this.store.authUsername();
    return this.store.currentProfile().email || 'staff@mediflow.io';
  });

  readonly avatarInitials = computed(
    () => this.store.profileInitials() || this.store.roleConfig().initials || '??',
  );

  readonly roleLabels = computed(() => {
    const roles = this.store.authRoles();
    if (!roles.length) return this.store.roleConfig().label;
    return roles.map((r) => r.replace(/^ROLE_/i, '')).join(', ');
  });

  readonly showSettingsMenu = computed(
    () =>
      this.store.canAccessPage('pharmacy-setting') ||
      this.store.canAccessPage('lookup-setting') ||
      this.store.canAccessPage('branch-setting') ||
      this.store.canAccessPage('settings'),
  );

  constructor() {
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        if (e.urlAfterRedirects.startsWith('/settings')) {
          this.settingsOpen.set(true);
        }
      });
    if (this.router.url.startsWith('/settings')) {
      this.settingsOpen.set(true);
    }
  }

  toggleSettings() {
    this.settingsOpen.update((v) => !v);
  }

  onLogout(event: Event) {
    event.preventDefault();
    this.store.logout().subscribe({
      next: () => {
        this.closeSidebar.emit();
        void this.router.navigateByUrl('/login');
      },
      error: () => {
        this.closeSidebar.emit();
        void this.router.navigateByUrl('/login');
      },
    });
  }

  onNavigate() {
    this.closeSidebar.emit();
  }
}
