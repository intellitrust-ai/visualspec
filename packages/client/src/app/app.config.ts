import { provideHttpClient, withFetch } from '@angular/common/http';
import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import Aura from '@primeuix/themes/aura';
import { providePrimeNG } from 'primeng/config';
import { primeuiLicense } from './license';

// Applicazione senza zone.js (ADR-005 D3): l'interfaccia si aggiorna solo tramite signals.
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withFetch()),
    providePrimeNG({ theme: { preset: Aura }, license: primeuiLicense() }),
  ],
};
