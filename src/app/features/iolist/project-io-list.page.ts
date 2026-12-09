import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { Project, ProjectsService } from '../projects/projects.service';
import { parsePastedCells } from './io-list-grid';
import { ProjectIoList, ProjectIoListService } from './project-io-list.service';

const INITIAL_ROWS = 20;
const INITIAL_COLUMNS = 10;
const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;

function blankGrid(rows: number, columns: number): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: columns }, () => ''));
}

@Component({
  selector: 'app-project-io-list-page',
  imports: [RouterLink],
  templateUrl: './project-io-list.page.html',
  styleUrl: './project-io-list.page.scss',
})
export class ProjectIoListPage {
  private readonly route = inject(ActivatedRoute);
  private readonly projectsService = inject(ProjectsService);
  private readonly ioListService = inject(ProjectIoListService);
  private readonly projectId: number;

  protected readonly project = signal<Project | null>(null);
  protected readonly cells = signal<string[][]>(blankGrid(INITIAL_ROWS, INITIAL_COLUMNS));
  protected readonly columnIndexes = computed(() =>
    Array.from({ length: this.cells()[0]?.length ?? INITIAL_COLUMNS }, (_, index) => index));
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

  constructor() {
    this.projectId = Number(this.route.snapshot.paramMap.get('projectId'));
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.loading.set(false);
      this.error.set('A valid project is required to open its IO List.');
      return;
    }
    this.load();
  }

  protected updateCell(rowIndex: number, columnIndex: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const next = this.cells().map((row) => [...row]);
    next[rowIndex][columnIndex] = value;
    this.cells.set(next);
    this.markDirty();
  }

  protected pasteCells(event: ClipboardEvent, rowIndex: number, columnIndex: number): void {
    const clipboardText = event.clipboardData?.getData('text/plain');
    if (!clipboardText) {
      return;
    }

    const pastedRows = parsePastedCells(clipboardText);
    if (pastedRows.length === 0) {
      return;
    }

    const requiredRows = rowIndex + pastedRows.length;
    const requiredColumns = columnIndex + Math.max(...pastedRows.map((row) => row.length));
    if (requiredRows > MAX_ROWS || requiredColumns > MAX_COLUMNS) {
      event.preventDefault();
      this.error.set(`Pasted data must fit within ${MAX_ROWS} rows and ${MAX_COLUMNS} columns.`);
      this.message.set('');
      return;
    }

    event.preventDefault();
    const columnCount = Math.max(this.columnIndexes().length, requiredColumns);
    const rowCount = Math.max(this.cells().length, requiredRows);
    const next = this.cells().map((row) => [...row]);
    while (next.length < rowCount) {
      next.push(Array.from({ length: columnCount }, () => ''));
    }
    for (const row of next) {
      while (row.length < columnCount) {
        row.push('');
      }
    }
    pastedRows.forEach((row, pastedRowIndex) => {
      row.forEach((value, pastedColumnIndex) => {
        next[rowIndex + pastedRowIndex][columnIndex + pastedColumnIndex] = value;
      });
    });

    this.cells.set(next);
    this.markDirty();
  }

  protected addRow(): void {
    if (this.cells().length >= MAX_ROWS) {
      this.error.set(`The IO List can contain up to ${MAX_ROWS} rows.`);
      return;
    }
    this.cells.update((current) => [...current, Array.from({ length: current[0].length }, () => '')]);
    this.markDirty();
  }

  protected addColumn(): void {
    if (this.columnIndexes().length >= MAX_COLUMNS) {
      this.error.set(`The IO List can contain up to ${MAX_COLUMNS} columns.`);
      return;
    }
    this.cells.update((current) => current.map((row) => [...row, '']));
    this.markDirty();
  }

  protected columnLabel(index: number): string {
    let value = index + 1;
    let label = '';
    while (value > 0) {
      value -= 1;
      label = String.fromCharCode(65 + (value % 26)) + label;
      value = Math.floor(value / 26);
    }
    return label;
  }

  protected save(): void {
    if (!this.dirty() || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.ioListService.saveIoList(this.projectId, this.cells().map((row) => [...row])).subscribe({
      next: (result) => {
        this.cells.set(this.gridFromResponse(result));
        this.dirty.set(false);
        this.saving.set(false);
        this.message.set('IO List saved.');
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(error, 'Unable to save the IO List.'));
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      ioList: this.ioListService.getIoList(this.projectId),
    }).subscribe({
      next: ({ project, ioList }) => {
        this.project.set(project);
        this.cells.set(this.gridFromResponse(ioList));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, 'Unable to load this project IO List.'));
      },
    });
  }

  private gridFromResponse(response: ProjectIoList): string[][] {
    return response.cells.length > 0
      ? response.cells.map((row) => [...row])
      : blankGrid(INITIAL_ROWS, INITIAL_COLUMNS);
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.error.set('');
    this.message.set('');
  }

  private describeError(error: unknown, fallback: string): string {
    if (!(error instanceof HttpErrorResponse)) {
      return fallback;
    }
    if (error.status === 0) {
      return 'Cannot reach the backend. Check that the server is running and try again.';
    }
    if (error.status === 403) {
      return 'You do not have permission to view or update this project IO List.';
    }
    const response = error.error as unknown;
    if (typeof response === 'string' && response.trim()) {
      return response;
    }
    if (typeof response === 'object' && response !== null && 'message' in response
      && typeof response.message === 'string') {
      return response.message;
    }
    return fallback;
  }
}
