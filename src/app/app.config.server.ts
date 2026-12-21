import type { ApplicationConfig } from '@angular/core';
import {
  inject,
  mergeApplicationConfig,
  provideAppInitializer
} from '@angular/core';

import { MetaData, ServerMetaData } from './util/metaData.service';
import { appConfig } from './app.config';

// import a polyfill for Temporal, since it's not yet supported in Node.js
// note: remove this once Temporal is supported in Node.js!
import 'temporal-polyfill/global';

const serverConfig: ApplicationConfig = {
  providers: [
    { provide: MetaData, useClass: ServerMetaData },
    // MetaData is otherwise never injected on blog routes, so eager startup
    // ensures every prerendered route gets its head metadata populated.
    provideAppInitializer(() => {
      inject(MetaData);
    })
  ]
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
