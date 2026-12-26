import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Project, ProjectsService } from '../../projects/projects.service';

@Component({
  selector: 'app-edit-request-history-page',
  imports: [RouterLink],
  templateUrl: './edit-request-history.page.html',
  styleUrl: './edit-request-history.page.scss',
})
export class EditRequestHistoryPage {
  private readonly projectsService = inject(ProjectsService);

  protected readonly projects = signal<Project[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  constructor() {
    this.loadProjects();
  }

  protected changePage(page: number): void {
    if (page >= 0 && page < this.totalPages()) {
      this.page.set(page);
      this.loadProjects();
    }
  }

  private loadProjects(): void {
    this.loading.set(true);
    this.error.set('');
    this.projectsService.searchProjects({
      page: this.page(),
      size: 12,
      sortBy: 'createdAt',
      sortDirection: 'DESC',
    }).subscribe({
      next: (result) => {
        this.projects.set(result.content);
        this.page.set(result.page);
        this.totalPages.set(result.totalPages);
        this.totalElements.set(result.totalElements);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error));
      },
    });
  }

  private describeError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'Unable to load projects.';
    }
    if (error.status === 0) {
      return 'Cannot reach the backend. Check that the server is running and try again.';
    }
    if (error.status === 403) {
      return 'You do not have permission to view these projects.';
    }
    return 'Unable to load projects.';
  }
}
