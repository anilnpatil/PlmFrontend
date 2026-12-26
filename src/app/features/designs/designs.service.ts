import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environment';

export interface DesignPermissions {
  canCreateAssembly: boolean;
  canUpdateAssemblies: boolean;
  canCreatePart: boolean;
  canReadParts: boolean;
  canUpdateParts: boolean;
}

export interface DesignPart {
  id: number;
  mainAssemblyId: number | null;
  subAssemblyId: number | null;
  partNumber: string;
  partName: string;
  quantity: number;
  description: string | null;
  make: string | null;
  modeOfPurchase: ModeOfPurchase;
  partStatus: PartStatus;
  createdBy: string;
  filePath: string | null;
  startDate: string | null;
  completedDate: string | null;
  createdAt: string;
  version: number;
}

export type ModeOfPurchase = 'PURCHASE' | 'MANUFACTURE' | 'STOCK';
export type PartStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'READY_TO_PURCHASE' | 'AVAILABLE_IN_STOCK';
export type DesignPartEditRequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CONSUMED'
  | 'EXPIRED';
export type DesignPartEditDecision = 'APPROVE' | 'REJECT';

export interface DesignPartEditRequest {
  id: number;
  designPartId: number;
  partNumber: string;
  partName: string;
  mainAssemblyNumber: string;
  mainAssemblyName: string;
  subAssemblyNumber: string | null;
  subAssemblyName: string | null;
  modeOfPurchase: ModeOfPurchase;
  requestedBy: string;
  reason: string;
  status: DesignPartEditRequestStatus;
  requestedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
}

export interface DesignPartEditRequestQueue {
  canReview: boolean;
  requests: DesignPartEditRequest[];
}

export interface DesignSubAssembly {
  id: number;
  mainAssemblyId: number;
  assemblyNumber: string;
  name: string;
  description: string | null;
  createdBy: string;
  createdAt: string;
  parts: DesignPart[];
}

export interface DesignMainAssembly {
  id: number;
  projectId: number;
  assemblyNumber: string;
  name: string;
  description: string | null;
  createdBy: string;
  createdAt: string;
  parts: DesignPart[];
  subAssemblies: DesignSubAssembly[];
}

export interface DesignWorkspace {
  mainAssemblies: DesignMainAssembly[];
  permissions: DesignPermissions;
}

export interface DesignFileBrowserEntry {
  name: string;
  relativePath: string;
  directory: boolean;
  fullPath: string | null;
}

export interface DesignFileBrowserRoot {
  id: number;
  name: string;
  path: string;
}

export interface DesignFileRoot {
  id: number;
  name: string;
  path: string;
}

export type DesignFileRootType = 'MECHANICAL' | 'ELECTRICAL';

export interface DesignFileRootsResponse {
  roots: DesignFileRoot[];
  canManage: boolean;
}

export interface DesignFileBrowserResponse {
  roots: DesignFileBrowserRoot[];
  selectedRootId: number;
  currentDirectory: string;
  parentDirectory: string | null;
  entries: DesignFileBrowserEntry[];
}

export interface AssemblyRequest {
  assemblyNumber: string;
  name: string;
  description: string;
}

export interface DesignPartRequest {
  mainAssemblyId: number | null;
  subAssemblyId: number | null;
  partNumber: string;
  partName: string;
  quantity: number;
  description: string;
  make: string;
  modeOfPurchase: ModeOfPurchase;
  partStatus: PartStatus;
  filePath: string;
  startDate: string | null;
  completedDate: string | null;
  version: number | null;
}

@Injectable({ providedIn: 'root' })
export class DesignsService {
  private readonly http = inject(HttpClient);

  workspace(projectId: number): Observable<DesignWorkspace> {
    return this.http.get<DesignWorkspace>(`${this.projectUrl(projectId)}/workspace`);
  }

  createMainAssembly(projectId: number, request: AssemblyRequest): Observable<DesignMainAssembly> {
    return this.http.post<DesignMainAssembly>(
      `${this.projectUrl(projectId)}/main-assemblies`,
      request,
    );
  }

  createSubAssembly(
    projectId: number,
    mainAssemblyId: number,
    request: AssemblyRequest,
  ): Observable<DesignSubAssembly> {
    return this.http.post<DesignSubAssembly>(
      `${this.projectUrl(projectId)}/main-assemblies/${mainAssemblyId}/sub-assemblies`,
      request,
    );
  }

  updateMainAssembly(
    projectId: number,
    mainAssemblyId: number,
    request: AssemblyRequest,
  ): Observable<DesignMainAssembly> {
    return this.http.put<DesignMainAssembly>(
      `${this.projectUrl(projectId)}/main-assemblies/${mainAssemblyId}`,
      request,
    );
  }

  deleteMainAssembly(projectId: number, mainAssemblyId: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/main-assemblies/${mainAssemblyId}`);
  }

  updateSubAssembly(
    projectId: number,
    subAssemblyId: number,
    request: AssemblyRequest,
  ): Observable<DesignSubAssembly> {
    return this.http.put<DesignSubAssembly>(
      `${this.projectUrl(projectId)}/sub-assemblies/${subAssemblyId}`,
      request,
    );
  }

  deleteSubAssembly(projectId: number, subAssemblyId: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/sub-assemblies/${subAssemblyId}`);
  }

  createPart(projectId: number, request: DesignPartRequest): Observable<DesignPart> {
    return this.http.post<DesignPart>(`${this.projectUrl(projectId)}/parts`, request);
  }

  updatePart(projectId: number, partId: number, request: DesignPartRequest): Observable<DesignPart> {
    return this.http.put<DesignPart>(`${this.projectUrl(projectId)}/parts/${partId}`, request);
  }

  deletePart(projectId: number, partId: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/parts/${partId}`);
  }

  updatePartStatus(
    projectId: number,
    partId: number,
    partStatus: PartStatus,
    version: number,
  ): Observable<DesignPart> {
    return this.http.patch<DesignPart>(
      `${this.projectUrl(projectId)}/parts/${partId}/status`,
      { partStatus, version },
    );
  }

  partFile(projectId: number, partId: number, download: boolean): Observable<Blob> {
    const action = download ? '/download' : '';
    return this.http.get(`${this.projectUrl(projectId)}/parts/${partId}/file${action}`, {
      responseType: 'blob',
    });
  }

  browseServerFiles(
    projectId: number,
    rootId: number,
    path: string,
  ): Observable<DesignFileBrowserResponse> {
    return this.http.get<DesignFileBrowserResponse>(`${this.projectUrl(projectId)}/file-browser`, {
      params: { rootId, path },
    });
  }

  myPartEditRequests(projectId: number): Observable<DesignPartEditRequest[]> {
    return this.http.get<DesignPartEditRequest[]>(
      `${this.projectUrl(projectId)}/parts/edit-requests/mine`,
    );
  }

  partEditRequestHistory(projectId: number): Observable<DesignPartEditRequest[]> {
    return this.http.get<DesignPartEditRequest[]>(
      `${this.projectUrl(projectId)}/part-edit-requests/history`,
    );
  }

  requestPartEdit(projectId: number, partId: number, reason: string): Observable<DesignPartEditRequest> {
    return this.http.post<DesignPartEditRequest>(
      `${this.projectUrl(projectId)}/parts/${partId}/edit-requests`,
      { reason },
    );
  }

  partEditRequestsForReview(
    projectId: number,
    mode: 'PURCHASE' | 'MANUFACTURE',
  ): Observable<DesignPartEditRequestQueue> {
    return this.http.get<DesignPartEditRequestQueue>(
      `${this.projectUrl(projectId)}/part-edit-requests`,
      { params: { mode } },
    );
  }

  reviewPartEditRequest(
    projectId: number,
    requestId: number,
    decision: DesignPartEditDecision,
    comment: string,
  ): Observable<DesignPartEditRequest> {
    return this.http.patch<DesignPartEditRequest>(
      `${this.projectUrl(projectId)}/part-edit-requests/${requestId}`,
      { decision, comment },
    );
  }

  fileRoots(projectId: number): Observable<DesignFileRootsResponse> {
    return this.http.get<DesignFileRootsResponse>(`${this.projectUrl(projectId)}/file-roots`);
  }

  addFileRoot(projectId: number, path: string): Observable<DesignFileRoot> {
    return this.http.post<DesignFileRoot>(`${this.projectUrl(projectId)}/file-roots`, { path });
  }

  removeFileRoot(projectId: number, rootId: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/file-roots/${rootId}`);
  }

  private projectUrl(projectId: number): string {
    return `${environment.apiBaseUrl}/api/projects/${projectId}/designs`;
  }
}
