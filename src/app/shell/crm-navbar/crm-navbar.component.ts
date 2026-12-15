import { Component, computed, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { SidebarCollapseService } from '../../core/layout/sidebar-collapse.service';
import { NotificationsPanelService } from '../../core/notifications/notifications-panel.service';
import { ProfilePanelService } from '../../core/profile/profile-panel.service';
import { CompanyBrandingService } from '../../core/services/company-branding.service';
import { ThemePanelService } from '../../core/theme/theme-panel.service';

@Component({
  selector: 'app-crm-navbar',
  standalone: true,
  templateUrl: './crm-navbar.component.html',
  styleUrl: './crm-navbar.component.scss',
})
export class CrmNavbarComponent {
  protected readonly auth = inject(AuthService);
  protected readonly branding = inject(CompanyBrandingService);
  protected readonly sidebarCollapse = inject(SidebarCollapseService);
  protected readonly themePanel = inject(ThemePanelService);
  protected readonly profilePanel = inject(ProfilePanelService);
  protected readonly notificationsPanel = inject(NotificationsPanelService);

  protected readonly avatarInitials = computed(() => {
    const u = this.auth.user();
    const raw = (u?.name?.trim() || u?.email?.trim() || 'U').trim();
    const parts = raw.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return raw.slice(0, 2).toUpperCase();
  });

  protected readonly profileButtonTitle = computed(() => {
    const u = this.auth.user();
    return u ? `${u.name} (${u.role})` : 'Profile';
  });

  protected readonly notificationBadgeText = computed(() => {
    const c = this.notificationsPanel.unreadCount();
    return c > 9 ? '9+' : String(c);
  });

  protected toggleMobileSidebar(): void {
    this.sidebarCollapse.toggleMobile();
  }

  protected openTheme(): void {
    this.themePanel.toggle();
  }

  protected openProfile(): void {
    this.profilePanel.toggle();
  }

  protected openNotifications(trigger: HTMLElement): void {
    this.notificationsPanel.toggle(trigger);
  }
}
