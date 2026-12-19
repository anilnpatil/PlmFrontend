import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { Project, ProjectsService } from '../projects/projects.service';

type OperationFlow = 'purchase' | 'manufacturing' | 'receiving' | 'quality' | 'stock' | 'assembly';

function operationFlow(value: unknown): OperationFlow {
  if (value === 'purchase' || value === 'manufacturing' || value === 'receiving'
    || value === 'quality' || value === 'stock' || value === 'assembly') {
    return value;
  }
  throw new Error('Project operations route is missing a valid workflow type.');
}

@Component({
  selector: 'app-project-operations-page',
  imports: [RouterLink],
  templateUrl: './project-operations.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ProjectOperationsPage {
  private readonly projectsService = inject(ProjectsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly flow = operationFlow(this.route.snapshot.data['workflow']);
  protected readonly projects = signal<Project[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');

  constructor() {
    this.loadProjects();
  }

  protected get heading(): string {
    return this.flow === 'purchase'
      ? 'Purchase parts (OE components)'
      : this.flow === 'manufacturing'
        ? 'Manufacturing parts(sourcing components)'
        : this.flow === 'receiving'
          ? 'Receiving parts'
          : this.flow === 'quality'
            ? 'Quality parts'
            : this.flow === 'stock'
              ? 'Stock parts (components in stock)'
              : 'Assembly Ready parts';
  }

  protected get flowLabel(): string {
    switch (this.flow) {
      case 'purchase':
        return 'Purchase';
      case 'manufacturing':
        return 'Manufacturing';
      case 'receiving':
        return 'Receiving';
      case 'quality':
        return 'Quality';
      case 'stock':
        return 'Stock';
      case 'assembly':
        return 'Assembly';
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
          ? 'You do not have permission to view projects.'
          : 'Unable to load projects for component operations.');
      },
    });
  }
}
