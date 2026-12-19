import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import {
  ControlsStage,
  ControlsStageRecord,
  ControlsStageStatus,
  OperationsService,
} from '../operations/operations.service';
import { Project, ProjectsService } from '../projects/projects.service';

interface ControlsStageView {
  key: ControlsStage;
  label: string;
}

@Component({
  selector: 'app-controls-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './controls.component.html',
  styleUrl: './controls.component.scss',
})
export class ControlsPage implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly operationsService = inject(OperationsService);
  private readonly projectsService = inject(ProjectsService);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly project = signal<Project | null>(null);
  protected readonly stages = signal<ControlsStageRecord[]>([]);
  protected readonly savingStages = signal<ReadonlySet<ControlsStage>>(new Set<ControlsStage>());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly message = signal('');
  private messageTimer: ReturnType<typeof window.setTimeout> | null = null;

  protected readonly stageViews: ControlsStageView[] = [
    { key: 'PRE_PROGRAMMING', label: 'Pre programming' },
    { key: 'HMI_DEVELOPMENT', label: 'HMI development' },
    { key: 'SPECIAL_DEVICE_CONFIGURATION_CHECKING', label: 'Special device configuration checking' },
    { key: 'IO_CHECKING', label: 'IO checking' },
    { key: 'MANUAL_MODE', label: 'Manual mode' },
    { key: 'AUTO_SEQUENCE', label: 'Auto sequence' },
    { key: 'TESTING_THE_OPERATION', label: 'Testing the operation' },
    { key: 'ALARM', label: 'Alarms' },
    { key: 'DATA_LOGGING', label: 'Data logging' },
  ];

  protected readonly inProgressCount = computed(() =>
    this.stages().filter((stage) => stage.status === 'IN_PROGRESS').length);
  protected readonly completedCount = computed(() =>
    this.stages().filter((stage) => stage.status === 'COMPLETED').length);

  constructor() {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.showError('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadPage();
  }

  ngOnDestroy(): void {
    this.clearMessageTimer();
  }

  protected stageLabel(stage: ControlsStage): string {
    return this.stageViews.find((item) => item.key === stage)?.label ?? stage;
  }

  protected statusLabel(status: ControlsStageStatus): string {
    switch (status) {
      case 'NOT_STARTED':
        return 'Not started';
      case 'IN_PROGRESS':
        return 'In progress';
      case 'COMPLETED':
        return 'Completed';
    }
  }

  protected isSaving(stage: ControlsStage): boolean {
    return this.savingStages().has(stage);
  }

  protected updateStatus(record: ControlsStageRecord, status: ControlsStageStatus): void {
    if (record.status === status || this.isSaving(record.stage)) {
      return;
    }
    this.setSaving(record.stage, true);
    this.showError('');
    this.showMessage('');
    this.operationsService.updateControlsStage(this.projectId, record.stage, status).subscribe({
      next: (updated) => {
        this.stages.update((items) => items.map((item) =>
          item.stage === updated.stage ? updated : item));
        this.setSaving(record.stage, false);
        this.showMessage(`${this.stageLabel(updated.stage)} updated to ${this.statusLabel(updated.status)}.`);
      },
      error: (error: unknown) => {
        this.setSaving(record.stage, false);
        this.showError(this.describeError(error, 'Unable to update the Controls stage.'));
      },
    });
  }

  protected stageFor(stage: ControlsStage): ControlsStageRecord {
    return this.stages().find((item) => item.stage === stage) ?? {
      stage,
      status: 'NOT_STARTED',
      startDate: null,
      completeDate: null,
    };
  }

  private setSaving(stage: ControlsStage, saving: boolean): void {
    const next = new Set(this.savingStages());
    if (saving) {
      next.add(stage);
    } else {
      next.delete(stage);
    }
    this.savingStages.set(next);
  }

  private loadPage(): void {
    this.loading.set(true);
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      stages: this.operationsService.controlsStages(this.projectId),
    }).subscribe({
      next: ({ project, stages }) => {
        this.project.set(project);
        this.stages.set(stages);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.showError(error instanceof HttpErrorResponse && error.status === 403
          ? 'You do not have permission to view Controls for this project.'
          : this.describeError(error, 'Unable to load Controls tracking.'));
      },
    });
  }

  private showMessage(message: string): void {
    this.clearMessageTimer();
    this.error.set('');
    this.message.set(message);
    this.scheduleMessageClear();
  }

  private showError(message: string): void {
    this.clearMessageTimer();
    this.message.set('');
    this.error.set(message);
    this.scheduleMessageClear();
  }

  private scheduleMessageClear(): void {
    if (!this.message() && !this.error()) {
      return;
    }
    this.messageTimer = window.setTimeout(() => {
      this.message.set('');
      this.error.set('');
      this.messageTimer = null;
    }, 5000);
  }

  private clearMessageTimer(): void {
    if (this.messageTimer !== null) {
      window.clearTimeout(this.messageTimer);
      this.messageTimer = null;
    }
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;
      if (typeof body === 'string' && body.trim()) {
        return body;
      }
      if (body && typeof body === 'object' && 'detail' in body
        && typeof body.detail === 'string') {
        return body.detail;
      }
    }
    return fallback;
  }
}
