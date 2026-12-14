import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { Component, Directive, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';

import { Project, ProjectsService } from '../projects/projects.service';
import { ElectricalService } from '../electrical/electrical.service';
import {
  OperationsService,
  ProcurementComponent,
  ProcurementWorkflowRequest,
  PurchaseOrderStatus,
  QuotationStatus,
} from './operations.service';
import { DesignsService } from '../designs/designs.service';
import { SupplierAutocompleteComponent } from '../suppliers/supplier-autocomplete.component';
import { SupplierFormComponent } from '../suppliers/supplier-form.component';
import {
  SupplierServiceType,
  SupplierSuggestion,
  SupplierUpsertRequest,
  SuppliersService,
} from '../suppliers/suppliers.service';

@Directive()
export abstract class ProcurementComponentsPageBase implements OnInit {
  protected abstract readonly flowType: 'purchase' | 'manufacturing' | 'electricalPurchase' | 'electricalManufacturing';
  protected readonly operationsService = inject(OperationsService);
  protected readonly suppliersService = inject(SuppliersService);
  private readonly electricalService = inject(ElectricalService);
  private readonly designsService = inject(DesignsService);
  private readonly projectsService = inject(ProjectsService);
  private readonly route = inject(ActivatedRoute);
  protected readonly projectId = Number(this.route.snapshot.paramMap.get('projectId'));
  protected readonly project = signal<Project | null>(null);
  protected readonly components = signal<ProcurementComponent[]>([]);
  protected readonly partFilter = signal('');
  protected readonly supplierFilter = signal('');
  protected readonly makeFilter = signal('');
  protected readonly mainAssemblyFilter = signal('');
  protected readonly subAssemblyFilter = signal('');
  protected readonly makeOptions = computed(() => {
    const makes = new Map<string, string>();
    for (const component of this.components()) {
      const make = component.make?.trim();
      if (make) {
        const key = make.toLowerCase();
        if (!makes.has(key)) {
          makes.set(key, make);
        }
      }
    }
    return [...makes.entries()]
      .sort(([, first], [, second]) => first.localeCompare(second))
      .map(([value, label]) => ({ value, label }));
  });
  protected readonly quotationFilter = signal<QuotationStatus | ''>('');
  protected readonly purchaseOrderFilter = signal<PurchaseOrderStatus | ''>('');
  protected readonly filteredComponents = computed(() => {
    const partFilter = this.partFilter().trim().toLowerCase();
    const supplierFilter = this.supplierFilter().trim().toLowerCase();
    const makeFilter = this.makeFilter();
    const mainAssemblyFilter = this.mainAssemblyFilter().trim().toLowerCase();
    const subAssemblyFilter = this.subAssemblyFilter().trim().toLowerCase();
    const quotationFilter = this.quotationFilter();
    const purchaseOrderFilter = this.purchaseOrderFilter();

    return this.components().filter((component) => {
      const part = `${component.partNumber} ${component.partName}`.toLowerCase();
      const supplier = (component.supplierName ?? '').toLowerCase();
      const make = (component.make ?? '').trim().toLowerCase();
      const mainAssembly =
        `${component.mainAssemblyName ?? ''} ${component.mainAssemblyNumber}`.toLowerCase();
      const subAssembly =
        `${component.subAssemblyName ?? ''} ${component.subAssemblyNumber ?? ''}`.toLowerCase();
      const quotationMatches = !quotationFilter
        || (component.quotationStatus ?? 'NOT_REQUESTED') === quotationFilter;
      const purchaseOrderMatches = !purchaseOrderFilter
        || (component.purchaseOrderStatus ?? 'NOT_RELEASED') === purchaseOrderFilter;

      return part.includes(partFilter)
        && supplier.includes(supplierFilter)
        && (!makeFilter || make === makeFilter)
        && mainAssembly.includes(mainAssemblyFilter)
        && subAssembly.includes(subAssemblyFilter)
        && quotationMatches
        && purchaseOrderMatches;
    });
  });
  protected readonly componentGroups = computed(() => {
    const components = this.filteredComponents();
    return [
      { title: 'New components', components: components.filter((component) => component.workflowId === null) },
      { title: 'Active workflows', components: components.filter((component) => component.workflowId !== null) },
    ].filter((group) => group.components.length > 0);
  });
  protected readonly hasActiveFilters = computed(() =>
    !!this.partFilter().trim()
    || !!this.supplierFilter().trim()
    || !!this.makeFilter()
    || !!this.mainAssemblyFilter().trim()
    || !!this.subAssemblyFilter().trim()
    || !!this.quotationFilter()
    || !!this.purchaseOrderFilter());
  protected readonly selectedPartId = signal<number | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly supplierFormOpen = signal(false);
  protected readonly savingSupplier = signal(false);
  protected readonly supplierFormError = signal('');
  protected readonly supplierNameSeed = signal('');
  protected draft: ProcurementWorkflowRequest = this.emptyDraft();
  protected readonly quotationStatuses: Array<{ value: QuotationStatus; label: string }> = [
    { value: 'NOT_REQUESTED', label: 'Not requested' },
    { value: 'REQUESTED', label: 'Requested' },
    { value: 'RECEIVED', label: 'Received' },
  ];
  protected readonly purchaseOrderStatuses: Array<{ value: PurchaseOrderStatus; label: string }> = [
    { value: 'NOT_RELEASED', label: 'Not released' },
    { value: 'RELEASED', label: 'Released' },
  ];
  ngOnInit(): void {
    if (!Number.isSafeInteger(this.projectId) || this.projectId < 1) {
      this.error.set('The project ID in this URL is invalid.');
      this.loading.set(false);
      return;
    }
    this.loadComponents();
  }

  protected get heading(): string {
    switch (this.flowType) {
      case 'purchase': return 'Purchase components';
      case 'manufacturing': return 'Manufacturing components';
      case 'electricalPurchase': return 'Electrical Purchase components';
      case 'electricalManufacturing': return 'Electrical Manufacturing components';
    }
  }

  protected get operationsRoute(): string {
    switch (this.flowType) {
      case 'purchase': return '/features/purchase';
      case 'manufacturing': return '/features/manufacturing';
      case 'electricalPurchase':
      case 'electricalManufacturing': return '/features/electrical';
    }
  }

  protected get flowLabel(): string {
    return this.flowType === 'purchase' || this.flowType === 'electricalPurchase'
      ? 'Purchase' : 'Manufacturing';
  }

  protected get isElectricalFlow(): boolean {
    return this.flowType === 'electricalPurchase' || this.flowType === 'electricalManufacturing';
  }

  protected get supplierType(): SupplierServiceType {
    return this.flowType === 'purchase' || this.flowType === 'electricalPurchase'
      ? 'PURCHASE' : 'MANUFACTURING';
  }

  protected startEditing(component: ProcurementComponent): void {
    const selectedPartId = this.selectedPartId();
    if (selectedPartId === component.designPartId || this.saving()) {
      return;
    }
    if (selectedPartId !== null) {
      this.error.set('Save or cancel the current row before editing another component.');
      return;
    }
    this.selectedPartId.set(component.designPartId);
    this.draft = {
      supplierId: component.supplierId,
      supplierName: component.supplierName,
      quotationStatus: component.quotationStatus ?? 'NOT_REQUESTED',
      quotationNumber: component.quotationNumber,
      quotationRequestedDate: component.quotationRequestedDate,
      quotationReceivedDate: component.quotationReceivedDate,
      quotationPrice: component.quotationPrice,
      negotiationPrice: component.negotiationPrice,
      finalPrice: component.finalPrice,
      purchaseOrderStatus: component.purchaseOrderStatus ?? 'NOT_RELEASED',
      purchaseOrderReleasedDate: component.purchaseOrderReleasedDate,
      leadTimeDays: component.leadTimeDays,
    };
    this.error.set('');
    this.message.set('');
  }

  protected cancelEditing(): void {
    this.selectedPartId.set(null);
    this.error.set('');
  }

  protected updateQuotationStatus(status: QuotationStatus): void {
    this.draft.quotationStatus = status;
    if (status === 'REQUESTED') {
      this.draft.quotationRequestedDate = this.today();
    } else if (status === 'RECEIVED') {
      this.draft.quotationRequestedDate ??= this.today();
      this.draft.quotationReceivedDate = this.today();
    }
  }

  protected updatePurchaseOrderStatus(status: PurchaseOrderStatus): void {
    this.draft.purchaseOrderStatus = status;
    if (status === 'RELEASED') {
      this.draft.purchaseOrderReleasedDate = this.today();
    }
  }

  protected get canReleasePurchaseOrder(): boolean {
    if (this.draft.quotationStatus !== 'RECEIVED') {
      return false;
    }
    return !!this.draft.quotationNumber?.trim()
      && this.isValidPrice(this.draft.quotationPrice)
      && this.isValidPrice(this.draft.negotiationPrice);
  }

  private isValidPrice(price: number | null): boolean {
    return price !== null && Number.isFinite(price) && price >= 0;
  }

  private today(): string {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
  }

  protected clearFilters(): void {
    this.partFilter.set('');
    this.supplierFilter.set('');
    this.makeFilter.set('');
    this.mainAssemblyFilter.set('');
    this.subAssemblyFilter.set('');
    this.quotationFilter.set('');
    this.purchaseOrderFilter.set('');
  }

  protected setSupplier(supplier: SupplierSuggestion | null): void {
    this.draft = {
      ...this.draft,
      supplierId: supplier?.id ?? null,
      supplierName: supplier?.name ?? null,
    };
  }

  protected openSupplierForm(name: string): void {
    this.supplierNameSeed.set(name);
    this.supplierFormError.set('');
    this.supplierFormOpen.set(true);
  }

  protected closeSupplierForm(): void {
    if (!this.savingSupplier()) {
      this.supplierFormOpen.set(false);
      this.supplierFormError.set('');
    }
  }

  protected createSupplier(request: SupplierUpsertRequest): void {
    if (this.savingSupplier()) {
      return;
    }
    this.savingSupplier.set(true);
    this.supplierFormError.set('');
    this.suppliersService.create(request).subscribe({
      next: (supplier) => {
        this.setSupplier(supplier);
        this.supplierFormOpen.set(false);
        this.savingSupplier.set(false);
        this.message.set(`${supplier.name} was added and selected.`);
      },
      error: (error: unknown) => {
        this.supplierFormError.set(this.describeError(error, 'Unable to add this supplier.'));
        this.savingSupplier.set(false);
      },
    });
  }

  protected isEditing(component: ProcurementComponent): boolean {
    return this.selectedPartId() === component.designPartId;
  }

  protected finalPricePreview(quantity: number, negotiationUnitPrice: number | null): number | null {
    return negotiationUnitPrice === null ? null : quantity * negotiationUnitPrice;
  }

  protected openComponentFile(component: ProcurementComponent): void {
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to open this design file in a new tab.');
      return;
    }
    popup.opener = null;
    this.error.set('');
    this.message.set('');
    this.componentFile(component, false).subscribe({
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

  protected downloadComponentFile(component: ProcurementComponent): void {
    this.error.set('');
    this.message.set('');
    this.componentFile(component, true).subscribe({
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

  private showFileError(error: unknown): void {
    const fallback =
      'Unable to access the server file. Check that the file exists and the application server can read it.';
    if (error instanceof HttpErrorResponse && error.status === 403) {
      this.error.set(this.isElectricalFlow
        ? 'You need Electrical read access to open or download this electrical file.'
        : 'You need Purchase read access to open or download this design file.');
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

  protected saveWorkflowFromKeyboard(event: Event, form: NgForm): void {
    if (!(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLSelectElement)) {
      return;
    }
    event.preventDefault();
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }
    this.saveWorkflow();
  }

  protected saveWorkflow(): void {
    const designPartId = this.selectedPartId();
    if (designPartId === null || this.saving()) {
      return;
    }
    if (this.draft.quotationStatus !== 'NOT_REQUESTED' && !this.draft.quotationRequestedDate) {
      this.error.set('Enter the date the supplier quotation was requested.');
      return;
    }
    if (this.draft.quotationStatus === 'RECEIVED' && !this.draft.quotationReceivedDate) {
      this.error.set('Enter the date the supplier quotation was received.');
      return;
    }
    if (this.draft.purchaseOrderStatus === 'RELEASED' && !this.draft.purchaseOrderReleasedDate) {
      this.error.set('Enter the purchase order release date.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    const update = this.flowType === 'purchase'
      ? this.operationsService.updatePurchaseComponent(this.projectId, designPartId, this.draft)
      : this.flowType === 'manufacturing'
        ? this.operationsService.updateManufacturingComponent(this.projectId, designPartId, this.draft)
        : this.flowType === 'electricalPurchase'
          ? this.operationsService.updateElectricalPurchaseComponent(this.projectId, designPartId, this.draft)
          : this.operationsService.updateElectricalManufacturingComponent(this.projectId, designPartId, this.draft);
    update.subscribe({
      next: (updated) => {
        this.components.update((components) => components.map((component) =>
          component.designPartId === updated.designPartId ? updated : component));
        this.saving.set(false);
        this.selectedPartId.set(null);
        this.message.set(`Workflow saved for ${updated.partNumber}.`);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(error, 'Unable to save the component workflow.'));
      },
    });
  }

  private loadComponents(): void {
    this.loading.set(true);
    this.error.set('');
    const components = this.flowType === 'purchase'
      ? this.operationsService.purchaseComponents(this.projectId)
      : this.flowType === 'manufacturing'
        ? this.operationsService.manufacturingComponents(this.projectId)
        : this.flowType === 'electricalPurchase'
          ? this.operationsService.electricalPurchaseComponents(this.projectId)
          : this.operationsService.electricalManufacturingComponents(this.projectId);
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      components,
    }).subscribe({
      next: (result) => {
        this.project.set(result.project);
        this.components.set(result.components);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(this.describeError(error, `Unable to load ${this.heading.toLowerCase()}.`));
      },
    });
  }

  protected statusLabel(value: string | null, options: Array<{ value: string; label: string }>): string {
    return options.find((option) => option.value === value)?.label ?? 'Not started';
  }

  protected describeError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse && error.status === 403) {
      return `You do not have permission to access ${this.heading.toLowerCase()}.`;
    }
    if (error instanceof HttpErrorResponse && error.status === 404) {
      return 'The selected project or component could not be found.';
    }
    if (error instanceof HttpErrorResponse && error.error?.detail) {
      return String(error.error.detail);
    }
    return fallback;
  }

  private emptyDraft(): ProcurementWorkflowRequest {
    return {
      supplierId: null,
      supplierName: null,
      quotationStatus: 'NOT_REQUESTED',
      quotationNumber: null,
      quotationRequestedDate: null,
      quotationReceivedDate: null,
      quotationPrice: null,
      negotiationPrice: null,
      finalPrice: null,
      purchaseOrderStatus: 'NOT_RELEASED',
      purchaseOrderReleasedDate: null,
      leadTimeDays: null,
    };
  }

  private componentFile(component: ProcurementComponent, download: boolean) {
    return this.isElectricalFlow
      ? this.electricalService.partFile(this.projectId, component.designPartId, download)
      : this.designsService.partFile(this.projectId, component.designPartId, download);
  }
}

@Component({
  selector: 'app-purchase-components-page',
  imports: [DecimalPipe, FormsModule, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class PurchaseComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'purchase' as const;
}

@Component({
  selector: 'app-manufacturing-components-page',
  imports: [DecimalPipe, FormsModule, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ManufacturingComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'manufacturing' as const;
}

@Component({
  selector: 'app-electrical-purchase-components-page',
  imports: [DecimalPipe, FormsModule, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ElectricalPurchaseComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'electricalPurchase' as const;
}

@Component({
  selector: 'app-electrical-manufacturing-components-page',
  imports: [DecimalPipe, FormsModule, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ElectricalManufacturingComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'electricalManufacturing' as const;
}
