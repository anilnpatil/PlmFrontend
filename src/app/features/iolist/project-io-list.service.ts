import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../environment';

export interface ProjectIoList {
  cells: string[][];
  updatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class ProjectIoListService {
  private readonly http = inject(HttpClient);
  private readonly ioListUrl = `${environment.apiBaseUrl}/api/projects`;

  getIoList(projectId: number): Observable<ProjectIoList> {
    return this.http.get<ProjectIoList>(`${this.ioListUrl}/${projectId}/io-list`);
  }

  saveIoList(projectId: number, cells: string[][]): Observable<ProjectIoList> {
    return this.http.put<ProjectIoList>(`${this.ioListUrl}/${projectId}/io-list`, { cells });
  }
}
