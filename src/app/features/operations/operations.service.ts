import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';

import { environment } from '../../environment';

export type QuotationStatus = 'NOT_REQUESTED' | 'REQUESTED' | 'RECEIVED';
export type PurchaseOrderStatus = 'NOT_RELEASED' | 'RELEASED';
export type PurchaseOrderDiscipline = 'MECHANICAL' | 'ELECTRICAL';
export type PurchaseOrderFlow = 'PURCHASE' | 'MANUFACTURING';
export type PurchaseOrderDocumentStatus = 'DRAFT' | 'RELEASED';
export type PartReceivedStatus = 'NOT_RECEIVED' | 'PARTIALLY_RECEIVED' | 'RECEIVED';
export type QualityStatus = 'PENDING' | 'OK' | 'NOT_OK' | 'REWORK';
export type ElectricalModeOfPurchase = 'PURCHASE' | 'MANUFACTURE' | 'STOCK';
export type AvailabilityStatus =
  | 'PENDING_CONFIRMATION'
  | 'AVAILABLE'
  | 'UNAVAILABLE';
export type StoreStatus = 'NOT_CHECKED' | 'PENDING' | 'AVAILABLE' | 'NOT_AVAILABLE';
export type AssemblyStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type ControlsStage =
  | 'PRE_PROGRAMMING'
  | 'HMI_DEVELOPMENT'
  | 'SPECIAL_DEVICE_CONFIGURATION_CHECKING'
  | 'IO_CHECKING'
  | 'MANUAL_MODE'
  | 'AUTO_SEQUENCE'
  | 'TESTING_THE_OPERATION'
  | 'ALARM'
  | 'DATA_LOGGING';
export type ControlsStageStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';

export interface ControlsStageRecord {
  stage: ControlsStage;
  status: ControlsStageStatus;
  startDate: string | null;
  completeDate: string | null;
}

export interface ProcurementComponent {
  designPartId: number;
  workflowId: number | null;
  partNumber: string;
  partName: string;
  make?: string | null;
  modeOfPurchase?: ElectricalModeOfPurchase;
  supplierId: number | null;
  supplierName: string | null;
  quantity: number;
  mainAssemblyNumber: string;
  mainAssemblyName: string;
  subAssemblyNumber: string | null;
  subAssemblyName: string | null;
  description: string | null;
  filePath: string | null;
  quotationStatus: QuotationStatus | null;
  quotationNumber: string | null;
  quotationRequestedDate: string | null;
  quotationReceivedDate: string | null;
  quotationPrice: number | null;
  negotiationPrice: number | null;
  finalPrice: number | null;
  currencyCode: string;
  purchaseOrderStatus: PurchaseOrderStatus | null;
  purchaseOrderReleasedDate: string | null;
  leadTimeDays: number | null;
  partReceivingDate: string | null;
  partReceivedStatus: PartReceivedStatus | null;
  storeInwardNumber: string | null;
  qualityStatus: QualityStatus | null;
  storeStatus: StoreStatus;
  storeCheckReason: string | null;
}

export interface ProcurementWorkflowRequest {
  quantity: number;
  supplierId: number | null;
  supplierName: string | null;
  quotationStatus: QuotationStatus;
  quotationNumber: string | null;
  quotationRequestedDate: string | null;
  quotationReceivedDate: string | null;
  quotationPrice: number | null;
  negotiationPrice: number | null;
  finalPrice: number | null;
  purchaseOrderStatus: PurchaseOrderStatus;
  purchaseOrderReleasedDate: string | null;
  leadTimeDays: number | null;
}

export interface PurchaseOrderCreateRequest {
  componentIds: number[];
  orderDate: string;
  quotationReferences: Record<number, string>;
  hsnSacByComponent: Record<number, string>;
  paymentTerms: string;
  dispatchThrough: string;
  deliveryTerms: string;
  dueDate: string | null;
  unitOfMeasure: string;
  termsAndConditions: string;
}

export interface PurchaseOrderDocument {
  id: number;
  poNumber: string;
  projectId: number;
  projectNumber: string;
  projectName: string;
  supplierName: string;
  discipline: PurchaseOrderDiscipline;
  workflowType: PurchaseOrderFlow;
  status: PurchaseOrderDocumentStatus;
  orderDate: string;
  totalAmount: number;
  lineCount: number;
  componentIds: number[];
  fileName: string;
  createdAt: string;
  releasedAt: string | null;
}

interface ElectricalProcurementComponent {
  electricalPartId: number;
  workflowId: number | null;
  partNumber: string;
  partName: string;
  make: string | null;
  modeOfPurchase: ElectricalModeOfPurchase;
  supplierId: number | null;
  supplierName: string | null;
  quantity: number;
  mainAssemblyNumber: string;
  mainAssemblyName: string;
  subAssemblyNumber: string | null;
  subAssemblyName: string | null;
  description: string | null;
  filePath: string | null;
  quotationStatus: QuotationStatus | null;
  quotationNumber: string | null;
  quotationRequestedDate: string | null;
  quotationReceivedDate: string | null;
  quotationPrice: number | null;
  negotiationPrice: number | null;
  finalPrice: number | null;
  currencyCode: string;
  purchaseOrderStatus: PurchaseOrderStatus | null;
  purchaseOrderReleasedDate: string | null;
  leadTimeDays: number | null;
  partReceivingDate: string | null;
  partReceivedStatus: PartReceivedStatus | null;
  storeInwardNumber: string | null;
  qualityStatus: QualityStatus | null;
  storeStatus: StoreStatus;
  storeCheckReason: string | null;
}

export interface ElectricalReceiptUpdateRequest {
  partReceivedStatus: PartReceivedStatus;
  storeInwardNumber?: string | null;
}

export interface ElectricalQualityUpdateRequest {
  qualityStatus: QualityStatus;
}

export interface PartReceiptUpdateRequest {
  partReceivedStatus: PartReceivedStatus;
  storeInwardNumber?: string | null;
}

export interface QualityUpdateRequest {
  qualityStatus: QualityStatus;
}

export interface ProjectStockComponent {
  designPartId: number;
  stockItemId: number | null;
  partNumber: string;
  partName: string;
  quantity: number;
  mainAssemblyNumber: string;
  subAssemblyNumber: string | null;
  description: string | null;
  filePath: string | null;
  totalWeightKg: number | null;
  availabilityStatus: AvailabilityStatus;
  unavailabilityReason: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  version: number | null;
  storeCheck: boolean;
}

interface ElectricalStockComponent {
  electricalPartId: number;
  stockItemId: number | null;
  partNumber: string;
  partName: string;
  quantity: number;
  mainAssemblyNumber: string;
  subAssemblyNumber: string | null;
  description: string | null;
  filePath: string | null;
  totalWeightKg: number | null;
  availabilityStatus: AvailabilityStatus;
  unavailabilityReason: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  version: number | null;
  storeCheck: boolean;
}

export interface ProjectStockUpdateRequest {
  totalWeightKg: number | null;
  available: boolean;
  unavailabilityReason: string | null;
  version: number | null;
}

export interface AssemblyComponent {
  designPartId: number;
  mainAssemblyId: number;
  mainAssemblyNumber: string;
  mainAssemblyName: string;
  subAssemblyId: number | null;
  subAssemblyNumber: string | null;
  subAssemblyName: string | null;
  partNumber: string;
  partName: string;
  filePath: string | null;
  quantity: number;
  modeOfPurchase: 'PURCHASE' | 'MANUFACTURE' | 'STOCK' | null;
  partReceivingDate: string | null;
  assemblyStartDate: string | null;
  assemblyCompleteDate: string | null;
  assemblyStatus: AssemblyStatus;
}

export interface ElectricalAssemblyComponent {
  electricalPartId: number;
  mainAssemblyId: number;
  mainAssemblyNumber: string;
  mainAssemblyName: string;
  subAssemblyId: number | null;
  subAssemblyNumber: string | null;
  subAssemblyName: string | null;
  partNumber: string;
  partName: string;
  filePath: string | null;
  quantity: number;
  modeOfPurchase: 'PURCHASE' | 'MANUFACTURE' | 'STOCK';
  partReceivingDate: string | null;
  assemblyStartDate: string | null;
  assemblyCompleteDate: string | null;
  assemblyStatus: AssemblyStatus;
}

@Injectable({ providedIn: 'root' })
export class OperationsService {
  private readonly http = inject(HttpClient);

  purchaseComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ProcurementComponent[]>(`${this.projectUrl(projectId)}/purchase/components`);
  }

  updatePurchaseComponent(
    projectId: number,
    designPartId: number,
    request: ProcurementWorkflowRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ProcurementComponent>(
      `${this.projectUrl(projectId)}/purchase/components/${designPartId}`,
      request,
    );
  }

  requestPurchaseStoreCheck(projectId: number, designPartId: number): Observable<ProcurementComponent> {
    return this.http.post<ProcurementComponent>(
      `${this.projectUrl(projectId)}/purchase/components/${designPartId}/store-check`,
      null,
    );
  }

  purchaseOrderDocuments(
    projectId: number,
    discipline: PurchaseOrderDiscipline,
    workflowType: PurchaseOrderFlow,
  ): Observable<PurchaseOrderDocument[]> {
    return this.http.get<PurchaseOrderDocument[]>(
      `${this.projectUrl(projectId)}/purchase-orders`,
      { params: { discipline, workflowType } },
    );
  }

  createPurchaseOrderDrafts(
    projectId: number,
    discipline: PurchaseOrderDiscipline,
    workflowType: PurchaseOrderFlow,
    request: PurchaseOrderCreateRequest,
  ): Observable<PurchaseOrderDocument[]> {
    return this.http.post<PurchaseOrderDocument[]>(
      `${this.projectUrl(projectId)}/purchase-orders`,
      request,
      { params: { discipline, workflowType } },
    );
  }

  purchaseOrderPdf(
    projectId: number,
    discipline: PurchaseOrderDiscipline,
    workflowType: PurchaseOrderFlow,
    documentId: number,
  ): Observable<Blob> {
    return this.http.get(
      `${this.projectUrl(projectId)}/purchase-orders/${documentId}/pdf`,
      { params: { discipline, workflowType }, responseType: 'blob' },
    );
  }

  releasePurchaseOrder(
    projectId: number,
    discipline: PurchaseOrderDiscipline,
    workflowType: PurchaseOrderFlow,
    documentId: number,
  ): Observable<PurchaseOrderDocument> {
    return this.http.post<PurchaseOrderDocument>(
      `${this.projectUrl(projectId)}/purchase-orders/${documentId}/release`,
      null,
      { params: { discipline, workflowType } },
    );
  }

  refreshPurchaseOrder(
    projectId: number,
    discipline: PurchaseOrderDiscipline,
    workflowType: PurchaseOrderFlow,
    documentId: number,
  ): Observable<PurchaseOrderDocument> {
    return this.http.post<PurchaseOrderDocument>(
      `${this.projectUrl(projectId)}/purchase-orders/${documentId}/refresh`,
      null,
      { params: { discipline, workflowType } },
    );
  }

  updatePurchaseOrderParts(
    projectId: number,
    discipline: PurchaseOrderDiscipline,
    workflowType: PurchaseOrderFlow,
    documentId: number,
    componentIds: number[],
  ): Observable<PurchaseOrderDocument> {
    return this.http.put<PurchaseOrderDocument>(
      `${this.projectUrl(projectId)}/purchase-orders/${documentId}/parts`,
      { componentIds },
      { params: { discipline, workflowType } },
    );
  }

  manufacturingComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ProcurementComponent[]>(`${this.projectUrl(projectId)}/manufacturing/components`);
  }

  updateManufacturingComponent(
    projectId: number,
    designPartId: number,
    request: ProcurementWorkflowRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ProcurementComponent>(
      `${this.projectUrl(projectId)}/manufacturing/components/${designPartId}`,
      request,
    );
  }

  projectReceivingComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ProcurementComponent[]>(`${this.projectUrl(projectId)}/receiving/components`);
  }

  updateProjectReceipt(
    projectId: number,
    designPartId: number,
    request: PartReceiptUpdateRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ProcurementComponent>(
      `${this.projectUrl(projectId)}/receiving/components/${designPartId}`,
      request,
    );
  }

  projectQualityComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ProcurementComponent[]>(`${this.projectUrl(projectId)}/quality/components`);
  }

  updateProjectQuality(
    projectId: number,
    designPartId: number,
    request: QualityUpdateRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ProcurementComponent>(
      `${this.projectUrl(projectId)}/quality/components/${designPartId}`,
      request,
    );
  }

  electricalPurchaseComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ElectricalProcurementComponent[]>(
      `${this.electricalProjectUrl(projectId)}/purchase/components`,
    ).pipe(map((items) => items.map((item) => this.toProcurementComponent(item))));
  }

  updateElectricalPurchaseComponent(
    projectId: number,
    electricalPartId: number,
    request: ProcurementWorkflowRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ElectricalProcurementComponent>(
      `${this.electricalProjectUrl(projectId)}/purchase/components/${electricalPartId}`,
      request,
    ).pipe(map((item) => this.toProcurementComponent(item)));
  }

  requestElectricalPurchaseStoreCheck(
    projectId: number,
    electricalPartId: number,
  ): Observable<ProcurementComponent> {
    return this.http.post<ElectricalProcurementComponent>(
      `${this.electricalProjectUrl(projectId)}/purchase/components/${electricalPartId}/store-check`,
      null,
    ).pipe(map((item) => this.toProcurementComponent(item)));
  }

  electricalReceivingComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ElectricalProcurementComponent[]>(
      `${this.electricalProjectUrl(projectId)}/receiving/components`,
    ).pipe(map((items) => items.map((item) => this.toProcurementComponent(item))));
  }

  updateElectricalReceipt(
    projectId: number,
    electricalPartId: number,
    request: ElectricalReceiptUpdateRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ElectricalProcurementComponent>(
      `${this.electricalProjectUrl(projectId)}/receiving/components/${electricalPartId}`,
      request,
    ).pipe(map((item) => this.toProcurementComponent(item)));
  }

  electricalQualityComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ElectricalProcurementComponent[]>(
      `${this.electricalProjectUrl(projectId)}/quality/components`,
    ).pipe(map((items) => items.map((item) => this.toProcurementComponent(item))));
  }

  updateElectricalQuality(
    projectId: number,
    electricalPartId: number,
    request: ElectricalQualityUpdateRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ElectricalProcurementComponent>(
      `${this.electricalProjectUrl(projectId)}/quality/components/${electricalPartId}`,
      request,
    ).pipe(map((item) => this.toProcurementComponent(item)));
  }

  electricalManufacturingComponents(projectId: number): Observable<ProcurementComponent[]> {
    return this.http.get<ElectricalProcurementComponent[]>(
      `${this.electricalProjectUrl(projectId)}/manufacturing/components`,
    ).pipe(map((items) => items.map((item) => this.toProcurementComponent(item))));
  }

  updateElectricalManufacturingComponent(
    projectId: number,
    electricalPartId: number,
    request: ProcurementWorkflowRequest,
  ): Observable<ProcurementComponent> {
    return this.http.put<ElectricalProcurementComponent>(
      `${this.electricalProjectUrl(projectId)}/manufacturing/components/${electricalPartId}`,
      request,
    ).pipe(map((item) => this.toProcurementComponent(item)));
  }

  projectStockComponents(projectId: number): Observable<ProjectStockComponent[]> {
    return this.http.get<ProjectStockComponent[]>(`${this.projectUrl(projectId)}/stock/components`);
  }

  updateProjectStock(
    projectId: number,
    designPartId: number,
    request: ProjectStockUpdateRequest,
  ): Observable<ProjectStockComponent> {
    return this.http.put<ProjectStockComponent>(
      `${this.projectUrl(projectId)}/stock/components/${designPartId}`,
      request,
    );
  }

  electricalStockComponents(projectId: number): Observable<ProjectStockComponent[]> {
    return this.http.get<ElectricalStockComponent[]>(
      `${this.electricalProjectUrl(projectId)}/stock/components`,
    ).pipe(map((items) => items.map((item) => this.toProjectStockComponent(item))));
  }

  updateElectricalStock(
    projectId: number,
    electricalPartId: number,
    request: ProjectStockUpdateRequest,
  ): Observable<ProjectStockComponent> {
    return this.http.put<ElectricalStockComponent>(
      `${this.electricalProjectUrl(projectId)}/stock/components/${electricalPartId}`,
      request,
    ).pipe(map((item) => this.toProjectStockComponent(item)));
  }

  assemblyComponents(projectId: number): Observable<AssemblyComponent[]> {
    return this.http.get<AssemblyComponent[]>(`${this.projectUrl(projectId)}/assembly/components`);
  }

  startAssemblyComponent(
    projectId: number,
    designPartId: number,
  ): Observable<AssemblyComponent> {
    return this.http.post<AssemblyComponent>(
      `${this.projectUrl(projectId)}/assembly/components/${designPartId}/start`,
      null,
    );
  }

  completeAssemblyComponent(
    projectId: number,
    designPartId: number,
  ): Observable<AssemblyComponent> {
    return this.http.post<AssemblyComponent>(
      `${this.projectUrl(projectId)}/assembly/components/${designPartId}/complete`,
      null,
    );
  }

  controlsStages(projectId: number): Observable<ControlsStageRecord[]> {
    return this.http.get<ControlsStageRecord[]>(`${this.projectUrl(projectId)}/controls/stages`);
  }

  updateControlsStage(
    projectId: number,
    stage: ControlsStage,
    status: ControlsStageStatus,
  ): Observable<ControlsStageRecord> {
    return this.http.put<ControlsStageRecord>(
      `${this.projectUrl(projectId)}/controls/stages/${stage}`,
      { status },
    );
  }

  electricalAssemblyComponents(projectId: number): Observable<ElectricalAssemblyComponent[]> {
    return this.http.get<ElectricalAssemblyComponent[]>(
      `${this.electricalProjectUrl(projectId)}/assembly/components`,
    );
  }

  startElectricalAssemblyComponent(
    projectId: number,
    electricalPartId: number,
  ): Observable<ElectricalAssemblyComponent> {
    return this.http.post<ElectricalAssemblyComponent>(
      `${this.electricalProjectUrl(projectId)}/assembly/components/${electricalPartId}/start`,
      null,
    );
  }

  completeElectricalAssemblyComponent(
    projectId: number,
    electricalPartId: number,
  ): Observable<ElectricalAssemblyComponent> {
    return this.http.post<ElectricalAssemblyComponent>(
      `${this.electricalProjectUrl(projectId)}/assembly/components/${electricalPartId}/complete`,
      null,
    );
  }

  private toProcurementComponent(item: ElectricalProcurementComponent): ProcurementComponent {
    return {
      ...item,
      designPartId: item.electricalPartId,
    };
  }

  private toProjectStockComponent(item: ElectricalStockComponent): ProjectStockComponent {
    return {
      ...item,
      designPartId: item.electricalPartId,
    };
  }

  private projectUrl(projectId: number): string {
    return `${environment.apiBaseUrl}/api/projects/${projectId}`;
  }

  private electricalProjectUrl(projectId: number): string {
    return `${this.projectUrl(projectId)}/electrical`;
  }
}
