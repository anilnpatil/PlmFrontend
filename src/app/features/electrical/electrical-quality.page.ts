import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import {
  OperationsService,
  ProcurementComponent,
  QualityStatus,
} from '../operations/operations.service';

@Component({
  selector: 'app-electrical-quality-page',
  imports: [FormsModule],
  templateUrl: './electrical-quality.page.html',
  styleUrls: ['../operations/operational-components.page.scss', './electrical-workflow-pages.scss'],
})
export class ElectricalQualityPage {
  private readonly operationsService = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly components = signal<ProcurementComponent[]>([]);
  protected readonly drafts = signal<Record<number, QualityStatus>>({});
  protected readonly savingIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly statuses: Array<{ value: QualityStatus; label: string }> = [
    { value: 'PENDING', label: 'Pending' },
    { value: 'OK', label: 'OK' },
    { value: 'NOT_OK', label: 'Not OK' },
    { value: 'REWORK', label: 'Rework' },
  ];

  constructor() {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.error.set('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadComponents();
  }

  protected updateStatus(partId: number, status: QualityStatus): void {
    this.drafts.update((drafts) => ({ ...drafts, [partId]: status }));
  }

  protected isSaving(partId: number): boolean {
    return this.savingIds().has(partId);
  }

  protected save(component: ProcurementComponent): void {
    const qualityStatus = this.drafts()[component.designPartId];
    if (!qualityStatus || component.partReceivedStatus !== 'RECEIVED' || this.isSaving(component.designPartId)) {
      return;
    }
    this.setSaving(component.designPartId, true);
    this.error.set('');
    this.message.set('');
    this.operationsService.updateElectricalQuality(this.projectId, component.designPartId, { qualityStatus })
      .subscribe({
        next: (updated) => {
          this.components.update((items) => items.map((item) =>
            item.designPartId === updated.designPartId ? updated : item));
          this.setSaving(component.designPartId, false);
          this.message.set(`Quality status saved for ${updated.partNumber}.`);
        },
        error: (error: unknown) => {
          this.setSaving(component.designPartId, false);
          this.error.set(this.describeError(error));
        },
      });
  }

  private loadComponents(): void {
    this.operationsService.electricalQualityComponents(this.projectId).subscribe({
      next: (components) => {
        this.components.set(components);
        this.drafts.set(Object.fromEntries(components.map((component) => [
          component.designPartId,
          component.qualityStatus ?? 'PENDING',
        ])));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error));
      },
    });
  }

  private setSaving(partId: number, saving: boolean): void {
    const ids = new Set(this.savingIds());
    if (saving) {
      ids.add(partId);
    } else {
      ids.delete(partId);
    }
    this.savingIds.set(ids);
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have electrical quality access for this project.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return 'Unable to load or save electrical quality details.';
  }
}
