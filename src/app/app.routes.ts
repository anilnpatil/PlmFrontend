import { Routes } from '@angular/router';
import { AccessDeniedPage } from './features/auth/access-denied.page';
import { authGuard } from './features/auth/auth.guard';
import { LoginPage } from './features/auth/login.page';
import { RegisterPage } from './features/auth/register.page';
import { AccountPage } from './features/auth/account.page';
import { UsersPage } from './features/admin/users/users.page';
import { RolesPage } from './features/admin/roles/roles.page';
import { ProjectsPage } from './features/projects/projects.page';
import { DesignPartsPage } from './features/designs/design-part/design-parts.page';
import { DesignProjectsDashboardPage } from './features/designs/design-dashboard/design-dashboard.page';
import { DesignFileRootsPage } from './features/designs/file-roots/design-file-roots.page';
import { ModuleDashboardPage } from './features/modules/module-dashboard.page';
import { ElectricalDashboardPage } from './features/electrical/electrical-dashboard.page';
import { ElectricalAssemblyPage } from './features/electrical/electrical-assembly.page';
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
  { path: 'register', component: RegisterPage },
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
      { path: 'account', component: AccountPage },
      {
        path: 'edit-request-history/:projectId',
        loadComponent: () => import('./features/designs/edit-request-history/project-edit-request-history.page')
          .then((module) => module.ProjectEditRequestHistoryPage),
      },
      {
        path: 'edit-request-history',
        loadComponent: () => import('./features/designs/edit-request-history/edit-request-history.page')
          .then((module) => module.EditRequestHistoryPage),
      },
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
          { path: 'sourcing', component: ElectricalManufacturingComponentsPage },
          {
            path: 'receiving',
            redirectTo: '/projects/:projectId/receiving',
            pathMatch: 'full',
          },
          {
            path: 'quality',
            loadComponent: () => import('./features/electrical/electrical-quality.page')
              .then((module) => module.ElectricalQualityPage),
          },
          { path: 'stock', component: ProjectStockPage },
          { path: 'assembly', component: ElectricalAssemblyPage },
        ],
      },
      { path: 'projects/:projectId/purchase', component: PurchaseComponentsPage },
      { path: 'projects/:projectId/manufacturing', component: ManufacturingComponentsPage },
      { path: 'projects/:projectId/sourcing', component: ManufacturingComponentsPage },
      { path: 'projects/:projectId/stock', component: ProjectStockPage },
      {
        path: 'projects/:projectId/receiving',
        loadComponent: () => import('./features/receiving/project-receiving.page')
          .then((module) => module.ProjectReceivingPage),
      },
      { path: 'projects/:projectId/store', redirectTo: '/projects/:projectId/receiving', pathMatch: 'full' },
      {
        path: 'projects/:projectId/quality',
        loadComponent: () => import('./features/operations/project-store.page')
          .then((module) => module.ProjectQualityPage),
      },
      {
        path: 'projects/:projectId/assembly',
        loadComponent: () => import('./features/operations/assembly-components.page')
          .then((module) => module.AssemblyComponentsPage),
      },
      {
        path: 'projects/:projectId/controls',
        loadComponent: () => import('./features/controls/controls.component')
          .then((module) => module.ControlsPage),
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
      { path: 'features/sourcing', component: ProjectOperationsPage, data: { workflow: 'manufacturing' } },
      { path: 'features/receiving', component: ProjectOperationsPage, data: { workflow: 'receiving' } },
      { path: 'features/quality', component: ProjectOperationsPage, data: { workflow: 'quality' } },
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
