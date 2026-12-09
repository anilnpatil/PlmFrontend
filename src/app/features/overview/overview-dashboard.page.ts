import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  catchError,
  forkJoin,
  from,
  map,
  mergeMap,
  Observable,
  of,
  toArray,
} from 'rxjs';
import { DesignsService } from '../designs/designs.service';
import { ElectricalPart, ElectricalService } from '../electrical/electrical.service';
import {
  AssemblyComponent,
  ElectricalAssemblyComponent,
  OperationsService,
  ProcurementComponent,
  ProjectStockComponent,
} from '../operations/operations.service';
import { Project, ProjectsService } from '../projects/projects.service';

export type StageProgressState = 'available' | 'empty' | 'restricted' | 'error';

export interface StageProgress {
  id: string;
  label: string;
  state: StageProgressState;
  total: number;
  completed: number;
  pending: number;
  message?: string;
}

export interface ProjectProgress {
  project: Project;
  stages: StageProgress[];
  total: number;
  completed: number;
  pending: number;
  percent: number | null;
  hasUnavailableStages: boolean;
}

export function calculateProjectProgress(project: Project, stages: StageProgress[]): ProjectProgress {
  const availableStages = stages.filter((stage) => stage.state === 'available');
  const total = availableStages.reduce((sum, stage) => sum + stage.total, 0);
  const completed = availableStages.reduce((sum, stage) => sum + stage.completed, 0);

  return {
    project,
    stages,
    total,
    completed,
    pending: total - completed,
    percent: total > 0 ? Math.round((completed / total) * 100) : null,
    hasUnavailableStages: stages.some((stage) => stage.state === 'restricted' || stage.state === 'error'),
  };
}

@Component({
  selector: 'app-overview-dashboard',
  imports: [RouterLink],
  templateUrl: './overview-dashboard.page.html',
  styleUrl: './overview-dashboard.page.scss',
})
export class OverviewDashboardPage {
  private readonly projectsService = inject(ProjectsService);
  private readonly designsService = inject(DesignsService);
  private readonly electricalService = inject(ElectricalService);
  private readonly operationsService = inject(OperationsService);

  protected readonly projects = signal<ProjectProgress[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalProjects = signal(0);
  private readonly pageSize = 6;

  constructor() {
    this.loadPage();
  }

  protected loadPage(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.projectsService.searchProjects({
      page: this.page(),
      size: this.pageSize,
      sortBy: 'createdAt',
      sortDirection: 'DESC',
    }).subscribe({
      next: (result) => {
        this.totalPages.set(result.totalPages);
        this.totalProjects.set(result.totalElements);
        from(result.content).pipe(
          mergeMap((project) => this.loadProjectProgress(project), 3),
          toArray(),
        ).subscribe({
          next: (projects) => {
            this.projects.set(projects);
            this.loading.set(false);
          },
          error: () => {
            this.loadError.set('Unable to load project progress. Please try again.');
            this.loading.set(false);
          },
        });
      },
      error: () => {
        this.loadError.set('Unable to load projects. Please try again.');
        this.loading.set(false);
      },
    });
  }

  protected changePage(page: number): void {
    if (page < 0 || page >= this.totalPages() || page === this.page()) {
      return;
    }
    this.page.set(page);
    this.loadPage();
  }

  protected stagePercent(stage: StageProgress): number {
    return stage.total > 0 ? (stage.completed / stage.total) * 100 : 0;
  }

  private loadProjectProgress(project: Project): Observable<ProjectProgress> {
    const projectId = project.id;
    return forkJoin({
      mechanicalParts: this.loadMechanicalParts(projectId),
      electricalParts: this.loadStage(
        'electrical-parts',
        'Electrical Parts',
        this.electricalService.workspace(projectId).pipe(
          map((workspace) => workspace.assemblies.flatMap((assembly) => [
            ...assembly.parts,
            ...assembly.subAssemblies.flatMap((subAssembly) => subAssembly.parts),
          ])),
        ),
        (part: ElectricalPart) => part.partStatus === 'READY_TO_PURCHASE',
      ),
      mechanicalPurchase: this.loadStage(
        'mechanical-purchase',
        'Mechanical Purchase',
        this.operationsService.purchaseComponents(projectId),
        (part: ProcurementComponent) => part.partReceivedStatus === 'RECEIVED',
      ),
      electricalPurchase: this.loadStage(
        'electrical-purchase',
        'Electrical Purchase',
        this.operationsService.electricalPurchaseComponents(projectId),
        (part: ProcurementComponent) => part.partReceivedStatus === 'RECEIVED',
      ),
      mechanicalManufacturing: this.loadStage(
        'mechanical-manufacturing',
        'Mechanical Manufacturing',
        this.operationsService.manufacturingComponents(projectId),
        (part: ProcurementComponent) => part.partReceivedStatus === 'RECEIVED',
      ),
      electricalManufacturing: this.loadStage(
        'electrical-manufacturing',
        'Electrical Manufacturing',
        this.operationsService.electricalManufacturingComponents(projectId),
        (part: ProcurementComponent) => part.partReceivedStatus === 'RECEIVED',
      ),
      mechanicalStock: this.loadStage(
        'mechanical-stock',
        'Mechanical Stock',
        this.operationsService.projectStockComponents(projectId),
        (part: ProjectStockComponent) => part.availabilityStatus === 'AVAILABLE',
      ),
      electricalStock: this.loadStage(
        'electrical-stock',
        'Electrical Stock',
        this.operationsService.electricalStockComponents(projectId),
        (part: ProjectStockComponent) => part.availabilityStatus === 'AVAILABLE',
      ),
      mechanicalAssembly: this.loadStage(
        'mechanical-assembly',
        'Mechanical Assembly',
        this.operationsService.assemblyComponents(projectId),
        (part: AssemblyComponent) => part.assemblyStatus === 'COMPLETED',
      ),
      electricalAssembly: this.loadStage(
        'electrical-assembly',
        'Electrical Assembly',
        this.operationsService.electricalAssemblyComponents(projectId),
        (part: ElectricalAssemblyComponent) => part.assemblyStatus === 'COMPLETED',
      ),
    }).pipe(
      map((stages) => calculateProjectProgress(project, [
        stages.mechanicalParts,
        stages.electricalParts,
        stages.mechanicalPurchase,
        stages.electricalPurchase,
        stages.mechanicalManufacturing,
        stages.electricalManufacturing,
        stages.mechanicalStock,
        stages.electricalStock,
        stages.mechanicalAssembly,
        stages.electricalAssembly,
      ])),
    );
  }

  private loadMechanicalParts(projectId: number): Observable<StageProgress> {
    return this.designsService.workspace(projectId).pipe(
      map((workspace) => {
        if (!workspace.permissions.canReadParts) {
          return this.unavailableStage('mechanical-parts', 'Mechanical Parts', 'restricted');
        }
        const parts = workspace.mainAssemblies.flatMap((assembly) => [
          ...assembly.parts,
          ...assembly.subAssemblies.flatMap((subAssembly) => subAssembly.parts),
        ]);
        return this.toStageProgress(
          'mechanical-parts',
          'Mechanical Parts',
          parts.length,
          parts.filter((part) => part.partStatus === 'READY_TO_PURCHASE').length,
        );
      }),
      catchError((error: unknown) => of(this.failedStage('mechanical-parts', 'Mechanical Parts', error))),
    );
  }

  private loadStage<T>(
    id: string,
    label: string,
    request: Observable<T[]>,
    isComplete: (item: T) => boolean,
  ): Observable<StageProgress> {
    return request.pipe(
      map((items) => this.toStageProgress(id, label, items.length, items.filter(isComplete).length)),
      catchError((error: unknown) => of(this.failedStage(id, label, error))),
    );
  }

  private toStageProgress(id: string, label: string, total: number, completed: number): StageProgress {
    return {
      id,
      label,
      state: total > 0 ? 'available' : 'empty',
      total,
      completed,
      pending: total - completed,
    };
  }

  private failedStage(id: string, label: string, error: unknown): StageProgress {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return this.unavailableStage(id, label, 'restricted', 'You do not have access to this stage.');
    }
    return this.unavailableStage(id, label, 'error', 'Unable to load this stage.');
  }

  private unavailableStage(
    id: string,
    label: string,
    state: 'restricted' | 'error',
    message?: string,
  ): StageProgress {
    return { id, label, state, total: 0, completed: 0, pending: 0, message };
  }
}
