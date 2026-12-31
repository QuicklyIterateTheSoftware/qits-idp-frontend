import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { App } from './app';
import { routes } from './app.routes';

/**
 * The route table's one rule: no page draws navigation of its own (qits-2481). This SPA serves only
 * the standalone auth screens (`login`, `register`, `connect/cli`) and `NotFound`; administrative
 * pages live natively in `qits-landing-app` (qits-6073).
 */
describe('App', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideLocationMocks(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  it('is an outlet, and nothing else', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const shell = fixture.nativeElement as HTMLElement;
    expect(shell.querySelector('router-outlet')).not.toBeNull();
    expect(shell.querySelector('h1')).toBeNull();
    expect(shell.querySelector('nav')).toBeNull();
  });

  it('redirects the base path to /login with no chrome', async () => {
    const harness = await RouterTestingHarness.create('/');
    const page = harness.routeNativeElement as HTMLElement;
    const shell = harness.fixture.nativeElement as HTMLElement;

    expect(TestBed.inject(Router).url).toBe('/login');
    expect(page.tagName.toLowerCase()).toBe('app-login-page');
    expect(shell.querySelector('app-admin-frame')).toBeNull();
    expect(shell.querySelector('nav')).toBeNull();
    http.expectOne('/idp/api/auth/resume').flush(null, { status: 401, statusText: 'Unauthorized' });
    http.verify();
  });

  it('draws the sign-in page with no chrome around it at all', async () => {
    const harness = await RouterTestingHarness.create('/login');
    const page = harness.routeNativeElement as HTMLElement;

    expect(page.tagName.toLowerCase()).toBe('app-login-page');
    const shell = harness.fixture.nativeElement as HTMLElement;
    expect(shell.querySelector('app-admin-frame')).toBeNull();
    expect(shell.querySelector('nav a')).toBeNull();
    // The page's first call, before any form: answering it here keeps `verify` honest.
    http.expectOne('/idp/api/auth/resume').flush(null, { status: 401, statusText: 'Unauthorized' });
    http.verify();
  });

  it('draws the registration page with no chrome either', async () => {
    const harness = await RouterTestingHarness.create('/register');
    const page = harness.routeNativeElement as HTMLElement;

    expect(page.tagName.toLowerCase()).toBe('app-register-page');
    expect((harness.fixture.nativeElement as HTMLElement).querySelector('app-admin-frame')).toBe(
      null,
    );
    http.verify();
  });

  it('draws the CLI code page with no chrome, and asks nobody for anything', async () => {
    const harness = await RouterTestingHarness.create('/connect/cli?code=abc123');
    const page = harness.routeNativeElement as HTMLElement;

    expect(page.tagName.toLowerCase()).toBe('app-cli-page');
    const shell = harness.fixture.nativeElement as HTMLElement;
    expect(shell.querySelector('app-admin-frame')).toBeNull();
    // The strong one: this document's URL held a credential a moment ago, so it makes no request
    // that could carry it anywhere.
    http.verify();
  });

  it.each(['/nothing-here', '/clients', '/users', '/devices'])(
    'draws %s directly as NotFound with no admin frame and a link to /login',
    async (path) => {
      const harness = await RouterTestingHarness.create(path);
      const page = harness.routeNativeElement as HTMLElement;
      const shell = harness.fixture.nativeElement as HTMLElement;

      expect(page.tagName.toLowerCase()).toBe('app-not-found');
      expect(shell.querySelector('app-admin-frame')).toBeNull();
      expect(shell.querySelector('nav')).toBeNull();
      const link = page.querySelector('a');
      expect(link?.getAttribute('href')).toBe('/login');
      expect(link?.textContent?.trim()).toBe('Sign in');
      http.verify();
    },
  );
});
