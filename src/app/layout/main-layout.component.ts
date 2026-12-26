import { Location } from '@angular/common';
import { AfterViewInit, Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../features/auth/auth.service';
import { ProjectsService } from '../features/projects/projects.service';

type ProjectDataFlow = 'purchase' | 'manufacturing' | 'sourcing' | 'receiving' | 'stock' | 'quality'
  | 'assembly' | 'design-part' | 'electrical' | 'io-list';

interface ProjectDataRoute {
  projectId: number;
  flow: ProjectDataFlow;
}

interface DesignPartsHeaderActions {
  canCreateMainAssemblyFromHeader(): boolean;
  startMainAssemblyFromHeader(): void;
}

function isDesignPartsHeaderActions(component: unknown): component is DesignPartsHeaderActions {
  return typeof component === 'object' && component !== null
    && 'canCreateMainAssemblyFromHeader' in component
    && typeof component.canCreateMainAssemblyFromHeader === 'function'
    && 'startMainAssemblyFromHeader' in component
    && typeof component.startMainAssemblyFromHeader === 'function';
}

function projectDataRoute(url: string): ProjectDataRoute | null {
  const match = /^\/projects\/(\d+)\/(purchase|manufacturing|sourcing|receiving|stock|quality|assembly|design-part|io-list|electrical(?:\/(?:purchase|manufacturing|sourcing|receiving|quality|stock|assembly))?)$/
    .exec(url.split('?')[0]);
  if (!match) {
    return null;
  }
  const projectId = Number(match[1]);
  const routeFlow = match[2];
  if (!Number.isSafeInteger(projectId) || projectId < 1) {
    return null;
  }
  const flow: ProjectDataFlow = routeFlow.startsWith('electrical/')
    ? 'electrical'
    : routeFlow === 'purchase' || routeFlow === 'manufacturing' || routeFlow === 'sourcing' || routeFlow === 'receiving'
      || routeFlow === 'stock' || routeFlow === 'quality'
      || routeFlow === 'assembly' || routeFlow === 'design-part' || routeFlow === 'electrical'
      ? routeFlow
      : 'electrical';
  return { projectId, flow };
}

interface NavigationItem {
  label: string;
  icon: string;
  badge?: string;
  route?: string;
  permission?: string;
}

interface NavigationGroup {
  label: string;
  items: NavigationItem[];
}

@Component({
  selector: 'app-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
})
export class MainLayoutComponent implements AfterViewInit, OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly location = inject(Location);
  private readonly projectsService = inject(ProjectsService);
  private readonly router = inject(Router);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileMenuOpen = signal(false);
  protected readonly activeTitle = signal('Overview');
  protected readonly projectHeaderId = signal<number | null>(null);
  protected readonly projectHeaderFlow = signal<ProjectDataFlow | null>(null);
  protected readonly projectHeaderName = signal('');
  protected readonly projectHeaderNumber = signal('');
  private readonly designPartsHeaderActions = signal<DesignPartsHeaderActions | null>(null);
  private projectHeaderRequestId = 0;
  private noticeObserver: MutationObserver | null = null;
  private readonly noticeTimers = new WeakMap<Element, ReturnType<typeof window.setTimeout>>();
  private readonly noticeTexts = new WeakMap<Element, string>();
  protected readonly showingFeature = computed(() => [
    'Overview',
    'Projects',
    'Edit Request History',
    'Documents',
    'Team Assignments',
    'Mechanical',
    'Design folders',
    'Mechanical Design Folder',
    'Electrical Design Folder',
    'Electrical',
    'Electrical Purchase',
    'Electrical Sourcing',
    'Electrical Receiving',
    'Electrical Quality',
    'Electrical Stock',
    'Electrical Assembly',
    'IO List',
    'Controls',
    'Purchase',
    'Sourcing',
    'Suppliers',
    'Receiving',
    'Store',
    'Quality',
    'Stock',
    'Assembly',
    'FAT',
    'SAT',
    'Account',
  ].includes(this.activeTitle()));

  constructor() {
    this.setActiveTitle(this.router.url);
    this.updateProjectHeader(this.router.url);
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.setActiveTitle(event.urlAfterRedirects);
        this.updateProjectHeader(event.urlAfterRedirects);
      });
  }

  ngAfterViewInit(): void {
    this.scanNotices();
    this.noticeObserver = new MutationObserver(() => this.scanNotices());
    this.noticeObserver.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  ngOnDestroy(): void {
    this.noticeObserver?.disconnect();
  }

  private scanNotices(): void {
    const notices = document.body.querySelectorAll<HTMLElement>('.notice.success, .notice.error');
    notices.forEach((notice) => {
      if (notice.hidden) {
        return;
      }
      const text = notice.textContent?.trim() ?? '';
      if (!text) {
        return;
      }
      const previousText = this.noticeTexts.get(notice);
      if (previousText === text) {
        return;
      }
      this.noticeTexts.set(notice, text);
      const existingTimer = this.noticeTimers.get(notice);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const timer = window.setTimeout(() => {
        notice.hidden = true;
        this.noticeTimers.delete(notice);
      }, 5000);
      this.noticeTimers.set(notice, timer);
    });
  }

  protected readonly navigationGroups: NavigationGroup[] = [
    {
      label: 'WORKSPACE',
      items: [
        { label: 'Overview', icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z', route: '/' },
        { label: 'Projects', icon: 'M3 7.5 12 3l9 4.5-9 4.5-9-4.5ZM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5', route: '/projects' },
        { label: 'Edit Request History', icon: 'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', route: '/edit-request-history' },
        { label: 'Team Assignments', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM20 8v6M23 11h-6', route: '/team-assignments' },
        { label: 'Tasks', icon: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01' },
        { label: 'Documents', icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8', route: '/documents' },
      ],
    },
    {
      label: 'LIFECYCLE',
      items: [
        { label: 'Mechanical', icon: 'M4 20h4l10.5-10.5a2.1 2.1 0 0 0-4-4L4 16v4ZM13.5 7.5l3 3', route: '/designs' },
        { label: 'Electrical', icon: 'M13 2 4 14h7l-1 8 10-13h-7l1-7Z', route: '/features/electrical' },
        { label: 'Purchase', icon: 'M3 4h2l2.2 11h10.9l2-8H6M9 19h.01M17 19h.01', route: '/features/purchase', permission: 'PURCHASE_COMPONENTS_READ' },
        { label: 'Sourcing', icon: 'M3 21h18M5 21V7l4 2V5l4 2V3l6 3v15M9 21v-4h3v4', route: '/features/sourcing', permission: 'MANUFACTURING_COMPONENTS_READ' },
        { label: 'Receiving', icon: 'M3 12h18M12 3v18m-6-6 6 6 6-6', route: '/features/receiving', permission: 'RECEIVING_READ' },
        { label: 'Quality', icon: 'M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', route: '/features/quality' },
        { label: 'Stock', icon: 'M3 7l9-4 9 4-9 4-9-4ZM3 12l9 4 9-4M3 17l9 4 9-4', route: '/features/stock' },
        { label: 'Assembly', icon: 'M4 5h16v14H4zM8 9h8M8 13h5M8 17h8', route: '/features/assembly', permission: 'ASSEMBLY_READ' },
        { label: 'Suppliers', icon: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', route: '/suppliers', permission: 'SOURCING_SUPPLIER_MANAGE' },        
        { label: 'Controls', icon: 'M12 3v18M3 12h18M6 6l12 12M18 6 6 18', route: '/features/controls' },
        { label: 'FAT', icon: 'M4 5h16v14H4zM8 9h8M8 13h5', route: '/features/fat' },
        { label: 'SAT', icon: 'M4 5h16v14H4zM8 9l2 2 5-5M8 15h8', route: '/features/sat' },        
        { label: 'Mechanical Design Folder', icon: 'M3 7h7l2 2h9v10H3zM3 7V5h7l2 2', route: '/design-file-roots' },
        { label: 'Electrical Design Folder', icon: 'M3 7h7l2 2h9v10H3zM3 7V5h7l2 2', route: '/electrical-file-roots' },
        
      ],
    },
  ];

  protected toggleNavigation(): void {
    if (window.matchMedia('(max-width: 800px)').matches) {
      this.mobileMenuOpen.update((open) => !open);
      return;
    }
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }

  protected closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  protected isRegisterWorkspace(): boolean {
    return /^\/projects\/\d+\/(design-part|electrical)$/.test(this.router.url.split('?')[0]);
  }

  protected isPurchaseWorkspace(): boolean {
    const path = this.router.url.split('?')[0];
    return path === '/features/purchase' || /^\/projects\/\d+\/purchase$/.test(path);
  }

  protected isProjectsList(): boolean {
    return this.router.url.split('?')[0] === '/projects';
  }

  protected isWorkflowWorkspace(): boolean {
    const path = this.router.url.split('?')[0];
    return /^\/projects\/\d+\/(purchase|manufacturing|sourcing|receiving|stock|quality)$/.test(path)
      || /^\/projects\/\d+\/assembly$/.test(path)
      || /^\/projects\/\d+\/io-list$/.test(path)
      || /^\/projects\/\d+\/electrical\/(purchase|manufacturing|sourcing|receiving|quality|stock|assembly)$/.test(path)
      || /^\/features\/(purchase|manufacturing|sourcing|stock|assembly)$/.test(path);
  }

  protected isProjectDataWorkspace(): boolean {
    return this.projectHeaderId() !== null;
  }

  protected projectHeaderWorkflowLink(): string {
    if (this.projectHeaderFlow() === 'design-part' || this.projectHeaderFlow() === 'receiving'
      || this.projectHeaderFlow() === 'quality') {
      if (this.projectHeaderFlow() === 'receiving') {
        return '/features/receiving';
      }
      return '/designs';
    }
    return `/features/${this.projectHeaderFlow() ?? 'purchase'}`;
  }

  protected projectHeaderWorkflowLabel(): string {
    if (this.projectHeaderFlow() === 'design-part' || this.projectHeaderFlow() === 'receiving'
      || this.projectHeaderFlow() === 'quality') {
      return this.projectHeaderFlow() === 'receiving' ? 'Receiving' : 'Mechanical';
    }
    if (this.projectHeaderFlow() === 'electrical') {
      return 'Electrical';
    }
    if (this.projectHeaderFlow() === 'manufacturing' || this.projectHeaderFlow() === 'sourcing') {
      return 'Mechanical';
    }
    return this.projectHeaderFlow() === 'assembly' ? 'Assembly projects' : this.activeTitle();
  }

  protected projectHeaderSection(): string {
    const flow = this.projectHeaderFlow();
    if (flow === 'design-part') {
      return 'Mechanical parts';
    }
    if (flow === 'electrical') {
      return this.activeTitle() === 'Electrical' ? 'Electrical Parts'
        : this.activeTitle() === 'Electrical Stock' ? 'Project Stock'
          : this.activeTitle() === 'Electrical Sourcing' ? 'Sourcing' : this.activeTitle();
    }
    return flow === 'stock' ? 'Project Stock'
      : flow === 'receiving' ? 'Receiving'
        : flow === 'quality' ? 'Mechanical Quality'
      : flow === 'assembly' ? 'Mechanical Assembly'
        : flow === 'manufacturing' || flow === 'sourcing' ? 'Sourcing'
          : flow === 'purchase' ? 'Mechanical Purchase' : 'Components';
  }

  protected onRouteActivated(component: unknown): void {
    this.designPartsHeaderActions.set(isDesignPartsHeaderActions(component) ? component : null);
  }

  protected onRouteDeactivated(): void {
    this.designPartsHeaderActions.set(null);
  }

  protected canCreateMainAssemblyFromHeader(): boolean {
    return this.designPartsHeaderActions()?.canCreateMainAssemblyFromHeader() ?? false;
  }

  protected startMainAssemblyFromHeader(): void {
    this.designPartsHeaderActions()?.startMainAssemblyFromHeader();
  }

  protected goBack(): void {
    this.location.back();
  }

  protected userInitials(): string {
    const name = this.auth.user()?.fullName?.trim();
    if (!name) {
      return 'U';
    }
    const parts = name.split(/\s+/).filter((part) => part.length > 0);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  protected navigateTo(label: string): void {
    this.activeTitle.set(label);
    this.closeMobileMenu();
  }

  private setActiveTitle(url: string): void {
    if (url.startsWith('/account')) {
      this.activeTitle.set('Account');
      return;
    }
    if (url === '/') {
      this.activeTitle.set('Overview');
      return;
    }
    if (url.startsWith('/projects/')) {
      if (url.includes('/assignments')) {
        this.activeTitle.set('Team Assignments');
      } else if (url.includes('/design-part')) {
        this.activeTitle.set('Mechanical');
      } else if (url.includes('/io-list')) {
        this.activeTitle.set('IO List');
      } else if (url.includes('/electrical/purchase')) {
        this.activeTitle.set('Electrical Purchase');
      } else if (url.includes('/electrical/manufacturing')) {
        this.activeTitle.set('Electrical Sourcing');
      } else if (url.includes('/electrical/sourcing')) {
        this.activeTitle.set('Electrical Sourcing');
      } else if (url.includes('/electrical/receiving')) {
        this.activeTitle.set('Electrical Receiving');
      } else if (url.includes('/electrical/quality')) {
        this.activeTitle.set('Electrical Quality');
      } else if (url.includes('/electrical/stock')) {
        this.activeTitle.set('Electrical Stock');
      } else if (url.includes('/electrical/assembly')) {
        this.activeTitle.set('Electrical Assembly');
      } else if (url.includes('/electrical')) {
        this.activeTitle.set('Electrical');
      } else if (url.includes('/purchase')) {
        this.activeTitle.set('Purchase');
      } else if (url.includes('/manufacturing')) {
        this.activeTitle.set('Sourcing');
      } else if (url.includes('/sourcing')) {
        this.activeTitle.set('Sourcing');
      } else if (url.includes('/receiving') || url.includes('/store')) {
        this.activeTitle.set('Receiving');
      } else if (url.includes('/quality')) {
        this.activeTitle.set('Quality');
      } else if (url.includes('/stock')) {
        this.activeTitle.set('Stock');
      } else if (url.includes('/assembly')) {
        this.activeTitle.set('Assembly');
      } else {
        this.activeTitle.set('Projects');
      }
      return;
    }
    if (url.startsWith('/projects')) {
      this.activeTitle.set('Projects');
      return;
    }
    const feature = this.navigationGroups.flatMap((group) => group.items)
      .find((item) => item.route && item.route !== '/' && url.startsWith(item.route));
    this.activeTitle.set(feature?.label ?? (url === '/' ? 'Overview' : 'Workspace'));
  }

  private updateProjectHeader(url: string): void {
    const route = projectDataRoute(url);
    if (!route) {
      this.projectHeaderRequestId += 1;
      this.projectHeaderId.set(null);
      this.projectHeaderFlow.set(null);
      this.projectHeaderName.set('');
      this.projectHeaderNumber.set('');
      return;
    }

    const sameProject = this.projectHeaderId() === route.projectId;
    this.projectHeaderFlow.set(route.flow);
    if (sameProject) {
      return;
    }

    this.projectHeaderId.set(route.projectId);
    const requestId = ++this.projectHeaderRequestId;
    this.projectHeaderName.set(`Project ${route.projectId}`);
    this.projectHeaderNumber.set('');
    this.projectsService.getProject(route.projectId).subscribe({
      next: (project) => {
        if (requestId === this.projectHeaderRequestId) {
          this.projectHeaderName.set(project.projectName);
          this.projectHeaderNumber.set(project.projectNumber);
        }
      },
      error: () => {
        if (requestId === this.projectHeaderRequestId) {
          this.projectHeaderName.set(`Project ${route.projectId}`);
        }
      },
    });
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
