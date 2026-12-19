import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Project, ProjectsService } from '../projects/projects.service';

@Component({
  selector: 'app-module-dashboard-page',
  imports: [RouterLink],
  templateUrl: './module-dashboard.page.html',
  styleUrl: './module-dashboard.page.scss',
})
export class ModuleDashboardPage {
  protected readonly moduleName = String(inject(ActivatedRoute).snapshot.data['moduleName']);
  private readonly projectsService = inject(ProjectsService);
  protected readonly projects = signal<Project[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  constructor() {
    if (this.moduleName === 'Controls') {
      this.loadProjects();
    } else {
      this.loading.set(false);
    }
  }

  private loadProjects(): void {
    this.projectsService.searchProjects({
      page: 0,
      size: 100,
      sortBy: 'projectName',
      sortDirection: 'ASC',
    }).subscribe({
      next: (page) => {
        this.projects.set(page.content);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(error instanceof HttpErrorResponse && error.status === 403
          ? 'You do not have permission to view Controls projects.'
          : 'Unable to load Controls projects.');
      },
    });
  }
}
