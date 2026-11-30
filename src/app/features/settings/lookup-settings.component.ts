import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {PharmacyStore} from '../../core/state/pharmacy-store';
import {LookupValueRecord} from '../../core/models/pharmacy.models';

@Component({
  selector: 'app-lookup-settings',
  imports: [FormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lookup-settings.component.html',
  styleUrls: ['./lookup-settings.component.scss'],
})
export class LookupSettings implements OnInit {
  readonly store = inject(PharmacyStore);
  readonly draftByGroup = signal<Record<string, string>>({});

  ngOnInit() {
    this.store.loadLookupGroups().subscribe();
  }

  canEdit(): boolean {
    return this.store.checkPermission('lookup_setting:update');
  }

  draftValue(groupId: string): string {
    return this.draftByGroup()[groupId] ?? '';
  }

  setDraft(groupId: string, value: string) {
    this.draftByGroup.update((m) => ({...m, [groupId]: value}));
  }

  addValue(groupId: string) {
    const value = this.draftValue(groupId);
    if (this.store.addLookupValue(groupId, value)) {
      this.setDraft(groupId, '');
    }
  }

  removeValue(groupId: string, item: LookupValueRecord) {
    this.store.removeLookupValue(groupId, item.id);
  }
}
