import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZoneChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withPreloading } from '@angular/router';
import { CrmPreloadStrategy } from './core/routing/crm-preload.strategy';
import { userIdQueryInterceptor } from './core/http/user-id-query.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideHttpClient(withInterceptors([userIdQueryInterceptor])),
    provideRouter(routes, withPreloading(CrmPreloadStrategy)),
  ],
};
