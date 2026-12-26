import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { Project, ProjectsService } from '../../projects/projects.service';
import { DesignPartEditRequest, DesignsService } from '../designs.service';

@Component({
  selector: 'app-project-edit-request-history-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './project-edit-request-history.page.html',
  styleUrl: './project-edit-request-history.page.scss',
})
export class ProjectEditRequestHistoryPage {
  private readonly route = inject(ActivatedRoute);
  private readonly projectsService = inject(ProjectsService);
  private readonly designsService = inject(DesignsService);

  protected readonly project = signal<Project | null>(null);
  protected readonly requests = signal<DesignPartEditRequest[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  constructor() {
    const projectId = Number(this.route.snapshot.paramMap.get('projectId'));
    if (!Number.isSafeInteger(projectId) || projectId < 1) {
      this.loading.set(false);
      this.error.set('The project id is invalid.');
      return;
    }

    forkJoin({
      project: this.projectsService.getProject(projectId),
      requests: this.designsService.partEditRequestHistory(projectId),
    }).subscribe({
      next: (result) => {
        this.project.set(result.project);
        this.requests.set(result.requests);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error));
      },
    });
  }

  protected statusLabel(status: DesignPartEditRequest['status']): string {
    return status.charAt(0) + status.slice(1).toLowerCase();
  }

  protected subAssemblyLabel(request: DesignPartEditRequest): string {
    return request.subAssemblyName
      ? `${request.subAssemblyNumber} · ${request.subAssemblyName}`
      : 'Main assembly part';
  }

  private describeError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'Unable to load edit-request history.';
    }
    if (error.status === 0) {
      return 'Cannot reach the backend. Check that the server is running and try again.';
    }
    if (error.status === 403) {
      return 'You do not have permission to view design history for this project.';
    }
    if (error.status === 404) {
      return 'The project could not be found.';
    }
    return 'Unable to load edit-request history.';
  }
}
