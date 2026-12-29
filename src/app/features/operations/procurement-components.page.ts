import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { Component, Directive, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';

import { Project, ProjectsService } from '../projects/projects.service';
import { ElectricalService } from '../electrical/electrical.service';
import {
  OperationsService,
  ProcurementComponent,
  ProcurementWorkflowRequest,
  PurchaseOrderCreateRequest,
  PurchaseOrderDiscipline,
  PurchaseOrderDocument,
  PurchaseOrderFlow,
  PurchaseOrderStatus,
  QuotationStatus,
  StoreStatus,
} from './operations.service';
import {
  DesignPartEditDecision,
  DesignPartEditRequest,
  DesignsService,
} from '../designs/designs.service';
import { SupplierAutocompleteComponent } from '../suppliers/supplier-autocomplete.component';
import { SupplierFormComponent } from '../suppliers/supplier-form.component';
import {
  Supplier,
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
  protected readonly designPartEditRequests = signal<DesignPartEditRequest[]>([]);
  protected readonly canReviewDesignPartEditRequests = signal(false);
  protected readonly reviewingEditRequests = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly editRequestReviewComments = signal<Partial<Record<number, string>>>({});
  protected readonly purchaseOrderDocuments = signal<PurchaseOrderDocument[]>([]);
  protected readonly selectedPartIds = signal<number[]>([]);
  protected readonly editingDrafts = signal<Record<number, ProcurementWorkflowRequest>>({});
  protected readonly editingPoIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly savingIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly storeCheckingIds = signal<ReadonlySet<number>>(new Set<number>());
  protected readonly selectedComponents = computed(() => {
    const selected = new Set(this.selectedPartIds());
    return this.components().filter((component) => selected.has(component.designPartId));
  });
  protected readonly selectedComponentsReady = computed(() =>
    this.selectedComponents().length > 0
    && this.selectedComponents().every((component) =>
      this.canSelectForPurchaseOrder(component) && this.purchaseOrderRequirements(component).length === 0));
  protected readonly supplierDetails = signal<Record<number, Supplier>>({});
  protected readonly loadingSupplierDetails = signal(false);
  protected readonly selectedSuppliersReady = computed(() =>
    this.groupedSelectedComponents().length > 0
    && this.groupedSelectedComponents().every((group) => group.supplierId !== null
      && this.supplierDetails()[group.supplierId] !== undefined
      && this.purchaseOrderSupplierRequirements(group).length === 0));
  protected readonly groupedSelectedComponents = computed(() => {
    const groups = new Map<number | null, {
      supplierName: string;
      components: ProcurementComponent[];
      total: number;
    }>();
    for (const component of this.selectedComponents()) {
      const group = groups.get(component.supplierId) ?? {
        supplierName: component.supplierName ?? 'Supplier not assigned',
        components: [],
        total: 0,
      };
      group.components.push(component);
      group.total += this.purchaseOrderAmount(component);
      groups.set(component.supplierId, group);
    }
    return [...groups.entries()].map(([supplierId, group]) => ({ supplierId, ...group }));
  });
  protected readonly selectableFilteredComponents = computed(() =>
    this.filteredComponents().filter((component) => this.canSelectForPurchaseOrder(component)));
  protected readonly allVisibleSelectableSelected = computed(() => {
    const selectable = this.selectableFilteredComponents();
    return selectable.length > 0 && selectable.every((component) =>
      this.selectedPartIds().includes(component.designPartId));
  });
  protected readonly reviewOpen = signal(false);
  protected readonly creatingPurchaseOrders = signal(false);
  protected readonly managePartsOpen = signal(false);
  protected readonly savingManageParts = signal(false);
  protected managingOrder: PurchaseOrderDocument | null = null;
  protected manageSelectedPartIds: number[] = [];
  protected poDraft: PurchaseOrderCreateRequest = this.emptyPurchaseOrderDraft();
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
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly supplierFormOpen = signal(false);
  protected readonly savingSupplier = signal(false);
  protected readonly supplierFormError = signal('');
  protected readonly supplierNameSeed = signal('');
  protected readonly supplierTargetPartId = signal<number | null>(null);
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

  @HostListener('window:focus')
  protected refreshWhenWindowFocused(): void {
    if (this.loading() || this.saving() || Object.keys(this.editingDrafts()).length > 0
      || this.selectedPartIds().length > 0 || this.reviewOpen() || this.creatingPurchaseOrders()) {
      return;
    }
    this.loadComponents();
  }

  protected get heading(): string {
    switch (this.flowType) {
      case 'purchase': return 'Purchase components';
      case 'manufacturing': return 'Sourcing components';
      case 'electricalPurchase': return 'Electrical Purchase components';
      case 'electricalManufacturing': return 'Electrical Sourcing components';
    }
  }

  protected get operationsRoute(): string {
    switch (this.flowType) {
      case 'purchase': return '/features/purchase';
      case 'manufacturing': return '/features/sourcing';
      case 'electricalPurchase':
      case 'electricalManufacturing': return '/features/electrical';
    }
  }

  protected get flowLabel(): string {
    return this.flowType === 'purchase' || this.flowType === 'electricalPurchase'
      ? 'Purchase' : 'Sourcing';
  }

  protected get isElectricalFlow(): boolean {
    return this.flowType === 'electricalPurchase' || this.flowType === 'electricalManufacturing';
  }

  protected get supportsDesignPartEditRequests(): boolean {
    return this.flowType === 'purchase' || this.flowType === 'manufacturing';
  }

  protected get isPurchaseFlow(): boolean {
    return this.flowType === 'purchase' || this.flowType === 'electricalPurchase';
  }

  protected get supportsPurchaseOrders(): boolean {
    return true;
  }

  protected get supplierType(): SupplierServiceType {
    return this.flowType === 'purchase' || this.flowType === 'electricalPurchase'
      ? 'PURCHASE' : 'MANUFACTURING';
  }

  protected setEditRequestReviewComment(requestId: number, comment: string): void {
    this.editRequestReviewComments.update((comments) => ({ ...comments, [requestId]: comment }));
  }

  protected reviewDesignPartEditRequest(
    request: DesignPartEditRequest,
    decision: DesignPartEditDecision,
  ): void {
    if (!this.canReviewDesignPartEditRequests()
      || this.reviewingEditRequests().has(request.id)) {
      return;
    }
    this.reviewingEditRequests.update((ids) => new Set(ids).add(request.id));
    this.error.set('');
    this.message.set('');
    this.designsService.reviewPartEditRequest(
      this.projectId,
      request.id,
      decision,
      this.editRequestReviewComments()[request.id] ?? '',
    ).subscribe({
      next: () => {
        this.designPartEditRequests.update((requests) => requests.filter((item) => item.id !== request.id));
        this.reviewingEditRequests.update((ids) => {
          const next = new Set(ids);
          next.delete(request.id);
          return next;
        });
        this.message.set(
          `Edit request for ${request.partNumber} ${decision === 'APPROVE' ? 'approved' : 'rejected'}.`);
      },
      error: (error: unknown) => {
        this.reviewingEditRequests.update((ids) => {
          const next = new Set(ids);
          next.delete(request.id);
          return next;
        });
        this.error.set(this.describeError(error, `Unable to review the request for ${request.partNumber}.`));
      },
    });
  }

  protected get purchaseOrderDiscipline(): PurchaseOrderDiscipline {
    return this.isElectricalFlow ? 'ELECTRICAL' : 'MECHANICAL';
  }

  protected get purchaseOrderFlow(): PurchaseOrderFlow {
    return this.isPurchaseFlow ? 'PURCHASE' : 'MANUFACTURING';
  }

  protected canSelectForPurchaseOrder(component: ProcurementComponent): boolean {
    return !this.savedPurchaseOrderFor(component)
      && component.purchaseOrderStatus !== 'RELEASED'
      && component.storeStatus !== 'PENDING'
      && component.storeStatus !== 'AVAILABLE';
  }

  protected canRequestStoreCheck(component: ProcurementComponent): boolean {
    return this.isPurchaseFlow
      && component.storeStatus !== 'PENDING'
      && component.storeStatus !== 'AVAILABLE'
      && component.purchaseOrderStatus !== 'RELEASED'
      && !this.savedPurchaseOrderFor(component)
      && !this.isEditing(component)
      && !this.savingIds().has(component.designPartId)
      && !this.saving()
      && !this.storeCheckingIds().has(component.designPartId);
  }

  protected storeStatusLabel(status: StoreStatus): string {
    switch (status) {
      case 'NOT_CHECKED':
        return 'Not checked';
      case 'PENDING':
        return 'Pending store check';
      case 'AVAILABLE':
        return 'Available in store';
      case 'NOT_AVAILABLE':
        return 'Not available in store';
    }
  }

  protected storeStatusClass(status: StoreStatus): string {
    switch (status) {
      case 'NOT_CHECKED':
        return 'status-badge status-not-requested';
      case 'PENDING':
        return 'status-badge status-requested';
      case 'AVAILABLE':
        return 'status-badge status-ok';
      case 'NOT_AVAILABLE':
        return 'status-badge status-not-ok';
    }
  }

  protected storeCheckActionLabel(component: ProcurementComponent): string {
    switch (component.storeStatus) {
      case 'PENDING':
        return 'Store Check Pending';
      case 'AVAILABLE':
        return 'Available in Store';
      case 'NOT_AVAILABLE':
        return 'Check Store Again';
      case 'NOT_CHECKED':
        return 'Store Check';
    }
  }

  protected requestStoreCheck(component: ProcurementComponent): void {
    if (!this.canRequestStoreCheck(component)) {
      return;
    }
    this.storeCheckingIds.update((ids) => new Set([...ids, component.designPartId]));
    this.error.set('');
    this.message.set('');
    const request = this.isElectricalFlow
      ? this.operationsService.requestElectricalPurchaseStoreCheck(this.projectId, component.designPartId)
      : this.operationsService.requestPurchaseStoreCheck(this.projectId, component.designPartId);
    request.subscribe({
      next: (updated) => {
        this.storeCheckingIds.update((ids) => {
          const next = new Set(ids);
          next.delete(component.designPartId);
          return next;
        });
        this.components.update((components) => components.map((item) =>
          item.designPartId === updated.designPartId ? updated : item));
        this.selectedPartIds.update((ids) => ids.filter((id) => id !== component.designPartId));
        this.message.set(`Store check requested for ${updated.partNumber}. It is now in the Stock queue.`);
      },
      error: (error: unknown) => {
        this.storeCheckingIds.update((ids) => {
          const next = new Set(ids);
          next.delete(component.designPartId);
          return next;
        });
        this.error.set(this.describeError(error, `Unable to request a store check for ${component.partNumber}.`));
      },
    });
  }

  protected savedPurchaseOrderFor(component: ProcurementComponent): PurchaseOrderDocument | undefined {
    return this.purchaseOrderDocuments().find((document) =>
      document.componentIds.includes(component.designPartId));
  }

  protected willReleaseSavedOrder(
    component: ProcurementComponent,
    draft: ProcurementWorkflowRequest = this.draftFor(component),
  ): boolean {
    return draft.purchaseOrderStatus === 'RELEASED'
      && this.savedPurchaseOrderFor(component)?.status === 'DRAFT';
  }

  protected purchaseOrderRequirements(component: ProcurementComponent): string[] {
    const requirements: string[] = [];
    if (component.supplierId === null) {
      requirements.push('assign a supplier');
    }
    if (component.quotationStatus !== 'RECEIVED') {
      requirements.push('mark the quotation as received');
    }
    if (!component.quotationNumber?.trim()) {
      requirements.push('enter a quotation number');
    }
    if (component.quotationPrice === null || component.quotationPrice < 0) {
      requirements.push('enter a valid quotation price');
    }
    if (component.negotiationPrice === null || component.negotiationPrice < 0) {
      requirements.push('enter a valid negotiated price');
    }
    return requirements;
  }

  protected purchaseOrderSelectionHint(component: ProcurementComponent): string {
    if (component.storeStatus === 'PENDING') {
      return 'A store check is pending; complete it before creating a purchase order.';
    }
    if (component.storeStatus === 'AVAILABLE') {
      return 'This part is available in store and is no longer available for purchase.';
    }
    const savedOrder = this.savedPurchaseOrderFor(component);
    if (savedOrder) {
      return `Already included in saved ${this.flowLabel.toLowerCase()} order ${savedOrder.poNumber}.`;
    }
    if (component.purchaseOrderStatus === 'RELEASED') {
      return `Already released on a ${this.flowLabel.toLowerCase()} order.`;
    }
    return 'Finish editing this component before selecting it.';
  }

  protected isComponentSelected(component: ProcurementComponent): boolean {
    return this.selectedPartIds().includes(component.designPartId);
  }

  protected toggleComponentSelection(component: ProcurementComponent): void {
    if (!this.canSelectForPurchaseOrder(component)) {
      return;
    }
    this.selectedPartIds.update((ids) => ids.includes(component.designPartId)
      ? ids.filter((id) => id !== component.designPartId)
      : [...ids, component.designPartId]);
  }

  protected toggleVisibleSelection(): void {
    const visibleIds = this.selectableFilteredComponents().map((component) => component.designPartId);
    const visibleSet = new Set(visibleIds);
    this.selectedPartIds.update((ids) => this.allVisibleSelectableSelected()
      ? ids.filter((id) => !visibleSet.has(id))
      : [...new Set([...ids, ...visibleIds])]);
  }

  protected openPurchaseOrderReview(): void {
    if (this.selectedComponents().length === 0 || this.creatingPurchaseOrders()) {
      return;
    }
    const quotationReferences: Record<number, string> = {};
    const hsnSacByComponent: Record<number, string> = {};
    for (const group of this.groupedSelectedComponents()) {
      if (group.supplierId !== null) {
        quotationReferences[group.supplierId] = [...new Set(group.components
          .map((component) => component.quotationNumber?.trim())
          .filter((quote): quote is string => !!quote))]
          .join(', ');
      }
      for (const component of group.components) {
        hsnSacByComponent[component.designPartId] = '';
      }
    }
    this.poDraft = {
      ...this.emptyPurchaseOrderDraft(),
      quotationReferences,
      hsnSacByComponent,
    };
    const supplierIds = [...new Set(this.groupedSelectedComponents()
      .map((group) => group.supplierId)
      .filter((supplierId): supplierId is number => supplierId !== null))];
    this.supplierDetails.set({});
    this.loadingSupplierDetails.set(supplierIds.length > 0);
    this.reviewOpen.set(true);
    this.error.set('');
    if (supplierIds.length > 0) {
      forkJoin(supplierIds.map((supplierId) => this.suppliersService.get(supplierId))).subscribe({
        next: (suppliers) => {
          this.supplierDetails.set(Object.fromEntries(suppliers.map((supplier) => [supplier.id, supplier])));
          this.loadingSupplierDetails.set(false);
        },
        error: (error: unknown) => {
          this.loadingSupplierDetails.set(false);
          this.error.set(this.describeError(
            error, `Unable to load supplier details for the ${this.flowLabel.toLowerCase()} order.`));
        },
      });
    }
  }

  protected purchaseOrderSupplierRequirements(group: {
    supplierId: number | null;
    supplierName: string;
    components: ProcurementComponent[];
    total: number;
  }): string[] {
    if (group.supplierId === null) {
      return ['assign a supplier'];
    }
    const supplier = this.supplierDetails()[group.supplierId];
    if (!supplier) {
      return this.loadingSupplierDetails() ? [] : ['load supplier details'];
    }
    const missing: string[] = [];
    if (!supplier.address?.trim()) missing.push('address');
    if (!supplier.phone?.trim()) missing.push('phone');
    if (!supplier.email?.trim()) missing.push('email');
    if (!supplier.gstin?.trim()) missing.push('GSTIN/UIN');
    return missing;
  }

  protected closePurchaseOrderReview(): void {
    if (!this.creatingPurchaseOrders()) {
      this.reviewOpen.set(false);
    }
  }

  protected openManagePurchaseOrderParts(savedOrder: PurchaseOrderDocument): void {
    if (savedOrder.status !== 'DRAFT') {
      return;
    }
    this.managingOrder = savedOrder;
    this.manageSelectedPartIds = [...savedOrder.componentIds];
    this.managePartsOpen.set(true);
    this.error.set('');
  }

  protected closeManagePurchaseOrderParts(): void {
    if (!this.savingManageParts()) {
      this.managePartsOpen.set(false);
      this.managingOrder = null;
      this.manageSelectedPartIds = [];
    }
  }

  protected toggleManagedPurchaseOrderPart(componentId: number, selected: boolean): void {
    this.manageSelectedPartIds = selected
      ? [...new Set([...this.manageSelectedPartIds, componentId])]
      : this.manageSelectedPartIds.filter((id) => id !== componentId);
  }

  protected managedPurchaseOrderParts(order: PurchaseOrderDocument): ProcurementComponent[] {
    return this.components().filter((component) =>
      order.componentIds.includes(component.designPartId));
  }

  protected availablePurchaseOrderParts(order: PurchaseOrderDocument): ProcurementComponent[] {
    const includedComponents = this.managedPurchaseOrderParts(order);
    const supplierId = includedComponents[0]?.supplierId
      ?? this.components().find((component) =>
        order.componentIds.includes(component.designPartId))?.supplierId
      ?? null;
    return this.components().filter((component) =>
      component.supplierId === supplierId
      && !order.componentIds.includes(component.designPartId)
      && !this.savedPurchaseOrderFor(component)
      && component.purchaseOrderStatus !== 'RELEASED'
      && this.purchaseOrderRequirements(component).length === 0);
  }

  protected saveManagedPurchaseOrderParts(): void {
    if (!this.managingOrder || this.savingManageParts()
      || this.manageSelectedPartIds.length === 0) {
      return;
    }
    const order = this.managingOrder;
    this.savingManageParts.set(true);
    this.error.set('');
    this.message.set('');
    this.operationsService.updatePurchaseOrderParts(
      this.projectId,
      this.purchaseOrderDiscipline,
      this.purchaseOrderFlow,
      order.id,
      this.manageSelectedPartIds,
    ).subscribe({
      next: (updated) => {
        this.purchaseOrderDocuments.update((documents) =>
          documents.map((document) => document.id === updated.id ? updated : document));
        this.savingManageParts.set(false);
        this.managePartsOpen.set(false);
        this.managingOrder = null;
        this.manageSelectedPartIds = [];
        this.message.set(`${updated.poNumber} parts updated.`);
        this.loadComponents();
      },
      error: (error: unknown) => {
        this.savingManageParts.set(false);
        this.error.set(this.describeError(error, 'Unable to update the purchase order parts.'));
      },
    });
  }

  protected savePurchaseOrderDrafts(): void {
    const componentIds = this.selectedComponents().map((component) => component.designPartId);
    if (componentIds.length === 0 || this.creatingPurchaseOrders()
      || !this.selectedComponentsReady() || !this.selectedSuppliersReady()) {
      return;
    }
    this.creatingPurchaseOrders.set(true);
    this.error.set('');
    this.message.set('');
    this.operationsService.createPurchaseOrderDrafts(
      this.projectId, this.purchaseOrderDiscipline, this.purchaseOrderFlow,
      { ...this.poDraft, componentIds },
    ).subscribe({
      next: (documents) => {
        this.purchaseOrderDocuments.update((existing) => [...documents, ...existing]);
        this.selectedPartIds.set([]);
        this.reviewOpen.set(false);
        this.creatingPurchaseOrders.set(false);
        this.message.set(documents.length === 1
          ? `Draft ${documents[0].poNumber} saved to Documents.`
          : `${documents.length} supplier orders saved to Documents.`);
      },
      error: (error: unknown) => {
        this.creatingPurchaseOrders.set(false);
        this.error.set(this.describeError(
          error, `Unable to save the ${this.flowLabel.toLowerCase()} order draft.`));
      },
    });
  }

  protected selectedAmount(): number {
    return this.selectedComponents().reduce((total, component) => total + this.purchaseOrderAmount(component), 0);
  }

  protected purchaseOrderAmount(component: ProcurementComponent): number {
    return component.quantity * (component.negotiationPrice ?? 0);
  }

  protected startEditing(component: ProcurementComponent): void {
    if (component.storeStatus === 'AVAILABLE'
      || this.isEditing(component) || this.savingIds().has(component.designPartId)) {
      return;
    }
    this.editingPoIds.update((ids) => {
      const next = new Set(ids);
      next.delete(component.designPartId);
      return next;
    });
    this.editingDrafts.update((drafts) => ({
      ...drafts,
      [component.designPartId]: {
        quantity: component.quantity,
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
      },
    }));
    this.error.set('');
    this.message.set('');
  }

  protected startPoEditing(component: ProcurementComponent): void {
    if (component.storeStatus === 'AVAILABLE'
      || !this.savedPurchaseOrderFor(component) || this.isEditing(component)
      || this.savingIds().has(component.designPartId)) {
      return;
    }
    this.startEditing(component);
    this.editingPoIds.update((ids) => new Set([...ids, component.designPartId]));
  }

  protected cancelEditing(component: ProcurementComponent): void {
    this.editingDrafts.update((drafts) => {
      const next = { ...drafts };
      delete next[component.designPartId];
      return next;
    });
    this.editingPoIds.update((ids) => {
      const next = new Set(ids);
      next.delete(component.designPartId);
      return next;
    });
    this.error.set('');
  }

  protected draftFor(component: ProcurementComponent): ProcurementWorkflowRequest {
    return this.editingDrafts()[component.designPartId] ?? this.emptyDraft();
  }

  protected updateQuotationStatus(component: ProcurementComponent, status: QuotationStatus): void {
    const draft = this.draftFor(component);
    if (status !== 'NOT_REQUESTED' && draft.supplierId === null) {
      this.error.set('Select a supplier before updating quotation status.');
      return;
    }
    draft.quotationStatus = status;
    if (status === 'NOT_REQUESTED') {
      draft.quotationNumber = null;
      draft.quotationRequestedDate = null;
      draft.quotationReceivedDate = null;
      draft.quotationPrice = null;
      draft.negotiationPrice = null;
    } else if (status === 'REQUESTED') {
      draft.quotationRequestedDate = this.today();
      draft.quotationNumber = null;
      draft.quotationReceivedDate = null;
      draft.quotationPrice = null;
      draft.negotiationPrice = null;
    } else if (status === 'RECEIVED') {
      draft.quotationRequestedDate ??= this.today();
      draft.quotationReceivedDate = this.today();
    }
  }

  protected updatePurchaseOrderStatus(component: ProcurementComponent, status: PurchaseOrderStatus): void {
    const draft = this.draftFor(component);
    draft.purchaseOrderStatus = status;
    if (status === 'RELEASED') {
      draft.purchaseOrderReleasedDate = this.today();
    } else {
      draft.purchaseOrderReleasedDate = null;
    }
  }

  protected canReleasePurchaseOrderFor(component: ProcurementComponent): boolean {
    const draft = this.draftFor(component);
    if (draft.quotationStatus !== 'RECEIVED'
      || component.storeStatus === 'PENDING'
      || component.storeStatus === 'AVAILABLE') {
      return false;
    }
    return !!draft.quotationNumber?.trim()
      && this.isValidPrice(draft.quotationPrice)
      && this.isValidPrice(draft.negotiationPrice);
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

  protected setSupplier(component: ProcurementComponent, supplier: SupplierSuggestion | null): void {
    this.editingDrafts.update((drafts) => {
      const current = drafts[component.designPartId] ?? this.draftFor(component);
      const supplierId = supplier?.id ?? null;
      const supplierChanged = current.supplierId !== supplierId;
      return {
        ...drafts,
        [component.designPartId]: {
          ...current,
          supplierId,
          supplierName: supplier?.name ?? null,
          ...(supplierChanged ? {
            quotationStatus: 'NOT_REQUESTED' as const,
            quotationNumber: null,
            quotationRequestedDate: null,
            quotationReceivedDate: null,
            quotationPrice: null,
            negotiationPrice: null,
            finalPrice: null,
          } : {}),
        },
      };
    });
  }

  protected openSupplierForm(name: string, component: ProcurementComponent): void {
    this.supplierTargetPartId.set(component.designPartId);
    this.supplierNameSeed.set(name);
    this.supplierFormError.set('');
    this.supplierFormOpen.set(true);
  }

  protected closeSupplierForm(): void {
    if (!this.savingSupplier()) {
      this.supplierFormOpen.set(false);
      this.supplierFormError.set('');
      this.supplierTargetPartId.set(null);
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
        const targetId = this.supplierTargetPartId();
        const component = this.components().find((item) => item.designPartId === targetId);
        if (component) {
          this.setSupplier(component, supplier);
        }
        this.supplierFormOpen.set(false);
        this.supplierTargetPartId.set(null);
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
    return Object.prototype.hasOwnProperty.call(this.editingDrafts(), component.designPartId);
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

  protected reviewSavedPurchaseOrder(component: ProcurementComponent): void {
    const savedOrder = this.savedPurchaseOrderFor(component);
    if (!savedOrder) {
      return;
    }
    const popup = window.open('about:blank', '_blank');
    if (!popup) {
      this.error.set('Allow pop-ups to preview this purchase order PDF.');
      return;
    }
    popup.opener = null;
    this.error.set('');
    this.message.set('');
    this.operationsService.purchaseOrderPdf(
      this.projectId, this.purchaseOrderDiscipline, this.purchaseOrderFlow, savedOrder.id,
    ).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        popup.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: unknown) => {
        popup.close();
        this.error.set(this.describeError(error, 'Unable to open the saved purchase order PDF.'));
      },
    });
  }

  private refreshPurchaseOrder(savedOrder: PurchaseOrderDocument): void {
    this.saving.set(true);
    this.operationsService.refreshPurchaseOrder(
      this.projectId, this.purchaseOrderDiscipline, this.purchaseOrderFlow, savedOrder.id,
    ).subscribe({
      next: (updated) => {
        this.purchaseOrderDocuments.update((documents) =>
          documents.map((document) => document.id === updated.id ? updated : document));
        this.saving.set(false);
        this.message.set(`${updated.poNumber} updated with the latest quantity and price.`);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(error, 'The workflow was saved but the purchase order PDF could not be updated.'));
      },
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

  protected saveWorkflow(component: ProcurementComponent): void {
    const designPartId = component.designPartId;
    if (!this.isEditing(component) || this.savingIds().has(designPartId)) {
      return;
    }
    const draft = this.draftFor(component);
    const workflowRequest = { ...draft, quantity: component.quantity };
    if (draft.quotationStatus !== 'NOT_REQUESTED' && !draft.quotationRequestedDate) {
      this.error.set('Enter the date the supplier quotation was requested.');
      return;
    }
    if (draft.quotationStatus === 'RECEIVED' && !draft.quotationReceivedDate) {
      this.error.set('Enter the date the supplier quotation was received.');
      return;
    }
    if (draft.purchaseOrderStatus === 'RELEASED' && !draft.purchaseOrderReleasedDate) {
      this.error.set(`Enter the ${this.flowLabel.toLowerCase()} order release date.`);
      return;
    }
    if (this.willReleaseSavedOrder(component, draft)) {
      if (this.hasUnsavedWorkflowChanges(component, draft)) {
        this.error.set('Save other workflow changes before releasing the saved purchase order.');
        return;
      }
      const savedOrder = this.savedPurchaseOrderFor(component);
      if (savedOrder) {
        this.releaseSavedOrder(savedOrder);
        return;
      }
    }
    this.savingIds.update((ids) => new Set([...ids, designPartId]));
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    const update = this.flowType === 'purchase'
      ? this.operationsService.updatePurchaseComponent(this.projectId, designPartId, workflowRequest)
      : this.flowType === 'manufacturing'
        ? this.operationsService.updateManufacturingComponent(this.projectId, designPartId, workflowRequest)
        : this.flowType === 'electricalPurchase'
          ? this.operationsService.updateElectricalPurchaseComponent(this.projectId, designPartId, workflowRequest)
          : this.operationsService.updateElectricalManufacturingComponent(this.projectId, designPartId, workflowRequest);
    update.subscribe({
      next: (updated) => {
        this.components.update((components) => components.map((component) =>
          component.designPartId === updated.designPartId ? updated : component));
        const isPoEdit = this.editingPoIds().has(updated.designPartId);
        this.editingDrafts.update((drafts) => {
          const next = { ...drafts };
          delete next[updated.designPartId];
          return next;
        });
        this.editingPoIds.update((ids) => {
          const next = new Set(ids);
          next.delete(updated.designPartId);
          return next;
        });
        this.savingIds.update((ids) => {
          const next = new Set(ids);
          next.delete(updated.designPartId);
          return next;
        });
        this.saving.set(false);
        if (isPoEdit) {
          const savedOrder = this.savedPurchaseOrderFor(updated);
          if (savedOrder) {
            this.refreshPurchaseOrder(savedOrder);
          } else {
            this.message.set(`Workflow saved for ${updated.partNumber}.`);
          }
        } else {
          this.message.set(`Workflow saved for ${updated.partNumber}.`);
        }
      },
      error: (error: unknown) => {
        this.savingIds.update((ids) => {
          const next = new Set(ids);
          next.delete(designPartId);
          return next;
        });
        this.saving.set(false);
        this.error.set(this.describeError(error, 'Unable to save the component workflow.'));
      },
    });
  }

  private hasUnsavedWorkflowChanges(
    component: ProcurementComponent,
    draft: ProcurementWorkflowRequest,
  ): boolean {
    return draft.supplierId !== component.supplierId
      || draft.supplierName !== component.supplierName
      || draft.quotationStatus !== (component.quotationStatus ?? 'NOT_REQUESTED')
      || draft.quotationNumber !== component.quotationNumber
      || draft.quotationRequestedDate !== component.quotationRequestedDate
      || draft.quotationReceivedDate !== component.quotationReceivedDate
      || draft.quotationPrice !== component.quotationPrice
      || draft.negotiationPrice !== component.negotiationPrice
      || draft.leadTimeDays !== component.leadTimeDays;
  }

  private releaseSavedOrder(document: PurchaseOrderDocument): void {
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.operationsService.releasePurchaseOrder(
      this.projectId, this.purchaseOrderDiscipline, this.purchaseOrderFlow, document.id,
    ).subscribe({
      next: (released) => {
        this.purchaseOrderDocuments.update((documents) => documents.map((item) =>
          item.id === released.id ? released : item));
        this.editingDrafts.update((drafts) => {
          const next = { ...drafts };
          for (const id of released.componentIds) {
            delete next[id];
          }
          return next;
        });
        this.savingIds.update((ids) => {
          const next = new Set(ids);
          for (const id of released.componentIds) {
            next.delete(id);
          }
          return next;
        });
        this.saving.set(false);
        this.message.set(
          `${released.poNumber} released. All ${released.lineCount} parts on it are now marked released.`);
        this.loadComponents();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.describeError(
          error, `Unable to release the ${this.flowLabel.toLowerCase()} order ${document.poNumber}.`));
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
    const editRequestQueue = this.supportsDesignPartEditRequests
      ? this.designsService.partEditRequestsForReview(
        this.projectId,
        this.flowType === 'purchase' ? 'PURCHASE' : 'MANUFACTURE',
      )
      : of({ canReview: false, requests: [] });
    forkJoin({
      project: this.projectsService.getProject(this.projectId),
      components,
      editRequestQueue,
      documents: this.operationsService.purchaseOrderDocuments(
        this.projectId, this.purchaseOrderDiscipline, this.purchaseOrderFlow),
    }).subscribe({
      next: (result) => {
        this.project.set(result.project);
        this.components.set(result.components);
        this.designPartEditRequests.set(result.editRequestQueue.requests);
        this.canReviewDesignPartEditRequests.set(result.editRequestQueue.canReview);
        this.purchaseOrderDocuments.set(result.documents);
        this.selectedPartIds.set([]);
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
      quantity: 1,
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

  private emptyPurchaseOrderDraft(): PurchaseOrderCreateRequest {
    return {
      componentIds: [],
      orderDate: this.today(),
      quotationReferences: {},
      hsnSacByComponent: {},
      paymentTerms: 'Before Dispatch',
      dispatchThrough: '',
      deliveryTerms: 'Ex-Works',
      dueDate: null,
      unitOfMeasure: 'NOS',
      termsAndConditions: 'GST Applicable\n\nSubject to Jurisdiction only.',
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
  imports: [DecimalPipe, FormsModule, RouterLink, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class PurchaseComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'purchase' as const;
}

@Component({
  selector: 'app-manufacturing-components-page',
  imports: [DecimalPipe, FormsModule, RouterLink, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ManufacturingComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'manufacturing' as const;
}

@Component({
  selector: 'app-electrical-purchase-components-page',
  imports: [DecimalPipe, FormsModule, RouterLink, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ElectricalPurchaseComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'electricalPurchase' as const;
}

@Component({
  selector: 'app-electrical-manufacturing-components-page',
  imports: [DecimalPipe, FormsModule, RouterLink, SupplierAutocompleteComponent, SupplierFormComponent],
  templateUrl: './procurement-components.page.html',
  styleUrl: './operational-components.page.scss',
})
export class ElectricalManufacturingComponentsPage extends ProcurementComponentsPageBase {
  protected override readonly flowType = 'electricalManufacturing' as const;
}
