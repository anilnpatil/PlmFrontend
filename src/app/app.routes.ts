import { Routes } from '@angular/router';
import { AccessDeniedPage } from './features/auth/access-denied.page';
import { authGuard } from './features/auth/auth.guard';
import { LoginPage } from './features/auth/login.page';
import { UsersPage } from './features/admin/users/users.page';
import { RolesPage } from './features/admin/roles/roles.page';
import { ProjectsPage } from './features/projects/projects.page';
import { DesignPartsPage } from './features/designs/design-part/design-parts.page';
import { DesignProjectsDashboardPage } from './features/designs/design-dashboard/design-dashboard.page';
import { DesignFileRootsPage } from './features/designs/file-roots/design-file-roots.page';
import { ModuleDashboardPage } from './features/modules/module-dashboard.page';
import { ElectricalDashboardPage } from './features/electrical/electrical-dashboard.page';
import { ElectricalAssemblyPage } from './features/electrical/electrical-assembly.page';
import { ElectricalStockPage } from './features/electrical/electrical-stock.page';
import { ElectricalWorkspacePage } from './features/electrical/electrical-workspace.page';
import {
  ElectricalManufacturingComponentsPage,
  ElectricalPurchaseComponentsPage,
  ManufacturingComponentsPage,
  PurchaseComponentsPage,
} from './features/operations/procurement-components.page';
import { ProjectOperationsPage } from './features/operations/project-operations.page';
import { ProjectStockPage } from './features/operations/project-stock.page';
import { OverviewDashboardPage } from './features/overview/overview-dashboard.page';
import { MainLayoutComponent } from './layout/main-layout.component';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: 'access-denied', component: AccessDeniedPage },
  {
    path: 'admin/users',
    component: UsersPage,
    canActivate: [authGuard],
    data: { permission: 'USERS_MANAGE' },
  },
  {
    path: 'admin/roles',
    component: RolesPage,
    canActivate: [authGuard],
    data: { permission: 'ROLES_MANAGE' },
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', component: OverviewDashboardPage },
      {
        path: 'team-assignments',
        loadComponent: () => import('./features/projects/assignments/project-assignments.page')
          .then((module) => module.ProjectAssignmentsPage),
      },
      {
        path: 'projects/:projectId/assignments',
        loadComponent: () => import('./features/projects/assignments/project-assignments.page')
          .then((module) => module.ProjectAssignmentsPage),
      },
      { path: 'projects/:projectId/design-part', component: DesignPartsPage },
      {
        path: 'projects/:projectId/io-list',
        loadComponent: () => import('./features/iolist/project-io-list.page')
          .then((module) => module.ProjectIoListPage),
      },
      {
        path: 'projects/:projectId/electrical',
        children: [
          { path: '', pathMatch: 'full', component: ElectricalWorkspacePage },
          { path: 'purchase', component: ElectricalPurchaseComponentsPage },
          { path: 'manufacturing', component: ElectricalManufacturingComponentsPage },
          {
            path: 'receiving',
            loadComponent: () => import('./features/electrical/electrical-receiving.page')
              .then((module) => module.ElectricalReceivingPage),
            canActivate: [authGuard],
            data: { permission: 'ELECTRICAL_RECEIVING_READ' },
          },
          {
            path: 'quality',
            loadComponent: () => import('./features/electrical/electrical-quality.page')
              .then((module) => module.ElectricalQualityPage),
            canActivate: [authGuard],
            data: { permission: 'ELECTRICAL_QUALITY_READ' },
          },
          { path: 'stock', component: ElectricalStockPage },
          { path: 'assembly', component: ElectricalAssemblyPage },
        ],
      },
      { path: 'projects/:projectId/purchase', component: PurchaseComponentsPage },
      { path: 'projects/:projectId/manufacturing', component: ManufacturingComponentsPage },
      { path: 'projects/:projectId/stock', component: ProjectStockPage },
      {
        path: 'projects/:projectId/store',
        loadComponent: () => import('./features/operations/project-store.page')
          .then((module) => module.ProjectStorePage),
        canActivate: [authGuard],
        data: { permission: 'STORE_RECEIPT_READ' },
      },
      {
        path: 'projects/:projectId/quality',
        loadComponent: () => import('./features/operations/project-store.page')
          .then((module) => module.ProjectQualityPage),
        canActivate: [authGuard],
        data: { permission: 'PROJECT_QUALITY_READ' },
      },
      {
        path: 'projects/:projectId/assembly',
        loadComponent: () => import('./features/operations/assembly-components.page')
          .then((module) => module.AssemblyComponentsPage),
      },
      {
        path: 'suppliers',
        loadComponent: () => import('./features/suppliers/suppliers.page')
          .then((module) => module.SuppliersPage),
        canActivate: [authGuard],
        data: { permission: 'SOURCING_SUPPLIER_MANAGE' },
      },
      { path: 'design-file-roots', component: DesignFileRootsPage, data: { folderType: 'MECHANICAL' } },
      { path: 'electrical-file-roots', component: DesignFileRootsPage, data: { folderType: 'ELECTRICAL' } },
      { path: 'designs', component: DesignProjectsDashboardPage },
      { path: 'projects', component: ProjectsPage },
      {
        path: 'documents',
        loadComponent: () => import('./features/documents/document-library.page')
          .then((module) => module.DocumentLibraryPage),
      },
      { path: 'features/purchase', component: ProjectOperationsPage, data: { workflow: 'purchase' } },
      { path: 'features/manufacturing', component: ProjectOperationsPage, data: { workflow: 'manufacturing' } },
      { path: 'features/stock', component: ProjectOperationsPage, data: { workflow: 'stock' } },
      { path: 'features/assembly', component: ProjectOperationsPage, data: { workflow: 'assembly' } },
      { path: 'features/electrical', component: ElectricalDashboardPage },
      { path: 'features/controls', component: ModuleDashboardPage, data: { moduleName: 'Controls' } },
      { path: 'features/fat', component: ModuleDashboardPage, data: { moduleName: 'FAT' } },
      { path: 'features/sat', component: ModuleDashboardPage, data: { moduleName: 'SAT' } },
    ],
  },
  { path: '**', redirectTo: '' },
];
