import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import {
  ElectricalReceiptUpdateRequest,
  OperationsService,
  PartReceivedStatus,
  ProcurementComponent,
} from '../operations/operations.service';

interface ElectricalReceiptDraft extends ElectricalReceiptUpdateRequest {
  partReceivingDate: string | null;
}

@Component({
  selector: 'app-electrical-receiving-page',
  imports: [FormsModule],
  templateUrl: './electrical-receiving.page.html',
  styleUrls: ['../operations/operational-components.page.scss', './electrical-workflow-pages.scss'],
})
export class ElectricalReceivingPage {
  private readonly operationsService = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly components = signal<ProcurementComponent[]>([]);
  protected readonly drafts = signal<Record<number, ElectricalReceiptDraft>>({});
  protected readonly savingIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly statuses: Array<{ value: PartReceivedStatus; label: string }> = [
    { value: 'NOT_RECEIVED', label: 'Not received' },
    { value: 'PARTIALLY_RECEIVED', label: 'Partially received' },
    { value: 'RECEIVED', label: 'Received' },
  ];

  constructor() {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.error.set('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadComponents();
  }

  protected updateStatus(partId: number, status: PartReceivedStatus): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [partId]: {
        ...drafts[partId],
        partReceivedStatus: status,
        partReceivingDate: status === 'NOT_RECEIVED' ? null : this.today(),
        storeInwardNumber: status === 'RECEIVED'
          ? drafts[partId]?.storeInwardNumber ?? null
          : null,
      },
    }));
    this.saveStatus(partId);
  }

  protected updateStoreInwardNumber(partId: number, value: string): void {
    this.drafts.update((drafts) => ({
      ...drafts,
      [partId]: {
        ...drafts[partId],
        storeInwardNumber: value || null,
      },
    }));
  }

  protected saveStoreInwardNumber(component: ProcurementComponent): void {
    if (this.drafts()[component.designPartId]?.partReceivedStatus === 'RECEIVED') {
      this.save(component);
    }
  }

  protected isSaving(partId: number): boolean {
    return this.savingIds().has(partId);
  }

  protected save(component: ProcurementComponent): void {
    const request = this.drafts()[component.designPartId];
    if (!request || this.isSaving(component.designPartId)) {
      return;
    }
    this.setSaving(component.designPartId, true);
    this.error.set('');
    this.message.set('');
    this.operationsService.updateElectricalReceipt(this.projectId, component.designPartId, {
      partReceivedStatus: request.partReceivedStatus,
      storeInwardNumber: request.storeInwardNumber,
    }).subscribe({
      next: (updated) => {
        this.components.update((items) => items.map((item) =>
          item.designPartId === updated.designPartId ? updated : item));
        this.drafts.update((drafts) => ({
          ...drafts,
          [updated.designPartId]: {
            partReceivedStatus: updated.partReceivedStatus ?? 'NOT_RECEIVED',
            partReceivingDate: updated.partReceivingDate,
            storeInwardNumber: updated.storeInwardNumber,
          },
        }));
        this.setSaving(component.designPartId, false);
        this.message.set(`Receiving status saved for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.setSaving(component.designPartId, false);
        this.error.set(this.describeError(error));
      },
    });
  }

  private loadComponents(): void {
    this.operationsService.electricalReceivingComponents(this.projectId).subscribe({
      next: (components) => {
        this.components.set(components);
        this.drafts.set(Object.fromEntries(components.map((component) => [
          component.designPartId,
          {
            partReceivedStatus: component.partReceivedStatus ?? 'NOT_RECEIVED',
            partReceivingDate: component.partReceivingDate,
            storeInwardNumber: component.storeInwardNumber,
          },
        ])));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error));
      },
    });
  }

  private saveStatus(partId: number): void {
    const component = this.components().find((item) => item.designPartId === partId);
    if (component) {
      this.save(component);
    }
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

  private today(): string {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have electrical receiving access for this project.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return 'Unable to load or save electrical receiving details.';
  }
}
