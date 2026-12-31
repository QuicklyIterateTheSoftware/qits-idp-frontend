import type { Routes } from '@angular/router';
import { NotFound } from './not-found/not-found';

/**
 * Three standalone auth pages: `login`, `register`, and `connect/cli`.
 *
 * A person arrives at them before they are signed in (or at the end of a CLI login), so they draw
 * no platform navigation and show nothing but themselves. Administrative views (`/idp/clients`,
 * `/idp/users`, `/idp/devices`) live natively in `qits-landing-app` (qits-6073).
 *
 * **Every page loads lazily.** Each route is its own chunk so a visitor at `/idp/login` downloads
 * only the sign-in flow.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadComponent: () => import('./login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'register',
    loadComponent: () => import('./register/register-page').then((m) => m.RegisterPage),
  },
  {
    path: 'connect/cli',
    loadComponent: () => import('./connect/cli-page').then((m) => m.CliPage),
  },
  { path: '**', component: NotFound },
];
