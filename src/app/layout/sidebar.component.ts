import {ChangeDetectionStrategy, Component, computed, inject, input, output} from '@angular/core';
import {Router, RouterLink, RouterLinkActive} from '@angular/router';
import {PharmacyStore} from '../core/state/pharmacy-store';
import {UserRole} from '../core/models/pharmacy.models';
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

  onRoleChange(event: Event) {
    const val = (event.target as HTMLSelectElement).value as UserRole;
    this.store.setRole(val);
    if (!this.store.canAccessPage(this.router.url.replace('/', ''))) {
      this.router.navigate(['/dashboard']);
    }
  }

  onNavigate() {
    this.closeSidebar.emit();
  }
}
