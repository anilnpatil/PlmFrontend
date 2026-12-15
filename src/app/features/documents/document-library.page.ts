import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { Project, ProjectsService } from '../projects/projects.service';
import {
  OperationsService,
  PurchaseOrderDiscipline,
  PurchaseOrderDocument,
  PurchaseOrderFlow,
} from '../operations/operations.service';

@Component({
  selector: 'app-document-library-page',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './document-library.page.html',
  styleUrl: './document-library.page.scss',
})
export class DocumentLibraryPage implements OnInit {
  private readonly projectsService = inject(ProjectsService);
  private readonly operationsService = inject(OperationsService);
  protected readonly projects = signal<Project[]>([]);
  protected readonly selectedProject = signal<Project | null>(null);
  protected readonly selectedDiscipline = signal<PurchaseOrderDiscipline | null>(null);
  protected readonly selectedFlow = signal<PurchaseOrderFlow | null>(null);
  protected readonly documents = signal<PurchaseOrderDocument[]>([]);
  protected readonly projectQuery = signal('');
  protected readonly projectPageIndex = signal(0);
  protected readonly projectPageCount = signal(0);
  protected readonly loadingProjects = signal(false);
  protected readonly loadingDocuments = signal(false);
  protected readonly releasingDocumentId = signal<number | null>(null);
  protected readonly confirmingDocumentId = signal<number | null>(null);
  protected readonly error = signal('');
  protected readonly message = signal('');

  ngOnInit(): void {
    this.searchProjects();
  }

  protected searchProjects(page = 0): void {
    this.loadingProjects.set(true);
    this.error.set('');
    this.projectsService.searchProjects({
      projectName: this.projectQuery().trim() || undefined,
      page,
      size: 24,
      sortBy: 'createdAt',
      sortDirection: 'DESC',
    }).subscribe({
      next: (page) => {
        this.projects.set(page.content);
        this.projectPageIndex.set(page.page);
        this.projectPageCount.set(page.totalPages);
        this.loadingProjects.set(false);
      },
      error: (error: unknown) => {
        this.loadingProjects.set(false);
        this.error.set(this.describeError(error, 'Unable to load projects.'));
      },
    });
  }

  protected selectProject(project: Project): void {
    this.selectedProject.set(project);
    this.selectedDiscipline.set(null);
    this.selectedFlow.set(null);
    this.documents.set([]);
    this.message.set('');
    this.error.set('');
  }

  protected openFolder(discipline: PurchaseOrderDiscipline): void {
    if (!this.selectedProject() || this.loadingDocuments()) {
      return;
    }
    this.selectedDiscipline.set(discipline);
    this.selectedFlow.set(null);
    this.documents.set([]);
    this.error.set('');
    this.message.set('');
  }

  protected openWorkflow(workflowType: PurchaseOrderFlow): void {
    const project = this.selectedProject();
    const discipline = this.selectedDiscipline();
    if (!project || !discipline || this.loadingDocuments()) {
      return;
    }
    this.selectedFlow.set(workflowType);
    this.loadingDocuments.set(true);
    this.error.set('');
    this.message.set('');
    this.operationsService.purchaseOrderDocuments(project.id, discipline, workflowType).subscribe({
      next: (documents) => {
        this.documents.set(documents);
        this.loadingDocuments.set(false);
      },
      error: (error: unknown) => {
        this.documents.set([]);
        this.loadingDocuments.set(false);
        this.error.set(this.describeError(error, `Unable to open the ${discipline.toLowerCase()} documents folder.`));
      },
    });
  }

  protected backToProjects(): void {
    this.selectedProject.set(null);
    this.selectedDiscipline.set(null);
    this.selectedFlow.set(null);
    this.documents.set([]);
    this.error.set('');
    this.message.set('');
  }

  protected backToFolders(): void {
    this.selectedDiscipline.set(null);
    this.selectedFlow.set(null);
    this.documents.set([]);
    this.error.set('');
    this.message.set('');
  }

  protected backToWorkflows(): void {
    this.selectedFlow.set(null);
    this.documents.set([]);
    this.error.set('');
    this.message.set('');
  }

  protected viewPdf(document: PurchaseOrderDocument): void {
    this.loadPdf(document, false);
  }

  protected downloadPdf(document: PurchaseOrderDocument): void {
    this.loadPdf(document, true);
  }

  protected requestRelease(document: PurchaseOrderDocument): void {
    this.confirmingDocumentId.set(document.id);
    this.message.set('');
    this.error.set('');
  }

  protected cancelRelease(): void {
    if (this.releasingDocumentId() === null) {
      this.confirmingDocumentId.set(null);
    }
  }

  protected release(document: PurchaseOrderDocument): void {
    const project = this.selectedProject();
    const discipline = this.selectedDiscipline();
    const workflowType = this.selectedFlow();
    if (!project || !discipline || !workflowType || this.releasingDocumentId() !== null) {
      return;
    }
    this.releasingDocumentId.set(document.id);
    this.error.set('');
    this.message.set('');
    this.operationsService.releasePurchaseOrder(project.id, discipline, workflowType, document.id).subscribe({
      next: (released) => {
        this.documents.update((items) => items.map((item) => item.id === released.id ? released : item));
        this.releasingDocumentId.set(null);
        this.confirmingDocumentId.set(null);
        this.message.set(`${released.poNumber} has been released. Its components are now marked as PO released.`);
      },
      error: (error: unknown) => {
        this.releasingDocumentId.set(null);
        this.error.set(this.describeError(error, 'Unable to release this purchase order.'));
      },
    });
  }

  private loadPdf(document: PurchaseOrderDocument, download: boolean): void {
    const project = this.selectedProject();
    const discipline = this.selectedDiscipline();
    const workflowType = this.selectedFlow();
    if (!project || !discipline || !workflowType) {
      return;
    }
    const popup = download ? null : window.open('about:blank', '_blank');
    if (!download && !popup) {
      this.error.set('Allow pop-ups to preview this purchase order PDF.');
      return;
    }
    this.error.set('');
    this.operationsService.purchaseOrderPdf(project.id, discipline, workflowType, document.id).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        if (download) {
          const anchor = window.document.createElement('a');
          anchor.href = url;
          anchor.download = document.fileName;
          window.document.body.appendChild(anchor);
          anchor.click();
          anchor.remove();
        } else if (popup) {
          popup.opener = null;
          popup.location.href = url;
        }
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => {
        popup?.close();
        this.error.set(this.describeError(error, 'Unable to open the saved purchase order PDF.'));
      },
    });
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to open this project or documents folder.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return fallback;
  }
}
