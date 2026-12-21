import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, map, Observable, of, catchError } from 'rxjs';

import {
  OperationsService,
  PartReceivedStatus,
  ProcurementComponent,
} from '../operations/operations.service';

type ReceivingDiscipline = 'MECHANICAL' | 'ELECTRICAL';
type ReceivingFilter = 'ALL' | ReceivingDiscipline;
type ReceivingWorkflowFilter = 'ALL' | 'PURCHASE' | 'SOURCING';

interface ReceivingRow {
  key: string;
  discipline: ReceivingDiscipline;
  component: ProcurementComponent;
}

interface ReceiptDraft {
  partReceivedStatus: PartReceivedStatus;
  partReceivingDate: string | null;
  storeInwardNumber: string | null;
}

type QueryResult =
  | { components: ProcurementComponent[]; error: null }
  | { components: null; error: unknown };

function captureQueryResult(request: Observable<ProcurementComponent[]>): Observable<QueryResult> {
  return request.pipe(
    map((components): QueryResult => ({ components, error: null })),
    catchError((error: unknown) => of({ components: null, error })),
  );
}

@Component({
  selector: 'app-project-receiving-page',
  imports: [FormsModule],
  templateUrl: './project-receiving.page.html',
  styleUrls: ['../operations/operational-components.page.scss', '../electrical/electrical-workflow-pages.scss'],
})
export class ProjectReceivingPage {
  private readonly operationsService = inject(OperationsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly components = signal<ReceivingRow[]>([]);
  protected readonly visibleComponents = computed(() => {
    const search = this.searchFilter().trim().toLowerCase();
    const discipline = this.disciplineFilter();
    const status = this.statusFilter();
    const workflow = this.workflowFilter();
    return this.components().filter((row) => {
      const part = `${row.component.partNumber} ${row.component.partName}`.toLowerCase();
      const rowStatus = this.receiptDrafts()[row.key]?.partReceivedStatus
        ?? row.component.partReceivedStatus
        ?? 'NOT_RECEIVED';
      const rowWorkflow = row.component.modeOfPurchase === 'MANUFACTURE' ? 'SOURCING' : 'PURCHASE';
      return part.includes(search)
        && (discipline === 'ALL' || row.discipline === discipline)
        && (!status || rowStatus === status)
        && (workflow === 'ALL' || rowWorkflow === workflow);
    });
  });
  protected readonly receiptDrafts = signal<Record<string, ReceiptDraft>>({});
  protected readonly savingKeys = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly disciplineFilter = signal<ReceivingFilter>('ALL');
  protected readonly searchFilter = signal('');
  protected readonly statusFilter = signal<PartReceivedStatus | ''>('');
  protected readonly workflowFilter = signal<ReceivingWorkflowFilter>('ALL');
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly actionError = signal('');
  protected readonly message = signal('');
  protected readonly receiptStatuses: Array<{ value: PartReceivedStatus; label: string }> = [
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

  protected flowLabel(row: ReceivingRow): string {
    const workflow = row.component.modeOfPurchase === 'MANUFACTURE' ? 'Sourcing' : 'Purchase';
    const discipline = row.discipline === 'ELECTRICAL' ? 'Electrical' : 'Mechanical';
    return `${discipline} ${workflow}`;
  }

  protected clearFilters(): void {
    this.searchFilter.set('');
    this.disciplineFilter.set('ALL');
    this.statusFilter.set('');
    this.workflowFilter.set('ALL');
  }

  protected updateReceiptStatus(row: ReceivingRow, status: PartReceivedStatus): void {
    this.receiptDrafts.update((drafts) => ({
      ...drafts,
      [row.key]: {
        ...drafts[row.key],
        partReceivedStatus: status,
        partReceivingDate: status === 'NOT_RECEIVED' ? null : this.today(),
        storeInwardNumber: status === 'RECEIVED'
          ? drafts[row.key]?.storeInwardNumber ?? null
          : null,
      },
    }));
    this.saveReceipt(row);
  }

  protected updateStoreInwardNumber(row: ReceivingRow, value: string): void {
    this.receiptDrafts.update((drafts) => ({
      ...drafts,
      [row.key]: {
        ...drafts[row.key],
        storeInwardNumber: value || null,
      },
    }));
  }

  protected saveStoreInwardNumber(row: ReceivingRow): void {
    if (this.receiptDrafts()[row.key]?.partReceivedStatus === 'RECEIVED') {
      this.saveReceipt(row);
    }
  }

  protected isSaving(row: ReceivingRow): boolean {
    return this.savingKeys().has(row.key);
  }

  protected saveReceipt(row: ReceivingRow): void {
    const request = this.receiptDrafts()[row.key];
    if (!request || this.isSaving(row)) {
      return;
    }
    this.setSaving(row.key, true);
    this.actionError.set('');
    this.message.set('');

    const update = row.discipline === 'ELECTRICAL'
      ? this.operationsService.updateElectricalReceipt(
        this.projectId, row.component.designPartId,
        { partReceivedStatus: request.partReceivedStatus, storeInwardNumber: request.storeInwardNumber })
      : this.operationsService.updateProjectReceipt(
        this.projectId, row.component.designPartId,
        { partReceivedStatus: request.partReceivedStatus, storeInwardNumber: request.storeInwardNumber });

    update.subscribe({
      next: (updated) => {
        this.components.update((rows) => rows.map((item) =>
          item.key === row.key ? { ...item, component: updated } : item));
        this.receiptDrafts.update((drafts) => ({
          ...drafts,
          [row.key]: {
            partReceivedStatus: updated.partReceivedStatus ?? 'NOT_RECEIVED',
            partReceivingDate: updated.partReceivingDate,
            storeInwardNumber: updated.storeInwardNumber,
          },
        }));
        this.setSaving(row.key, false);
        this.message.set(`Receiving status saved for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.setSaving(row.key, false);
        this.actionError.set(this.describeError(error, row.discipline));
      },
    });
  }

  private loadComponents(): void {
    forkJoin({
      mechanical: captureQueryResult(this.operationsService.projectReceivingComponents(this.projectId)),
      electrical: captureQueryResult(this.operationsService.electricalReceivingComponents(this.projectId)),
    }).subscribe({
      next: ({ mechanical, electrical }) => {
        const rows: ReceivingRow[] = [
          ...(mechanical.components ?? []).map((component) => this.toReceivingRow('MECHANICAL', component)),
          ...(electrical.components ?? []).map((component) => this.toReceivingRow('ELECTRICAL', component)),
        ];
        this.components.set(rows);
        this.receiptDrafts.set(Object.fromEntries(rows.map(({ key, component }) => [
          key,
          {
            partReceivedStatus: component.partReceivedStatus ?? 'NOT_RECEIVED',
            partReceivingDate: component.partReceivingDate,
            storeInwardNumber: component.storeInwardNumber,
          },
        ])));
        this.error.set([
          mechanical.error === null ? '' : this.describeError(mechanical.error, 'MECHANICAL'),
          electrical.error === null ? '' : this.describeError(electrical.error, 'ELECTRICAL'),
        ].filter(Boolean).join(' '));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, 'MECHANICAL and Electrical'));
      },
    });
  }

  private toReceivingRow(discipline: ReceivingDiscipline, component: ProcurementComponent): ReceivingRow {
    return {
      key: `${discipline}:${component.designPartId}`,
      discipline,
      component,
    };
  }

  private setSaving(key: string, saving: boolean): void {
    const keys = new Set(this.savingKeys());
    if (saving) {
      keys.add(key);
    } else {
      keys.delete(key);
    }
    this.savingKeys.set(keys);
  }

  private describeError(error: unknown, discipline: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return `You do not have permission to access ${discipline.toLowerCase()} receiving.`;
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'The selected project or component could not be found.';
    }
    return `Unable to load or save ${discipline.toLowerCase()} receiving details.`;
  }

  private today(): string {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
