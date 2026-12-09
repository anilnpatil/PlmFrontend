import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';

import {
  AssemblyStatus,
  ElectricalAssemblyComponent,
  OperationsService,
} from '../operations/operations.service';
import { Project, ProjectsService } from '../projects/projects.service';
import { ElectricalService } from './electrical.service';

interface ElectricalPartGroup {
  key: string;
  label: string;
  parts: ElectricalAssemblyComponent[];
}

interface ElectricalMainAssemblyGroup {
  id: number;
  number: string;
  name: string;
  partCount: number;
  subAssemblies: ElectricalPartGroup[];
}

@Component({
  selector: 'app-electrical-assembly-page',
  templateUrl: './electrical-assembly.page.html',
  styleUrls: ['../operations/operational-components.page.scss', '../operations/assembly-components.page.scss'],
})
export class ElectricalAssemblyPage {
  private readonly operationsService = inject(OperationsService);
  private readonly electricalService = inject(ElectricalService);
  private readonly projectsService = inject(ProjectsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly project = signal<Project | null>(null);
  protected readonly components = signal<ElectricalAssemblyComponent[]>([]);
  protected readonly savingPartIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly groups = computed(() => this.groupComponents(this.components()));
  protected readonly inProgressCount = computed(() =>
    this.components().filter((component) => component.assemblyStatus === 'IN_PROGRESS').length);
  protected readonly completedCount = computed(() =>
    this.components().filter((component) => component.assemblyStatus === 'COMPLETED').length);

  constructor() {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.error.set('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadComponents();
  }

  protected startAssembly(component: ElectricalAssemblyComponent): void {
    if (component.assemblyStatus !== 'NOT_STARTED' || component.assemblyStartDate) {
      return;
    }
    this.updateProgress(component, 'start');
  }

  protected completeAssembly(component: ElectricalAssemblyComponent): void {
    if (component.assemblyStatus !== 'IN_PROGRESS' || !component.assemblyStartDate
        || component.assemblyCompleteDate) {
      return;
    }
    this.updateProgress(component, 'complete');
  }

  protected isSaving(component: ElectricalAssemblyComponent): boolean {
    return this.savingPartIds().has(component.electricalPartId);
  }

  protected openComponentFile(component: ElectricalAssemblyComponent): void {
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to open this electrical file in a new tab.');
      return;
    }
    popup.opener = null;
    this.error.set('');
    this.message.set('');
    this.electricalService.partFile(this.projectId, component.electricalPartId, false).subscribe({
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

  protected downloadComponentFile(component: ElectricalAssemblyComponent): void {
    this.error.set('');
    this.message.set('');
    this.electricalService.partFile(this.projectId, component.electricalPartId, true).subscribe({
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

  protected sourceLabel(component: ElectricalAssemblyComponent): string {
    switch (component.modeOfPurchase) {
      case 'MANUFACTURE': return 'Electrical manufacturing';
      case 'STOCK': return 'Electrical stock';
      case 'PURCHASE': return 'Electrical purchase';
    }
  }

  protected statusLabel(status: AssemblyStatus): string {
    switch (status) {
      case 'NOT_STARTED': return 'Not started';
      case 'IN_PROGRESS': return 'In progress';
      case 'COMPLETED': return 'Completed';
    }
  }

  private updateProgress(component: ElectricalAssemblyComponent, action: 'start' | 'complete'): void {
    const electricalPartId = component.electricalPartId;
    if (this.isSaving(component)) {
      return;
    }
    this.setSaving(electricalPartId, true);
    this.error.set('');
    this.message.set('');
    const update = action === 'start'
      ? this.operationsService.startElectricalAssemblyComponent(this.projectId, electricalPartId)
      : this.operationsService.completeElectricalAssemblyComponent(this.projectId, electricalPartId);
    update.subscribe({
      next: (updated) => {
        this.components.update((components) => components.map((item) =>
          item.electricalPartId === updated.electricalPartId ? updated : item));
        this.setSaving(electricalPartId, false);
        this.message.set(action === 'start'
          ? `Electrical assembly started for ${updated.partNumber}.`
          : `Electrical assembly completed for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.setSaving(electricalPartId, false);
        this.error.set(this.describeError(error, 'Unable to save electrical assembly progress.'));
      },
    });
  }

  private setSaving(electricalPartId: number, saving: boolean): void {
    const savingPartIds = new Set(this.savingPartIds());
    if (saving) {
      savingPartIds.add(electricalPartId);
    } else {
      savingPartIds.delete(electricalPartId);
    }
    this.savingPartIds.set(savingPartIds);
  }

  private loadComponents(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      components: this.operationsService.electricalAssemblyComponents(this.projectId),
    }).subscribe({
      next: (result) => {
        this.project.set(result.project);
        this.components.set(result.components);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, 'Unable to load electrical assembly components.'));
      },
    });
  }

  private groupComponents(components: ElectricalAssemblyComponent[]): ElectricalMainAssemblyGroup[] {
    const mainGroups = new Map<number, ElectricalMainAssemblyGroup>();
    const partGroups = new Map<string, ElectricalPartGroup>();

    for (const component of components) {
      let mainGroup = mainGroups.get(component.mainAssemblyId);
      if (!mainGroup) {
        mainGroup = {
          id: component.mainAssemblyId,
          number: component.mainAssemblyNumber,
          name: component.mainAssemblyName,
          partCount: 0,
          subAssemblies: [],
        };
        mainGroups.set(component.mainAssemblyId, mainGroup);
      }
      mainGroup.partCount += 1;

      const key = component.subAssemblyId === null
        ? `main-${component.mainAssemblyId}`
        : `sub-${component.subAssemblyId}`;
      let partGroup = partGroups.get(key);
      if (!partGroup) {
        partGroup = {
          key,
          label: component.subAssemblyId === null
            ? 'Main assembly parts'
            : `${component.subAssemblyNumber ?? ''} ${component.subAssemblyName ?? ''}`.trim(),
          parts: [],
        };
        partGroups.set(key, partGroup);
        mainGroup.subAssemblies.push(partGroup);
      }
      partGroup.parts.push(component);
    }
    return [...mainGroups.values()];
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to access or update electrical assembly progress.';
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
