import { home } from './home.ts';

/** One route of the application. */
export interface IRoute {
  /** The URL path. */
  readonly path: string;
  /** The title of the page. */
  readonly title: string;
}

/** All routes, in menu order. */
export const routes: readonly IRoute[] = [home, { path: '/about', title: 'About' }];
