import { bootstrapApplication } from '@angular/platform-browser';

import { App } from './app/app';
import { docs } from './tsdocurator/generated/client.js';

await bootstrapApplication(App);
docs.start();
