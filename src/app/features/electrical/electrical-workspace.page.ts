import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Observable, catchError, concatMap, from, map, of, toArray } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { Project, ProjectsService } from '../projects/projects.service';
import {
  ElectricalAssembly,
  ElectricalFileBrowserEntry,
  ElectricalFileBrowserResponse,
  ElectricalModeOfPurchase,
  ElectricalPart,
  ElectricalPartRequest,
  ElectricalPartStatus,
  ElectricalService,
  ElectricalSubAssembly,
  ElectricalWorkspace,
} from './electrical.service';
import {
  electricalPartAssemblyMismatch,
  parseElectricalPartFileName,
} from './electrical-part-file-name';

interface ElectricalPartDraft {
  assemblyId: number;
  partNumber: string;
  partName: string;
  quantity: number;
  description: string;
  make: string;
  modeOfPurchase: ElectricalModeOfPurchase;
  partStatus: ElectricalPartStatus;
  filePath: string;
  startDate: string;
  completedDate: string;
  version: number | null;
}

type ElectricalEditor =
  | {
    kind: 'assembly';
    id?: number;
    parentAssemblyId: number | null;
    assemblyNumber: string;
    name: string;
    description: string;
  }
  | ({ kind: 'part'; id?: number } & ElectricalPartDraft);

type ElectricalPartEditor = Extract<ElectricalEditor, { kind: 'part' }>;

interface ElectricalBulkPartDraft extends ElectricalPartDraft {
  fileName: string;
}

interface ElectricalBulkPartCreationResult {
  draft: ElectricalBulkPartDraft;
  error: unknown | null;
}

type PendingDelete =
  | { kind: 'assembly'; id: number; label: string; relatedCount: number }
  | { kind: 'part'; id: number; label: string };

interface ElectricalRegisterRow {
  part: ElectricalPart | null;
  subAssembly: ElectricalSubAssembly | null;
  mainAssemblyFirst: boolean;
  mainAssemblyRowSpan: number;
  subAssemblyFirst: boolean;
  subAssemblyRowSpan: number;
}

@Component({
  selector: 'app-electrical-workspace',
  imports: [FormsModule],
  templateUrl: './electrical-workspace.page.html',
  styleUrl: './electrical-workspace.page.scss',
})
export class ElectricalWorkspacePage {
  private readonly route = inject(ActivatedRoute);
  private readonly projectsService = inject(ProjectsService);
  private readonly electricalService = inject(ElectricalService);
  protected readonly auth = inject(AuthService);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly project = signal<Project | null>(null);
  protected readonly assemblies = signal<ElectricalAssembly[]>([]);
  protected readonly rowsByAssembly = computed(() => {
    const rows = new Map<number, ElectricalRegisterRow[]>();
    for (const assembly of this.assemblies()) {
      rows.set(assembly.id, this.buildRows(assembly));
    }
    return rows;
  });
  protected readonly canUpdate = signal(false);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly editor = signal<ElectricalEditor | null>(null);
  protected readonly bulkPartDrafts = signal<ElectricalBulkPartDraft[]>([]);
  protected readonly bulkPartReviewOpen = signal(false);
  protected readonly pendingDelete = signal<PendingDelete | null>(null);
  protected readonly fileBrowserOpen = signal(false);
  protected readonly fileBrowserLoading = signal(false);
  protected readonly fileBrowser = signal<ElectricalFileBrowserResponse | null>(null);
  protected readonly fileBrowserError = signal('');
  protected readonly fileBrowserPurpose = signal<'single-part' | 'bulk-parts'>('single-part');
  protected readonly selectedServerFiles =
    signal<ReadonlyMap<string, ElectricalFileBrowserEntry>>(new Map());
  private bulkTargetAssemblyId: number | null = null;
  protected readonly purchaseModes: Array<{ value: ElectricalModeOfPurchase; label: string }> = [
    { value: 'PURCHASE', label: 'Purchase' },
    { value: 'MANUFACTURE', label: 'Manufacture' },
    { value: 'STOCK', label: 'Stock' },
  ];
  protected readonly partStatuses: Array<{ value: ElectricalPartStatus; label: string }> = [
    { value: 'NOT_STARTED', label: 'Not started' },
    { value: 'IN_PROGRESS', label: 'In progress' },
    { value: 'READY_TO_PURCHASE', label: 'Ready to purchase' },
    { value: 'AVAILABLE_IN_STOCK', label: 'Available in stock' },
  ];

  constructor() {
    this.projectsService.getProject(this.projectId).subscribe({
      next: (project) => {
        this.project.set(project);
        this.loadWorkspace();
      },
      error: (error: unknown) => this.fail(error, 'Unable to load this project.'),
    });
  }

  protected addMainAssembly(): void {
    this.editor.set({
      kind: 'assembly',
      parentAssemblyId: null,
      assemblyNumber: '',
      name: '',
      description: '',
    });
    this.clearNotices();
  }

  canCreateMainAssemblyFromHeader(): boolean {
    return this.canUpdate();
  }

  startMainAssemblyFromHeader(): void {
    this.addMainAssembly();
  }

  protected addSubAssembly(parentAssemblyId: number): void {
    this.editor.set({
      kind: 'assembly',
      parentAssemblyId,
      assemblyNumber: '',
      name: '',
      description: '',
    });
    this.clearNotices();
  }

  protected addPart(assemblyId: number): void {
    this.editor.set({
      kind: 'part',
      assemblyId,
      partNumber: '',
      partName: '',
      quantity: 1,
      description: '',
      make: '',
      modeOfPurchase: 'PURCHASE',
      partStatus: 'NOT_STARTED',
      filePath: '',
      startDate: this.today(),
      completedDate: '',
      version: null,
    });
    this.clearNotices();
  }

  protected addPartFromFile(assemblyId: number): void {
    if (this.editor()) {
      this.error.set('Save or cancel the current record before adding parts from files.');
      return;
    }
    this.bulkPartDrafts.set([]);
    this.bulkPartReviewOpen.set(false);
    this.clearNotices();
    this.bulkTargetAssemblyId = assemblyId;
    this.openFileBrowser('bulk-parts');
  }

  protected editAssembly(assembly: ElectricalAssembly | ElectricalSubAssembly): void {
    this.editor.set({
      kind: 'assembly',
      id: assembly.id,
      parentAssemblyId: 'parentAssemblyId' in assembly ? assembly.parentAssemblyId : null,
      assemblyNumber: assembly.assemblyNumber,
      name: assembly.name,
      description: assembly.description ?? '',
    });
    this.clearNotices();
  }

  protected editPart(part: ElectricalPart, event?: MouseEvent): void {
    if (event?.target instanceof Element
      && event.target.closest('button, a, input, select, textarea, summary')) {
      return;
    }
    if (!this.canEditPart(part) || this.saving()) {
      return;
    }
    const current = this.editor();
    if (current && (current.kind === 'assembly'
      || current.id === undefined || current.id !== part.id)) {
      this.error.set('Save or cancel the current record before editing a part.');
      return;
    }
    this.editor.set({
      kind: 'part',
      id: part.id,
      assemblyId: part.assemblyId,
      partNumber: part.partNumber,
      partName: part.partName,
      quantity: part.quantity,
      description: part.description ?? '',
      make: part.make ?? '',
      modeOfPurchase: part.modeOfPurchase ?? 'PURCHASE',
      partStatus: part.partStatus ?? 'NOT_STARTED',
      filePath: part.filePath ?? '',
      startDate: part.startDate ?? '',
      completedDate: part.completedDate ?? '',
      version: part.version,
    });
    this.clearNotices();
  }

  protected canEditPart(part: ElectricalPart): boolean {
    return this.canUpdate()
      && (part.partStatus !== 'READY_TO_PURCHASE' || this.auth.isSystemAdmin());
  }

  protected canDeleteAssembly(assembly: ElectricalAssembly | ElectricalSubAssembly): boolean {
    const hasReadyPart = assembly.parts.some((part) => part.partStatus === 'READY_TO_PURCHASE')
      || ('subAssemblies' in assembly && assembly.subAssemblies.some((subAssembly) =>
        subAssembly.parts.some((part) => part.partStatus === 'READY_TO_PURCHASE')));
    return this.canUpdate() && (!hasReadyPart || this.auth.isSystemAdmin());
  }

  protected editingPart(partId: number): Extract<ElectricalEditor, { kind: 'part' }> | null {
    const editor = this.editor();
    return editor?.kind === 'part' && editor.id === partId ? editor : null;
  }

  protected onModeOfPurchaseChange(
    editor: Extract<ElectricalEditor, { kind: 'part' }>,
    mode: ElectricalModeOfPurchase,
  ): void {
    editor.modeOfPurchase = mode;
    if (mode === 'STOCK') {
      editor.partStatus = 'AVAILABLE_IN_STOCK';
      editor.completedDate = '';
    } else if (editor.partStatus === 'AVAILABLE_IN_STOCK') {
      editor.partStatus = 'NOT_STARTED';
    }
  }

  protected onBulkModeChange(
    draft: ElectricalBulkPartDraft,
    mode: ElectricalModeOfPurchase,
  ): void {
    draft.modeOfPurchase = mode;
    if (mode === 'STOCK') {
      draft.partStatus = 'AVAILABLE_IN_STOCK';
      draft.completedDate = '';
    } else if (draft.partStatus === 'AVAILABLE_IN_STOCK') {
      draft.partStatus = 'NOT_STARTED';
    }
  }

  protected statusesForMode(
    mode: ElectricalModeOfPurchase,
  ): Array<{ value: ElectricalPartStatus; label: string }> {
    return mode === 'STOCK'
      ? [{ value: 'AVAILABLE_IN_STOCK', label: 'Available in stock' }]
      : this.partStatuses.filter((status) => status.value !== 'AVAILABLE_IN_STOCK');
  }

  protected onPartStatusChange(
    editor: Extract<ElectricalEditor, { kind: 'part' }>,
    status: ElectricalPartStatus,
  ): void {
    editor.partStatus = status;
    editor.completedDate = status === 'READY_TO_PURCHASE' ? this.today() : '';
  }

  protected autofillPartFromPath(editor: Extract<ElectricalEditor, { kind: 'part' }>): void {
    const { partNumber, partName } = parseElectricalPartFileName(editor.filePath);
    editor.partNumber = partNumber;
    editor.partName = partName;
  }

  protected browseFilesFromForm(): void {
    if (this.editor()?.kind !== 'part') {
      this.error.set('Open a part form before browsing for a file.');
      return;
    }
    this.openFileBrowser('single-part');
  }

  protected isServerFileSelected(entry: ElectricalFileBrowserEntry): boolean {
    return entry.fullPath !== null && this.selectedServerFiles().has(entry.fullPath);
  }

  protected toggleServerFile(entry: ElectricalFileBrowserEntry, event: Event): void {
    if (entry.directory || !entry.fullPath) {
      return;
    }
    this.fileBrowserError.set('');
    const selected = this.fileBrowserPurpose() === 'bulk-parts'
      ? new Map(this.selectedServerFiles())
      : new Map<string, ElectricalFileBrowserEntry>();
    if ((event.target as HTMLInputElement).checked) {
      selected.set(entry.fullPath, entry);
    } else {
      selected.delete(entry.fullPath);
    }
    this.selectedServerFiles.set(selected);
  }

  protected useSelectedServerFiles(): void {
    const selectedFiles = [...this.selectedServerFiles().values()];
    if (selectedFiles.length === 0) {
      return;
    }
    if (this.fileBrowserPurpose() === 'single-part') {
      const entry = selectedFiles[0];
      const editor = this.editor();
      if (!entry.fullPath || editor?.kind !== 'part') {
        return;
      }
      if (editor.id === undefined) {
        const mismatch = this.fileAssemblyMismatch(entry.fullPath, editor.assemblyId);
        if (mismatch) {
          this.fileBrowserError.set(mismatch);
          return;
        }
      }
      editor.filePath = entry.fullPath;
      this.autofillPartFromPath(editor);
      this.closeFileBrowser();
      this.message.set(`File "${entry.name}" selected. Review the part details and save.`);
      return;
    }

    const targetAssemblyId = this.bulkTargetAssemblyId;
    if (targetAssemblyId === null
      || selectedFiles.some((entry) => !entry.fullPath)) {
      this.fileBrowserError.set('Select files with valid server paths and try again.');
      return;
    }
    for (const entry of selectedFiles) {
      const mismatch = this.fileAssemblyMismatch(entry.fullPath ?? '', targetAssemblyId);
      if (mismatch) {
        this.fileBrowserError.set(mismatch);
        return;
      }
    }
    this.bulkPartDrafts.set(selectedFiles.map((entry) => this.bulkPartDraftFromFile(
      entry,
      targetAssemblyId,
    )));
    this.bulkPartReviewOpen.set(true);
    this.closeFileBrowser();
    this.message.set(
      `${selectedFiles.length} file${selectedFiles.length === 1 ? '' : 's'} selected. Review the part details before saving.`,
    );
  }

  protected onBulkPartStatusChange(
    draft: ElectricalBulkPartDraft,
    status: ElectricalPartStatus,
  ): void {
    draft.partStatus = status;
    draft.completedDate = status === 'READY_TO_PURCHASE' ? this.today() : '';
  }

  protected onBulkAssemblyChange(draft: ElectricalBulkPartDraft, assemblyId: number): void {
    draft.assemblyId = assemblyId;
  }

  protected removeBulkPart(index: number): void {
    this.bulkPartDrafts.update((drafts) => drafts.filter((_, itemIndex) => itemIndex !== index));
  }

  protected saveBulkParts(form: NgForm): void {
    const drafts = this.bulkPartDrafts().map((draft) => ({
      ...draft,
      startDate: this.today(),
    }));
    const mismatch = drafts
      .map((draft) => this.fileAssemblyMismatch(draft.filePath, draft.assemblyId))
      .find((result) => result !== null);
    if (mismatch) {
      this.error.set(mismatch);
      return;
    }
    if (form.invalid || this.saving() || drafts.length === 0) {
      form.control.markAllAsTouched();
      return;
    }

    this.bulkPartDrafts.set(drafts);
    this.clearNotices();
    this.saving.set(true);
    from(drafts).pipe(
      concatMap((draft) => this.electricalService.savePart(
        this.projectId,
        this.partRequest(draft),
      ).pipe(
        map((): ElectricalBulkPartCreationResult => ({ draft, error: null })),
        catchError((error: unknown) => of({ draft, error })),
      )),
      toArray(),
    ).subscribe({
      next: (results) => {
        this.saving.set(false);
        const failed = results.filter((result) => result.error !== null);
        const createdCount = results.length - failed.length;
        if (createdCount > 0) {
          this.loadWorkspace(false);
        }
        if (failed.length === 0) {
          this.bulkPartReviewOpen.set(false);
          this.bulkPartDrafts.set([]);
          this.message.set(`${createdCount} electrical part${createdCount === 1 ? '' : 's'} created.`);
          return;
        }
        this.bulkPartDrafts.set(failed.map((result) => result.draft));
        this.error.set(
          `Created ${createdCount} of ${results.length} parts. Failed: ${failed.map(({ draft, error }) =>
            `${draft.fileName} (${this.describeError(error, 'Unable to save this part.')})`).join('; ')}`,
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(error, 'Unable to save the selected parts.'));
      },
    });
  }

  protected cancelBulkPartReview(): void {
    this.bulkPartReviewOpen.set(false);
    this.bulkPartDrafts.set([]);
    this.error.set('');
  }

  protected saveInlinePart(form: NgForm): void {
    const editor = this.editor();
    if (editor?.kind !== 'part' || editor.id === undefined || this.saving()) {
      return;
    }
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.saveEditor();
  }

  protected saveInlinePartFromKeyboard(event: Event, form: NgForm): void {
    if (!(event.target instanceof HTMLInputElement)
      && !(event.target instanceof HTMLSelectElement)
      && !(event.target instanceof HTMLTextAreaElement)) {
      return;
    }
    event.preventDefault();
    this.saveInlinePart(form);
  }

  protected closeFileBrowser(): void {
    this.fileBrowserOpen.set(false);
    this.fileBrowserLoading.set(false);
    this.fileBrowserError.set('');
    this.selectedServerFiles.set(new Map());
    this.fileBrowserPurpose.set('single-part');
    this.bulkTargetAssemblyId = null;
  }

  private openFileBrowser(purpose: 'single-part' | 'bulk-parts'): void {
    this.fileBrowserPurpose.set(purpose);
    this.fileBrowserOpen.set(true);
    this.fileBrowserLoading.set(true);
    this.fileBrowserError.set('');
    this.fileBrowser.set(null);
    this.selectedServerFiles.set(new Map());
    this.electricalService.fileRoots(this.projectId).subscribe({
      next: (result) => {
        const firstRoot = result.roots[0];
        if (!firstRoot) {
          this.fileBrowserLoading.set(false);
          this.fileBrowserError.set(
            'No project file folders are registered. Add a folder on the Design folders page first.',
          );
          return;
        }
        this.loadServerFolder(firstRoot.id, '');
      },
      error: (error: unknown) => {
        this.fileBrowserLoading.set(false);
        this.fileBrowserError.set(this.fileBrowserErrorMessage(
          error,
          'Unable to load the project file folders.',
        ));
      },
    });
  }

  protected openServerFolder(path: string): void {
    const browser = this.fileBrowser();
    if (browser) {
      this.loadServerFolder(browser.selectedRootId, path);
    }
  }

  protected goToParentFolder(): void {
    const browser = this.fileBrowser();
    if (browser?.parentDirectory !== null && browser) {
      this.loadServerFolder(browser.selectedRootId, browser.parentDirectory);
    }
  }

  protected changeServerRoot(event: Event): void {
    const rootId = Number((event.target as HTMLSelectElement).value);
    if (Number.isSafeInteger(rootId) && rootId > 0) {
      this.loadServerFolder(rootId, '');
    }
  }

  protected selectedRootPath(): string {
    const browser = this.fileBrowser();
    return browser?.roots.find((root) => root.id === browser.selectedRootId)?.path ?? '';
  }

  protected openPartFile(part: ElectricalPart): void {
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to open this file in a new tab.');
      return;
    }
    popup.opener = null;
    this.clearNotices();
    this.electricalService.partFile(this.projectId, part.id, false).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        popup.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => {
        popup.close();
        this.fail(error, `Unable to open the file for ${part.partNumber}.`);
      },
    });
  }

  protected downloadPartFile(part: ElectricalPart): void {
    this.clearNotices();
    this.electricalService.partFile(this.projectId, part.id, true).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = part.filePath?.split(/[\\/]/).pop() || part.partNumber;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => this.fail(error, `Unable to download the file for ${part.partNumber}.`),
    });
  }

  protected saveEditor(): void {
    const editor = this.editor();
    if (!editor || this.saving()) {
      return;
    }
    if (editor.kind === 'part' && editor.id === undefined) {
      const mismatch = this.fileAssemblyMismatch(editor.filePath, editor.assemblyId);
      if (mismatch) {
        this.error.set(mismatch);
        return;
      }
    }

    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    if (editor.kind === 'assembly') {
      this.submitSave(this.electricalService.saveAssembly(this.projectId, {
        parentAssemblyId: editor.parentAssemblyId,
        assemblyNumber: editor.assemblyNumber.trim(),
        name: editor.name.trim(),
        description: editor.description.trim(),
      }, editor.id), editor);
    } else {
      this.submitSave(
        this.electricalService.savePart(this.projectId, this.partRequest(editor), editor.id),
        editor,
      );
    }
  }

  private submitSave(request: Observable<unknown>, editor: ElectricalEditor): void {
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.editor.set(null);
        this.message.set(editor.kind === 'assembly'
          ? (editor.id ? 'Electrical assembly updated.' : 'Electrical assembly created.')
          : (editor.id ? 'Electrical part updated.' : 'Electrical part created.'));
        this.loadWorkspace(false);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, 'Unable to save the electrical record.');
      },
    });
  }

  protected requestDeleteAssembly(assembly: ElectricalAssembly | ElectricalSubAssembly): void {
    if (!this.canDeleteAssembly(assembly)) {
      return;
    }
    const relatedCount = 'subAssemblies' in assembly
      ? assembly.parts.length + assembly.subAssemblies.reduce(
        (count, subAssembly) => count + subAssembly.parts.length + 1,
        0,
      )
      : assembly.parts.length;
    this.pendingDelete.set({
      kind: 'assembly',
      id: assembly.id,
      label: `${assembly.assemblyNumber} ${assembly.name}`,
      relatedCount,
    });
  }

  protected requestDeletePart(part: ElectricalPart): void {
    if (!this.canEditPart(part)) {
      return;
    }
    this.pendingDelete.set({ kind: 'part', id: part.id, label: part.partNumber });
  }

  protected deletePendingItem(): void {
    const deletion = this.pendingDelete();
    if (!deletion || this.saving()) {
      return;
    }
    this.saving.set(true);
    const request = deletion.kind === 'assembly'
      ? this.electricalService.deleteAssembly(this.projectId, deletion.id)
      : this.electricalService.deletePart(this.projectId, deletion.id);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.pendingDelete.set(null);
        this.message.set(deletion.kind === 'assembly'
          ? 'Electrical assembly deleted.'
          : 'Electrical part deleted.');
        this.loadWorkspace(false);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.fail(error, `Unable to delete the electrical ${deletion.kind}.`);
      },
    });
  }

  protected cancelDelete(): void {
    this.pendingDelete.set(null);
  }

  protected closeAssemblyMenu(event: Event): void {
    const trigger = event.currentTarget;
    if (trigger instanceof HTMLElement) {
      trigger.closest('details')?.removeAttribute('open');
    }
  }

  protected rowsFor(assemblyId: number): ElectricalRegisterRow[] {
    return this.rowsByAssembly().get(assemblyId) ?? [];
  }

  protected modeOfPurchaseLabel(value: ElectricalModeOfPurchase): string {
    return this.purchaseModes.find((mode) => mode.value === value)?.label ?? '—';
  }

  protected partStatusLabel(value: ElectricalPartStatus): string {
    return this.partStatuses.find((status) => status.value === value)?.label ?? 'Not started';
  }

  protected cancelEditor(): void {
    this.editor.set(null);
    this.bulkPartReviewOpen.set(false);
    this.bulkPartDrafts.set([]);
  }

  private loadServerFolder(rootId: number, path: string): void {
    this.fileBrowserLoading.set(true);
    this.fileBrowserError.set('');
    this.electricalService.browseServerFiles(this.projectId, rootId, path).subscribe({
      next: (browser) => {
        this.fileBrowser.set(browser);
        this.fileBrowserLoading.set(false);
      },
      error: (error: unknown) => {
        this.fileBrowserLoading.set(false);
        this.fileBrowserError.set(this.fileBrowserErrorMessage(
          error,
          'Unable to browse the project files.',
        ));
      },
    });
  }

  private fileBrowserErrorMessage(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to browse project files.';
    }
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Cannot reach the backend. Check that the server is running and try again.';
    }
    if (error instanceof HttpErrorResponse
      && typeof error.error === 'object' && error.error !== null
      && 'detail' in error.error && typeof error.error.detail === 'string') {
      return error.error.detail;
    }
    return fallback;
  }

  private bulkPartDraftFromFile(
    entry: ElectricalFileBrowserEntry,
    assemblyId: number,
  ): ElectricalBulkPartDraft {
    const filePath = entry.fullPath ?? '';
    const { partNumber, partName } = parseElectricalPartFileName(filePath);
    return {
      fileName: entry.name,
      partNumber,
      partName,
      assemblyId,
      quantity: 1,
      description: '',
      make: '',
      modeOfPurchase: 'PURCHASE',
      partStatus: 'NOT_STARTED',
      filePath,
      startDate: this.today(),
      completedDate: '',
      version: null,
    };
  }

  private fileAssemblyMismatch(filePath: string, targetAssemblyId: number): string | null {
    const file = parseElectricalPartFileName(filePath);
    if (!file.mainAssemblyNumber || !file.subAssemblyNumber) {
      return null;
    }

    const mainAssembly = this.assemblies().find((assembly) =>
      assembly.id === targetAssemblyId
      || assembly.subAssemblies.some((subAssembly) => subAssembly.id === targetAssemblyId));
    if (!mainAssembly) {
      return 'The selected Electrical assembly no longer exists. Reload the workspace and try again.';
    }
    const selectedSubAssembly = mainAssembly.subAssemblies.find(
      (subAssembly) => subAssembly.id === targetAssemblyId,
    );
    return electricalPartAssemblyMismatch(
      filePath,
      mainAssembly.assemblyNumber,
      selectedSubAssembly?.assemblyNumber ?? null,
    );
  }

  private partRequest(draft: ElectricalPartDraft): ElectricalPartRequest {
    return {
      assemblyId: draft.assemblyId,
      partNumber: draft.partNumber.trim(),
      partName: draft.partName.trim(),
      quantity: draft.quantity,
      description: draft.description.trim(),
      make: draft.make.trim(),
      modeOfPurchase: draft.modeOfPurchase,
      partStatus: draft.partStatus,
      filePath: draft.filePath.trim(),
      startDate: draft.startDate || null,
      completedDate: draft.completedDate || null,
      version: draft.version,
    };
  }

  private describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return 'You do not have permission to update Electrical parts.';
    }
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'Cannot reach the backend. Check that the server is running and try again.';
    }
    if (error instanceof HttpErrorResponse
      && typeof error.error === 'object' && error.error !== null
      && 'detail' in error.error && typeof error.error.detail === 'string') {
      return error.error.detail;
    }
    return fallback;
  }

  private today(): string {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  }

  private loadWorkspace(showLoading = true): void {
    if (showLoading) {
      this.loading.set(true);
    }
    this.error.set('');
    this.electricalService.workspace(this.projectId).subscribe({
      next: (workspace: ElectricalWorkspace) => {
        this.assemblies.set(workspace.assemblies);
        this.canUpdate.set(workspace.canUpdate);
        this.loading.set(false);
      },
      error: (error: unknown) => this.fail(error, 'Unable to load the Electrical workspace.'),
    });
  }

  private fail(error: unknown, fallback: string): void {
    this.loading.set(false);
    if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set('You do not have permission to access this Electrical workspace.');
    } else if (error instanceof HttpErrorResponse && error.status === 0) {
      this.error.set('Cannot reach the backend. Check that the server is running and try again.');
    } else if (error instanceof HttpErrorResponse
      && typeof error.error === 'object' && error.error !== null
      && 'detail' in error.error && typeof error.error.detail === 'string') {
      this.error.set(error.error.detail);
    } else {
      this.error.set(fallback);
    }
  }

  private clearNotices(): void {
    this.error.set('');
    this.message.set('');
  }

  private buildRows(assembly: ElectricalAssembly): ElectricalRegisterRow[] {
    const groups: Array<{
      subAssembly: ElectricalSubAssembly | null;
      parts: Array<ElectricalPart | null>;
    }> = [
      ...(assembly.parts.length > 0
        ? [{ subAssembly: null, parts: assembly.parts }]
        : []),
      ...assembly.subAssemblies.map((subAssembly) => ({
        subAssembly,
        parts: subAssembly.parts.length > 0 ? subAssembly.parts : [null],
      })),
    ];
    if (groups.length === 0) {
      groups.push({ subAssembly: null, parts: [null] });
    }

    const totalRows = groups.reduce((count, group) => count + group.parts.length, 0);
    const rows: ElectricalRegisterRow[] = [];
    groups.forEach((group, groupIndex) => {
      group.parts.forEach((part, partIndex) => {
        rows.push({
          part,
          subAssembly: group.subAssembly,
          mainAssemblyFirst: groupIndex === 0 && partIndex === 0,
          mainAssemblyRowSpan: totalRows,
          subAssemblyFirst: partIndex === 0,
          subAssemblyRowSpan: group.parts.length,
        });
      });
    });
    return rows;
  }
}
