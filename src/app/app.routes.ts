import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';

export const routes: Routes = [
  {
    path: 'login',
    canMatch: [guestGuard],
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canMatch: [authGuard],
    loadComponent: () => import('./shell/crm-shell/crm-shell.component').then((m) => m.CrmShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        data: { preload: true },
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'properties',
        canMatch: [permissionGuard],
        data: { preload: true, permissions: ['properties.view'] },
        loadComponent: () => import('./features/properties/properties.component').then((m) => m.PropertiesComponent),
      },
      {
        path: 'properties/:id',
        canMatch: [permissionGuard],
        data: { permissions: ['properties.view'] },
        loadComponent: () => import('./features/properties/property-detail.component').then((m) => m.PropertyDetailComponent),
      },
      {
        path: 'leads',
        canMatch: [permissionGuard],
        data: { preload: true, permissions: ['leads.view'] },
        loadComponent: () => import('./features/leads/leads.component').then((m) => m.LeadsComponent),
      },
      {
        path: 'leads/:id',
        canMatch: [permissionGuard],
        data: { permissions: ['leads.view'] },
        loadComponent: () => import('./features/leads/lead-detail.component').then((m) => m.LeadDetailComponent),
      },
      {
        path: 'site-visits',
        canMatch: [permissionGuard],
        data: { preload: true, permissions: ['site_visits.view'] },
        loadComponent: () => import('./features/site-visits/site-visits.component').then((m) => m.SiteVisitsComponent),
      },
      {
        path: 'deals',
        canMatch: [permissionGuard],
        data: { preload: true, permissions: ['deals.view'] },
        loadComponent: () => import('./features/deals/deals.component').then((m) => m.DealsComponent),
      },
      {
        path: 'deals/:id',
        canMatch: [permissionGuard],
        data: { permissions: ['deals.view'] },
        loadComponent: () => import('./features/deals/deal-detail.component').then((m) => m.DealDetailComponent),
      },
      {
        path: 'contacts',
        canMatch: [permissionGuard],
        data: { preload: true, permissions: ['contacts.view'] },
        loadComponent: () => import('./features/contacts/contacts.component').then((m) => m.ContactsComponent),
      },
      {
        path: 'follow-ups',
        canMatch: [permissionGuard],
        data: { preload: true, permissions: ['tasks.view'] },
        loadComponent: () => import('./features/follow-ups/follow-ups.component').then((m) => m.FollowUpsComponent),
      },
      {
        path: 'settings',
        canMatch: [permissionGuard],
        data: { permissions: ['settings.view', 'settings.manage', 'roles.manage', 'users.view'] },
        loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent),
      },
      { path: 'advanced-settings', redirectTo: 'settings', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: '' },
];
