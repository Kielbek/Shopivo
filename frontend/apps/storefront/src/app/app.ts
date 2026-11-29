import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The storefront is rendered on the server by the template engine (src/engine, templates/<name>/); this Angular entry
 * point exists only because the application builder bundles the server from it. It is never served to visitors.
 */
@Component({
  selector: 'sf-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class App {}
