import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';

import { DesignsService } from '../designs/designs.service';
import { ElectricalService } from '../electrical/electrical.service';
import {
  AvailabilityStatus,
  OperationsService,
  ProjectStockComponent,
} from './operations.service';

type StockDiscipline = 'MECHANICAL' | 'ELECTRICAL';
type StockDisciplineFilter = 'ALL' | StockDiscipline;

interface StockRow {
  key: string;
  discipline: StockDiscipline;
  component: ProjectStockComponent;
}

@Component({
  selector: 'app-project-stock-page',
  imports: [FormsModule],
  templateUrl: './project-stock.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ProjectStockPage {
  private readonly operationsService = inject(OperationsService);
  private readonly designsService = inject(DesignsService);
  private readonly electricalService = inject(ElectricalService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly components = signal<StockRow[]>([]);
  protected readonly visibleComponents = computed(() => {
    const search = this.searchFilter().trim().toLowerCase();
    const discipline = this.disciplineFilter();
    return this.components().filter((row) => {
      const part = `${row.component.partNumber} ${row.component.partName}`.toLowerCase();
      return part.includes(search) && (discipline === 'ALL' || row.discipline === discipline);
    });
  });
  protected readonly selectedRow = signal<StockRow | null>(null);
  protected readonly disciplineFilter = signal<StockDisciplineFilter>('ALL');
  protected readonly searchFilter = signal('');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected totalWeightKg: number | null = null;
  protected availabilityStatus: AvailabilityStatus = 'AVAILABLE';
  protected readonly availabilityStatuses: Array<{ value: AvailabilityStatus; label: string }> = [
    { value: 'AVAILABLE', label: 'Available' },
    { value: 'UNAVAILABLE', label: 'Unavailable' },
  ];

  constructor() {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.error.set('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadComponents();
  }

  protected startEditing(row: StockRow): void {
    this.selectedRow.set(row);
    this.totalWeightKg = row.component.totalWeightKg;
    this.availabilityStatus = row.component.availabilityStatus;
    this.error.set('');
    this.message.set('');
  }

  protected cancelEditing(): void {
    this.selectedRow.set(null);
  }

  protected clearFilters(): void {
    this.searchFilter.set('');
    this.disciplineFilter.set('ALL');
  }

  protected openComponentFile(row: StockRow): void {
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to open this part file in a new tab.');
      return;
    }
    popup.opener = null;
    this.error.set('');
    this.message.set('');
    const file = row.discipline === 'ELECTRICAL'
      ? this.electricalService.partFile(this.projectId, row.component.designPartId, false)
      : this.designsService.partFile(this.projectId, row.component.designPartId, false);
    file.subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        popup.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => {
        popup.close();
        this.showFileError(error, row.discipline);
      },
    });
  }

  protected downloadComponentFile(row: StockRow): void {
    this.error.set('');
    this.message.set('');
    const file = row.discipline === 'ELECTRICAL'
      ? this.electricalService.partFile(this.projectId, row.component.designPartId, true)
      : this.designsService.partFile(this.projectId, row.component.designPartId, true);
    file.subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = row.component.filePath?.split(/[\\/]/).pop() || row.component.partNumber;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => this.showFileError(error, row.discipline),
    });
  }

  protected saveStock(): void {
    const row = this.selectedRow();
    if (row === null || this.saving()) {
      return;
    }
    if (this.totalWeightKg === null || !Number.isFinite(this.totalWeightKg) || this.totalWeightKg < 0) {
      this.error.set('Enter a valid total stock weight in kilograms.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    const update = row.discipline === 'ELECTRICAL'
      ? this.operationsService.updateElectricalStock(this.projectId, row.component.designPartId, {
        totalWeightKg: this.totalWeightKg,
        availabilityStatus: this.availabilityStatus,
      })
      : this.operationsService.updateProjectStock(this.projectId, row.component.designPartId, {
        totalWeightKg: this.totalWeightKg,
        availabilityStatus: this.availabilityStatus,
      });
    update.subscribe({
      next: (updated) => {
        this.components.update((components) => components.map((item) =>
          item.key === row.key ? { ...item, component: updated } : item));
        this.saving.set(false);
        this.selectedRow.set(null);
        this.message.set(`Project stock saved for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(error, 'Unable to save the project stock item.'));
      },
    });
  }

  private loadComponents(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      mechanical: this.operationsService.projectStockComponents(this.projectId),
      electrical: this.operationsService.electricalStockComponents(this.projectId),
    }).subscribe({
      next: ({ mechanical, electrical }) => {
        this.components.set([
          ...mechanical.map((component) => this.toStockRow('MECHANICAL', component)),
          ...electrical.map((component) => this.toStockRow('ELECTRICAL', component)),
        ]);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, 'Unable to load project stock.'));
      },
    });
  }

  private toStockRow(discipline: StockDiscipline, component: ProjectStockComponent): StockRow {
    return {
      key: `${discipline}:${component.designPartId}`,
      discipline,
      component,
    };
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to access Project Stock.';
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'The selected project or component could not be found.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return fallback;
  }

  private showFileError(error: unknown, discipline: StockDiscipline): void {
    const fallback = `Unable to access the ${discipline.toLowerCase()} part file. `
      + 'Check that the file exists and the application server can read it.';
    if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set('You need Project Stock read access to open or download this part file.');
      return;
    }
    if (error instanceof HttpErrorResponse && error.error instanceof Blob) {
      void error.error.text().then((body) => {
        try {
          const problem: unknown = JSON.parse(body);
          if (typeof problem === 'object' && problem !== null
            && 'detail' in problem && typeof problem.detail === 'string') {
            this.error.set(problem.detail);
            return;
          }
        } catch {
          this.error.set(fallback);
          return;
        }
        this.error.set(fallback);
      });
      return;
    }
    this.error.set(this.describeError(error, fallback));
  }
}
