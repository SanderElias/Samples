import { inject } from '@angular/core';
import type { ServerRoute } from '@angular/ssr';
import { RenderMode } from '@angular/ssr';

import { environment } from '../environments/environment';

import { Bloglist } from './blogs/bloglist';

const localBlogServerRoutes: ServerRoute[] = environment.production
  ? []
  : [
      {
        path: 'blog/meta-edit',
        renderMode: RenderMode.Client
      },
      {
        path: 'blog/meta-edit/:id',
        renderMode: RenderMode.Client
      }
    ];

export const serverRoutes: ServerRoute[] = [
  ...localBlogServerRoutes,
  {
    path: 'blog/:id',
    renderMode: RenderMode.Prerender,
    getPrerenderParams: () => inject(Bloglist).idList()
  },
  {
    path: 'localState/:id',
    renderMode: RenderMode.Client
  },
  {
    path: 'crudStuff',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'unsubSample/:id',
    renderMode: RenderMode.Client
  },
  {
    path: 'mqtt',
    renderMode: RenderMode.Prerender
  },
  {
    path: 'mqtt/list',
    renderMode: RenderMode.Client
  },
  {
    path: 'svgTest',
    renderMode: RenderMode.Client
  },
  {
    path: 'caddy',
    renderMode: RenderMode.Client
  },
  {
    path: 'clock',
    renderMode: RenderMode.Client
  },
  {
    path: 'cells',
    renderMode: RenderMode.Client
  },
  {
    path: 'cellsRaw',
    renderMode: RenderMode.Client
  },
  {
    path: 'indexDb',
    renderMode: RenderMode.Client
  },
  {
    path: 'inputHostExperiment',
    renderMode: RenderMode.Client
  },
  {
    path: '**',
    renderMode: RenderMode.Prerender
  }
];
