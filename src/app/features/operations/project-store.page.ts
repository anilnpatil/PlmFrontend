import { HttpErrorResponse } from '@angular/common/http';
import { Component, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';

import {
  OperationsService,
  PartReceivedStatus,
  PartReceiptUpdateRequest,
  ProcurementComponent,
  QualityStatus,
} from './operations.service';

interface ProjectReceiptDraft extends PartReceiptUpdateRequest {
  partReceivingDate: string | null;
}

@Directive()
abstract class ProjectProcurementFollowUpPage implements OnInit {
  protected readonly operationsService = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly components = signal<ProcurementComponent[]>([]);
  protected readonly receiptDrafts = signal<Record<number, ProjectReceiptDraft>>({});
  protected readonly qualityDrafts = signal<Record<number, QualityStatus>>({});
  protected readonly savingIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly message = signal('');

  protected readonly receiptStatuses: Array<{ value: PartReceivedStatus; label: string }> = [
    { value: 'NOT_RECEIVED', label: 'Not received' },
    { value: 'PARTIALLY_RECEIVED', label: 'Partially received' },
    { value: 'RECEIVED', label: 'Received' },
  ];
  protected readonly qualityStatuses: Array<{ value: QualityStatus; label: string }> = [
    { value: 'PENDING', label: 'Pending' },
    { value: 'OK', label: 'OK' },
    { value: 'NOT_OK', label: 'Not OK' },
    { value: 'REWORK', label: 'Rework' },
  ];

  ngOnInit(): void {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.error.set('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadComponents();
  }

  protected isSaving(partId: number): boolean {
    return this.savingIds().has(partId);
  }

  protected flowLabel(component: ProcurementComponent): string {
    return component.modeOfPurchase === 'MANUFACTURE' ? 'Sourcing' : 'Mechanical Purchase';
  }

  protected updateReceiptStatus(partId: number, status: PartReceivedStatus): void {
    this.receiptDrafts.update((drafts) => {
      return {
        ...drafts,
        [partId]: {
          ...drafts[partId],
          partReceivedStatus: status,
          partReceivingDate: status === 'NOT_RECEIVED'
            ? null
            : this.today(),
          storeInwardNumber: status === 'RECEIVED'
            ? drafts[partId]?.storeInwardNumber ?? null
            : null,
        },
      };
    });
  }

  protected updateStoreInwardNumber(partId: number, value: string): void {
    this.receiptDrafts.update((drafts) => ({
      ...drafts,
      [partId]: {
        ...drafts[partId],
        storeInwardNumber: value || null,
      },
    }));
  }

  protected saveStoreInwardNumber(component: ProcurementComponent): void {
    if (this.receiptDrafts()[component.designPartId]?.partReceivedStatus === 'RECEIVED') {
      this.saveReceipt(component);
    }
  }

  protected saveReceipt(component: ProcurementComponent): void {
    const request = this.receiptDrafts()[component.designPartId];
    if (!request || this.isSaving(component.designPartId)) {
      return;
    }
    this.setSaving(component.designPartId, true);
    this.clearNotices();
    this.operationsService.updateProjectReceipt(this.projectId, component.designPartId, {
      partReceivedStatus: request.partReceivedStatus,
      storeInwardNumber: request.storeInwardNumber,
    }).subscribe({
      next: (updated) => {
        this.components.update((items) => items.map((item) =>
          item.designPartId === updated.designPartId ? updated : item));
        this.receiptDrafts.update((drafts) => ({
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
        this.error.set(this.describeError(error, 'Unable to save the receiving status.'));
      },
    });
  }

  protected updateQualityStatus(partId: number, status: QualityStatus): void {
    this.qualityDrafts.update((drafts) => ({ ...drafts, [partId]: status }));
  }

  protected saveQuality(component: ProcurementComponent): void {
    const qualityStatus = this.qualityDrafts()[component.designPartId];
    if (!qualityStatus || this.isSaving(component.designPartId)) {
      return;
    }
    this.setSaving(component.designPartId, true);
    this.clearNotices();
    this.operationsService.updateProjectQuality(this.projectId, component.designPartId, { qualityStatus })
      .subscribe({
        next: (updated) => {
          this.components.update((items) => items.map((item) =>
            item.designPartId === updated.designPartId ? updated : item));
          this.setSaving(component.designPartId, false);
          this.message.set(`Quality status saved for ${updated.partNumber}.`);
        },
        error: (error: unknown) => {
          this.setSaving(component.designPartId, false);
          this.error.set(this.describeError(error, 'Unable to save the quality status.'));
        },
      });
  }

  protected abstract loadComponents(): void;

  protected loadStoreComponents(): void {
    this.loading.set(true);
    this.operationsService.projectReceivingComponents(this.projectId).subscribe({
      next: (components) => {
        this.components.set(components);
        this.receiptDrafts.set(Object.fromEntries(components.map((component) => [
          component.designPartId,
          {
            partReceivedStatus: component.partReceivedStatus ?? 'NOT_RECEIVED',
            partReceivingDate: component.partReceivingDate,
            storeInwardNumber: component.storeInwardNumber,
          },
        ])));
        this.loading.set(false);
      },
      error: (error: unknown) => this.failLoad(error, 'Unable to load receiving items.'),
    });
  }

  protected loadQualityComponents(): void {
    this.loading.set(true);
    this.operationsService.projectQualityComponents(this.projectId).subscribe({
      next: (components) => {
        this.components.set(components);
        this.qualityDrafts.set(Object.fromEntries(components.map((component) => [
          component.designPartId,
          component.qualityStatus ?? 'PENDING',
        ])));
        this.loading.set(false);
      },
      error: (error: unknown) => this.failLoad(error, 'Unable to load quality review items.'),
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

  private failLoad(error: unknown, fallback: string): void {
    this.loading.set(false);
    this.error.set(this.describeError(error, fallback));
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to access this project workflow.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'The selected project or component could not be found.';
    }
    return fallback;
  }

  private today(): string {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  private clearNotices(): void {
    this.error.set('');
    this.message.set('');
  }
}

type QualityWorkflowFilter = 'ALL' | 'PURCHASE' | 'SOURCING';
type QualityStatusFilter = 'ALL' | QualityStatus;

@Component({
  selector: 'app-project-store-page',
  imports: [FormsModule],
  templateUrl: './project-store.page.html',
  styleUrls: ['./operational-components.page.scss', '../electrical/electrical-workflow-pages.scss'],
})
export class ProjectStorePage extends ProjectProcurementFollowUpPage {
  protected override loadComponents(): void {
    this.loadStoreComponents();
  }
}

@Component({
  selector: 'app-project-quality-page',
  imports: [FormsModule],
  templateUrl: './project-quality.page.html',
  styleUrls: ['./operational-components.page.scss', '../electrical/electrical-workflow-pages.scss'],
})
export class ProjectQualityPage extends ProjectProcurementFollowUpPage {
  protected readonly searchFilter = signal('');
  protected readonly makeFilter = signal('');
  protected readonly workflowFilter = signal<QualityWorkflowFilter>('ALL');
  protected readonly statusFilter = signal<QualityStatusFilter>('ALL');
  protected readonly visibleComponents = computed(() => {
    const search = this.searchFilter().trim().toLowerCase();
    const make = this.makeFilter().trim().toLowerCase();
    const workflow = this.workflowFilter();
    const status = this.statusFilter();
    return this.components().filter((component) => {
      const part = `${component.partNumber} ${component.partName}`.toLowerCase();
      const componentWorkflow = component.modeOfPurchase === 'MANUFACTURE' ? 'SOURCING' : 'PURCHASE';
      const qualityStatus = this.qualityDrafts()[component.designPartId]
        ?? component.qualityStatus
        ?? 'PENDING';
      return part.includes(search)
        && (make === '' || (component.make ?? '').toLowerCase().includes(make))
        && (workflow === 'ALL' || componentWorkflow === workflow)
        && (status === 'ALL' || qualityStatus === status);
    });
  });

  protected clearFilters(): void {
    this.searchFilter.set('');
    this.makeFilter.set('');
    this.workflowFilter.set('ALL');
    this.statusFilter.set('ALL');
  }

  protected override loadComponents(): void {
    this.loadQualityComponents();
  }
}
