import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CreateFlowService } from '../../core/create-flow/create-flow.service';
import { SidebarCollapseService } from '../../core/layout/sidebar-collapse.service';
import { PermissionService } from '../../core/services/permission.service';

@Component({
  selector: 'app-crm-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './crm-sidebar.component.html',
  styleUrl: './crm-sidebar.component.scss',
})
export class CrmSidebarComponent {
  private readonly permissions = inject(PermissionService);
  protected readonly sidebarCollapse = inject(SidebarCollapseService);
  private readonly createFlow = inject(CreateFlowService);

  protected readonly showProperties = computed(() => this.permissions.canViewModule('properties'));
  protected readonly showLeads = computed(() => this.permissions.canViewModule('leads'));
  protected readonly showSiteVisits = computed(() => this.permissions.canViewModule('site_visits'));
  protected readonly showDeals = computed(() => this.permissions.canViewModule('deals'));
  protected readonly showContacts = computed(() => this.permissions.canViewModule('contacts'));
  protected readonly showTasks = computed(() => this.permissions.canViewModule('tasks'));
  protected readonly showSettings = computed(
    () => this.permissions.hasAny(['settings.view', 'settings.manage', 'roles.manage', 'users.view']),
  );

  protected toggleCollapse(): void {
    this.sidebarCollapse.toggle();
  }

  protected closeMobile(): void {
    this.sidebarCollapse.closeMobile();
  }

  protected openCreateMenu(): void {
    this.sidebarCollapse.closeMobile();
    this.createFlow.openPicker();
  }
}
