import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environment';

export interface ElectricalPart {
  id: number;
  assemblyId: number;
  partNumber: string;
  partName: string;
  quantity: number;
  description: string | null;
  make: string | null;
  modeOfPurchase: ElectricalModeOfPurchase;
  partStatus: ElectricalPartStatus;
  createdBy: string;
  filePath: string | null;
  startDate: string | null;
  completedDate: string | null;
  createdAt: string;
  version: number;
}

export type ElectricalModeOfPurchase = 'PURCHASE' | 'MANUFACTURE' | 'STOCK';
export type ElectricalPartStatus =
  'NOT_STARTED' | 'IN_PROGRESS' | 'READY_TO_PURCHASE' | 'AVAILABLE_IN_STOCK';

export interface ElectricalFileBrowserEntry {
  name: string;
  relativePath: string;
  directory: boolean;
  fullPath: string | null;
}

export interface ElectricalFileBrowserRoot {
  id: number;
  name: string;
  path: string;
}

export interface ElectricalFileRoot {
  id: number;
  name: string;
  path: string;
}

export interface ElectricalFileRootsResponse {
  roots: ElectricalFileRoot[];
  canManage: boolean;
}

export interface ElectricalFileBrowserResponse {
  roots: ElectricalFileBrowserRoot[];
  selectedRootId: number;
  currentDirectory: string;
  parentDirectory: string | null;
  entries: ElectricalFileBrowserEntry[];
}

export interface ElectricalSubAssembly {
  id: number;
  parentAssemblyId: number;
  assemblyNumber: string;
  name: string;
  description: string | null;
  createdBy: string;
  createdAt: string;
  parts: ElectricalPart[];
}

export interface ElectricalAssembly {
  id: number;
  projectId: number;
  assemblyNumber: string;
  name: string;
  description: string | null;
  createdBy: string;
  createdAt: string;
  parts: ElectricalPart[];
  subAssemblies: ElectricalSubAssembly[];
}

export interface ElectricalWorkspace {
  assemblies: ElectricalAssembly[];
  canUpdate: boolean;
}

export interface ElectricalAssemblyRequest {
  parentAssemblyId: number | null;
  assemblyNumber: string;
  name: string;
  description: string;
}

export interface ElectricalPartRequest {
  assemblyId: number;
  partNumber: string;
  partName: string;
  quantity: number;
  description: string;
  make: string;
  modeOfPurchase: ElectricalModeOfPurchase;
  partStatus: ElectricalPartStatus;
  filePath: string;
  startDate: string | null;
  completedDate: string | null;
  version: number | null;
}

@Injectable({ providedIn: 'root' })
export class ElectricalService {
  private readonly http = inject(HttpClient);

  workspace(projectId: number): Observable<ElectricalWorkspace> {
    return this.http.get<ElectricalWorkspace>(this.projectUrl(projectId));
  }

  saveAssembly(projectId: number, request: ElectricalAssemblyRequest, id?: number): Observable<void> {
    const url = `${this.projectUrl(projectId)}/assemblies`;
    return id
      ? this.http.put<void>(`${url}/${id}`, request)
      : this.http.post<void>(url, request);
  }

  deleteAssembly(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/assemblies/${id}`);
  }

  savePart(projectId: number, request: ElectricalPartRequest, id?: number): Observable<ElectricalPart> {
    const url = `${this.projectUrl(projectId)}/parts`;
    return id
      ? this.http.put<ElectricalPart>(`${url}/${id}`, request)
      : this.http.post<ElectricalPart>(url, request);
  }

  deletePart(projectId: number, id: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/parts/${id}`);
  }

  fileRoots(projectId: number): Observable<ElectricalFileRootsResponse> {
    return this.http.get<ElectricalFileRootsResponse>(`${this.projectUrl(projectId)}/file-roots`);
  }

  addFileRoot(projectId: number, path: string): Observable<ElectricalFileRoot> {
    return this.http.post<ElectricalFileRoot>(`${this.projectUrl(projectId)}/file-roots`, { path });
  }

  removeFileRoot(projectId: number, rootId: number): Observable<void> {
    return this.http.delete<void>(`${this.projectUrl(projectId)}/file-roots/${rootId}`);
  }

  browseServerFiles(
    projectId: number,
    rootId: number,
    path: string,
  ): Observable<ElectricalFileBrowserResponse> {
    return this.http.get<ElectricalFileBrowserResponse>(`${this.projectUrl(projectId)}/file-browser`, {
      params: { rootId, path },
    });
  }

  partFile(projectId: number, partId: number, download: boolean): Observable<Blob> {
    const action = download ? '/download' : '';
    return this.http.get(`${this.projectUrl(projectId)}/parts/${partId}/file${action}`, {
      responseType: 'blob',
    });
  }

  private projectUrl(projectId: number): string {
    return `${environment.apiBaseUrl}/api/projects/${projectId}/electrical`;
  }
}
