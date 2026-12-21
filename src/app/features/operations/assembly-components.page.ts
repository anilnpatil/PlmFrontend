import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';

import { DesignsService } from '../designs/designs.service';
import { Project, ProjectsService } from '../projects/projects.service';
import {
  AssemblyComponent,
  AssemblyStatus,
  OperationsService,
} from './operations.service';

interface AssemblyPartGroup {
  key: string;
  label: string;
  parts: AssemblyComponent[];
}

interface MainAssemblyGroup {
  id: number;
  number: string;
  name: string;
  partCount: number;
  subAssemblies: AssemblyPartGroup[];
}

@Component({
  selector: 'app-assembly-components-page',
  templateUrl: './assembly-components.page.html',
  styleUrls: ['./operational-components.page.scss', './assembly-components.page.scss'],
})
export class AssemblyComponentsPage {
  private readonly operationsService = inject(OperationsService);
  private readonly designsService = inject(DesignsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly project = signal<Project | null>(null);
  protected readonly components = signal<AssemblyComponent[]>([]);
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

  protected startAssembly(component: AssemblyComponent): void {
    if (component.assemblyStatus !== 'NOT_STARTED' || component.assemblyStartDate) {
      return;
    }
    this.updateProgress(component, 'start');
  }

  protected completeAssembly(component: AssemblyComponent): void {
    if (component.assemblyStatus !== 'IN_PROGRESS' || !component.assemblyStartDate
        || component.assemblyCompleteDate) {
      return;
    }
    this.updateProgress(component, 'complete');
  }

  protected isSaving(component: AssemblyComponent): boolean {
    return this.savingPartIds().has(component.designPartId);
  }

  protected openComponentFile(component: AssemblyComponent): void {
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to open this design file in a new tab.');
      return;
    }
    popup.opener = null;
    this.error.set('');
    this.message.set('');
    this.designsService.partFile(this.projectId, component.designPartId, false).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        popup.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => {
        popup.close();
        this.showFileError(error);
      },
    });
  }

  protected downloadComponentFile(component: AssemblyComponent): void {
    this.error.set('');
    this.message.set('');
    this.designsService.partFile(this.projectId, component.designPartId, true).subscribe({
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
      error: (error: unknown) => this.showFileError(error),
    });
  }

  private updateProgress(component: AssemblyComponent, action: 'start' | 'complete'): void {
    const designPartId = component.designPartId;
    if (this.isSaving(component)) {
      return;
    }
    this.setSaving(designPartId, true);
    this.error.set('');
    this.message.set('');
    const update = action === 'start'
      ? this.operationsService.startAssemblyComponent(this.projectId, designPartId)
      : this.operationsService.completeAssemblyComponent(this.projectId, designPartId);
    update.subscribe({
      next: (updated) => {
        this.components.update((components) => components.map((component) =>
          component.designPartId === updated.designPartId ? updated : component));
        this.setSaving(designPartId, false);
        this.message.set(action === 'start'
          ? `Assembly started for ${updated.partNumber}.`
          : `Assembly completed for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.setSaving(designPartId, false);
        this.error.set(this.describeError(error, 'Unable to save assembly progress.'));
      },
    });
  }

  protected sourceLabel(component: AssemblyComponent): string {
    switch (component.modeOfPurchase) {
      case 'MANUFACTURE':
        return 'Mechanical Sourcing';
      case 'STOCK':
        return 'Project stock';
      case 'PURCHASE':
      case null:
        return 'Purchase';
    }
  }

  protected statusLabel(status: AssemblyStatus): string {
    switch (status) {
      case 'NOT_STARTED':
        return 'Not started';
      case 'IN_PROGRESS':
        return 'In progress';
      case 'COMPLETED':
        return 'Completed';
    }
  }

  private setSaving(designPartId: number, saving: boolean): void {
    const savingPartIds = new Set(this.savingPartIds());
    if (saving) {
      savingPartIds.add(designPartId);
    } else {
      savingPartIds.delete(designPartId);
    }
    this.savingPartIds.set(savingPartIds);
  }

  private loadComponents(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      components: this.operationsService.assemblyComponents(this.projectId),
    }).subscribe({
      next: (result) => {
        this.project.set(result.project);
        this.components.set(result.components);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, 'Unable to load assembly components.'));
      },
    });
  }

  private groupComponents(components: AssemblyComponent[]): MainAssemblyGroup[] {
    const mainGroups = new Map<number, MainAssemblyGroup>();
    const partGroups = new Map<string, AssemblyPartGroup>();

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
      return 'You do not have permission to access or update assembly progress.';
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'The selected project or assembly component could not be found.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return fallback;
  }

  private showFileError(error: unknown): void {
    const fallback =
      'Unable to access the server file. Check that the file exists and the application server can read it.';
    if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set('You do not have permission to open or download design files for this project.');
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
