import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';

import { ElectricalService } from './electrical.service';
import { AvailabilityStatus, OperationsService, ProjectStockComponent } from '../operations/operations.service';
import { Project, ProjectsService } from '../projects/projects.service';

@Component({
  selector: 'app-electrical-stock-page',
  imports: [FormsModule],
  templateUrl: './electrical-stock.page.html',
  styleUrl: '../operations/operational-components.page.scss',
})
export class ElectricalStockPage {
  private readonly electricalService = inject(ElectricalService);
  private readonly operationsService = inject(OperationsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly project = signal<Project | null>(null);
  protected readonly components = signal<ProjectStockComponent[]>([]);
  protected readonly selectedPartId = signal<number | null>(null);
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

  protected startEditing(component: ProjectStockComponent): void {
    this.selectedPartId.set(component.designPartId);
    this.totalWeightKg = component.totalWeightKg;
    this.availabilityStatus = component.availabilityStatus;
    this.error.set('');
    this.message.set('');
  }

  protected cancelEditing(): void {
    this.selectedPartId.set(null);
  }

  protected saveStock(): void {
    const electricalPartId = this.selectedPartId();
    if (electricalPartId === null || this.saving()) {
      return;
    }
    if (this.totalWeightKg === null || !Number.isFinite(this.totalWeightKg) || this.totalWeightKg < 0) {
      this.error.set('Enter a valid total stock weight in kilograms.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.operationsService.updateElectricalStock(this.projectId, electricalPartId, {
      totalWeightKg: this.totalWeightKg,
      availabilityStatus: this.availabilityStatus,
    }).subscribe({
      next: (updated) => {
        this.components.update((components) => components.map((component) =>
          component.designPartId === updated.designPartId ? updated : component));
        this.saving.set(false);
        this.selectedPartId.set(null);
        this.message.set(`Electrical stock saved for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(error, 'Unable to save the electrical stock item.'));
      },
    });
  }

  protected openComponentFile(component: ProjectStockComponent): void {
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to open this electrical file in a new tab.');
      return;
    }
    popup.opener = null;
    this.error.set('');
    this.message.set('');
    this.electricalService.partFile(this.projectId, component.designPartId, false).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        popup.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => {
        popup.close();
        this.error.set(this.describeError(error, 'Unable to open the electrical file.'));
      },
    });
  }

  protected downloadComponentFile(component: ProjectStockComponent): void {
    this.error.set('');
    this.message.set('');
    this.electricalService.partFile(this.projectId, component.designPartId, true).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = component.filePath?.split(/[\\/]/).pop() || component.partNumber;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => this.error.set(this.describeError(error, 'Unable to download the electrical file.')),
    });
  }

  private loadComponents(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      components: this.operationsService.electricalStockComponents(this.projectId),
    }).subscribe({
      next: (result) => {
        this.project.set(result.project);
        this.components.set(result.components);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, 'Unable to load electrical stock.'));
      },
    });
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to access electrical stock.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'The selected project, component, or electrical file could not be found.';
    }
    return fallback;
  }
}
