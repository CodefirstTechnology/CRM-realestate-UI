import { Component, inject } from '@angular/core';
import { RouteLoadingService } from '../../core/routing/route-loading.service';

@Component({
  selector: 'app-crm-route-loading',
  standalone: true,
  template: `@if (loader.loading()) { <div class="route-bar" aria-hidden="true"></div> }`,
  styles: [`
    .route-bar {
      position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 9999;
      background: linear-gradient(90deg, var(--tertiary-color), color-mix(in srgb, var(--tertiary-color) 40%, #fff));
      animation: route-slide 1s ease-in-out infinite;
    }
    @keyframes route-slide { 0% { opacity: 0.4; } 50% { opacity: 1; } 100% { opacity: 0.4; } }
  `],
})
export class CrmRouteLoadingComponent {
  protected readonly loader = inject(RouteLoadingService);
}
