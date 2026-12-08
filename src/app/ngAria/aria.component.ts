import { Component } from '@angular/core';
import { Menu, MenuItem } from '@angular/aria/menu';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  imports: [Menu, MenuItem, RouterLink, RouterOutlet],
  selector: 'se-aria',
  styleUrl: './aria.component.css',
  template: `
    <nav aria-label="ARIA examples">
      <div ngMenu>
        <a ngMenuItem value="listbox" routerLink="listbox">Listbox</a>
      </div>
    </nav>
    <router-outlet />
  `
})
export class AriaSample {}
