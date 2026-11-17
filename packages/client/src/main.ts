import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { Live } from './app/live/live';

bootstrapApplication(App, appConfig)
  // Le notifiche del server partono con l'applicazione (ADR-008 D3), non nei test dei componenti.
  .then((app) => app.injector.get(Live).start())
  .catch((err) => console.error(err));
