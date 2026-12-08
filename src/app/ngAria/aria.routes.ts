import type { Route } from '@angular/router';
import { AriaSample } from './aria.component';
import { ListboxComponent } from './listbox/listbox.component';

export const ariaRoutes: Route[] = [
    {
        path: '',
        component: AriaSample,
        children: [{ path: 'listbox', component: ListboxComponent }]
    }
];