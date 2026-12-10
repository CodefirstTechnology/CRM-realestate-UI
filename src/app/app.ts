import { Component, inject, OnInit } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CompanyBrandingService } from './core/services/company-branding.service';
import { ThemeService } from './core/theme/theme.service';
import { ToastComponent } from './core/toast/toast.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastComponent],
  template: `<router-outlet /><app-toast />`,
})
export class App implements OnInit {
  private readonly theme = inject(ThemeService);
  private readonly branding = inject(CompanyBrandingService);

  ngOnInit(): void {
    this.theme.initFromStorage();
    this.branding.init();
  }
}
