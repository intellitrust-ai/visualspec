import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { liveInterceptor } from './live/live';

// Applicazione senza zone.js (ADR-005 D3): l'interfaccia si aggiorna solo tramite signals.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch(), withInterceptors([liveInterceptor])),
  ],
};
