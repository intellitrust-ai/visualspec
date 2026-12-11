import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { Live } from './app/live/live';

bootstrapApplication(App, appConfig)
  // The server's notices start with the application (ADR-008 D3), not in the component tests.
  .then((app) => app.injector.get(Live).start())
  .catch((err) => console.error(err));
