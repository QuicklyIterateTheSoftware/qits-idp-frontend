import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { Invitation, NewInvitation, User } from '../api/dto';
import { AUTH_BROWSER } from '../auth/browser';
import { UsersPage } from './users-page';

/**
 * The Users page reads `GET /idp/api/users` with the session and draws one row per account, and below
 * it one row per invitation of `GET /idp/api/register-tokens`.
 */
describe('UsersPage', () => {
  let http: HttpTestingController;

  const ADMIN: User = {
    username: 'alice',
    createdAt: '2026-10-15T18:46:29Z',
    roles: ['qits:admin'],
  };
  const PLAIN: User = { username: 'bob', createdAt: '2026-10-16T09:00:00Z', roles: [] };

  const OPEN: Invitation = {
    id: '11111111-0000-4000-8000-000000000001',
    state: 'OPEN',
    purpose: 'INVITATION',
    username: null,
    deviceName: null,
    mintedByName: 'alice',
    createdAt: '2026-12-27T09:00:00Z',
    expiresAt: '2026-12-28T09:00:00Z',
    consumedAt: null,
    createdUsername: null,
    revokedAt: null,
    revokedByName: null,
  };
  const USED: Invitation = {
    ...OPEN,
    id: '11111111-0000-4000-8000-000000000002',
    state: 'USED',
    mintedByName: 'dev-qits-bootstrap',
    consumedAt: '2026-12-27T10:00:00Z',
    createdUsername: 'bob',
  };
  const REVOKED: Invitation = {
    ...OPEN,
    state: 'REVOKED',
    revokedAt: '2026-12-27T11:00:00Z',
    revokedByName: 'carol',
  };
  const REVOKE = { method: 'DELETE', url: `/idp/api/register-tokens/${OPEN.id}` };

  const LINKS: NewInvitation = {
    id: OPEN.id,
    expiresAt: OPEN.expiresAt,
    privateUrl: 'https://idp.qits.example.test/idp/join/#t=qits_idp_key~secret',
    publicUrl: 'https://qits.public.example.test/connect/?k=key#t=qits_idp_key~secret',
    publicOpen: true,
  };
  let copies: string[];

  beforeEach(() => {
    copies = [];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AUTH_BROWSER,
          useValue: { copy: async (text: string) => copies.push(text) > 0 },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function open(
    answer: (req: ReturnType<HttpTestingController['expectOne']>) => void,
    invitations: Invitation[] = [],
  ) {
    const fixture = TestBed.createComponent(UsersPage);
    answer(http.expectOne({ method: 'GET', url: '/idp/api/users' }));
    list(invitations);
    await settle(fixture);
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  function list(invitations: Invitation[]) {
    http.expectOne({ method: 'GET', url: '/idp/api/register-tokens' }).flush(invitations);
  }

  async function settle(fixture: ComponentFixture<UsersPage>) {
    await new Promise((done) => setTimeout(done));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function press(fixture: ComponentFixture<UsersPage>, label: string) {
    const all = (fixture.nativeElement as HTMLElement).querySelectorAll('button');
    [...all].find((b) => b.textContent?.trim() === label)!.click();
    await settle(fixture);
  }

  const invitationRows = (page: HTMLElement) => page.querySelectorAll('.invitations tbody tr');
  const button = (page: HTMLElement) =>
    page.querySelector<HTMLButtonElement>('.invitations button');
  const shownLink = (page: HTMLElement) =>
    page.querySelector('[data-testid="invitation-link"]')?.textContent;

  async function invite(answer: NewInvitation) {
    const opened = await open((req) => req.flush([ADMIN]));
    await press(opened.fixture, 'Invite a person');
    const asked = http.expectOne({ method: 'POST', url: '/idp/api/register-tokens' });
    expect(asked.request.body).toEqual({ connect: true });
    asked.flush(answer, { status: 201, statusText: 'Created' });
    await settle(opened.fixture);
    list([OPEN]);
    await settle(opened.fixture);
    return opened;
  }

  it('invites a person with a link that connects, and says what it is worth', async () => {
    const { fixture, page } = await invite(LINKS);

    expect(shownLink(page)).toBe(LINKS.publicUrl);
    expect(page.querySelector('.invite')?.textContent).toContain('become an admin');
    expect(page.querySelector('.invite')?.textContent).toContain('one person only');
    expect(page.querySelector('.invite [role=alert]')).toBeNull();
    // Text, not an address: nothing here opens it or leaves it in the history.
    expect(page.innerHTML).not.toMatch(/href="[^"]*secret/);
    expect(invitationRows(page).length).toBe(1);

    await press(fixture, 'Copy the link');
    expect(copies).toEqual([LINKS.publicUrl]);

    await press(fixture, 'Done');
    expect(page.innerHTML).not.toContain('secret');
  });

  it('shows the private link, and why, while the public page does not answer', async () => {
    const { page } = await invite({ ...LINKS, publicOpen: false });

    expect(shownLink(page)).toBe(LINKS.privateUrl);
    expect(page.querySelector('.invite [role=alert]')?.textContent).toContain('private network');
    expect(page.querySelector('[data-testid="cli-downloads"]')).toBeNull();
  });

  it('shows the CLI download SHA-256 hashes when the idp returns them', async () => {
    const sha256 = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const { fixture, page } = await invite({
      ...LINKS,
      cliDownloads: [{ platform: 'linux-amd64', version: '2026.1230.120000', sha256 }],
    });

    const hashes = page.querySelector('[data-testid="cli-downloads"]')?.textContent;
    expect(hashes).toContain('linux-amd64');
    expect(hashes).toContain('2026.1230.120000');
    expect(hashes).toContain(sha256);

    await press(fixture, 'Done');
    expect(page.querySelector('[data-testid="cli-downloads"]')).toBeNull();
  });

  it('says when nobody could be invited', async () => {
    const { fixture, page } = await open((req) => req.flush([ADMIN]));
    await press(fixture, 'Invite a person');
    http
      .expectOne({ method: 'POST', url: '/idp/api/register-tokens' })
      .flush(null, { status: 503, statusText: 'Unavailable' });
    await settle(fixture);

    expect(shownLink(page)).toBeUndefined();
    expect(page.querySelector('.invite [role=alert]')?.textContent).toContain('No invitation');
  });

  it('tells an invitation from a token for a device', async () => {
    const { page } = await open(
      (req) => req.flush([ADMIN]),
      [OPEN, { ...OPEN, id: 'device', purpose: 'DEVICE', username: 'bob', deviceName: 'pixel-8' }],
    );

    expect(invitationRows(page)[0].textContent).toContain('A new person');
    expect(invitationRows(page)[1].textContent).toContain('A device of bob (pixel-8)');
  });

  it('lists every user with its roles', async () => {
    const { page } = await open((req) => req.flush([ADMIN, PLAIN]));

    const rows = page.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('alice');
    expect(rows[0].textContent).toContain('qits:admin');
    expect(rows[1].textContent).toContain('bob');
    expect(page.querySelector(':scope > app-empty')).toBeNull();
  });

  it('says there are no users when the list is empty', async () => {
    const { page } = await open((req) => req.flush([]));

    expect(page.querySelector('table')).toBeNull();
    expect(page.querySelector('app-empty')?.textContent).toContain('There are no users');
  });

  it('tells a session without qits:admin that it needs the role', async () => {
    const { page } = await open((req) =>
      req.flush({ error: 'access_denied' }, { status: 403, statusText: 'Forbidden' }),
    );

    expect(page.querySelector('[role=alert]')?.textContent).toContain('qits:admin');
    expect(page.querySelector('table')).toBeNull();
  });

  it('shows who made an invitation, its state and the user it made', async () => {
    const { page } = await open((req) => req.flush([ADMIN]), [OPEN, USED]);

    const rows = invitationRows(page);
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Open');
    expect(rows[0].textContent).toContain('alice');
    expect(rows[0].querySelector('button')).not.toBeNull();
    expect(rows[1].textContent).toContain('Used');
    expect(rows[1].textContent).toContain('dev-qits-bootstrap');
    expect(rows[1].textContent).toContain('bob');
    expect(rows[1].querySelector('button')).toBeNull();
  });

  it('revokes an open invitation and reads the list again', async () => {
    const { fixture, page } = await open((req) => req.flush([ADMIN]), [OPEN]);

    await press(fixture, 'Revoke');
    await press(fixture, 'Yes, revoke it');
    http.expectOne(REVOKE).flush(null, { status: 204, statusText: 'No Content' });
    await settle(fixture);
    list([REVOKED]);
    await settle(fixture);

    expect(invitationRows(page)[0].textContent).toContain('Revoked');
    expect(invitationRows(page)[0].textContent).toContain('carol');
    expect(button(page)).toBeNull();
  });

  it('asks before it revokes, and names the invitation', async () => {
    const { fixture, page } = await open(
      (req) => req.flush([ADMIN]),
      [{ ...OPEN, id: 'another', mintedByName: 'bob' }, OPEN],
    );

    page.querySelectorAll<HTMLButtonElement>('.invitations button')[1].click();
    await settle(fixture);
    http.expectNone(REVOKE);
    const question = page.querySelector<HTMLElement>('.question');
    expect(question?.textContent).toContain('the invitation that alice made on Dec 27, 2026');
    expect(document.activeElement).toBe(question);

    await press(fixture, 'Keep it');
    http.expectNone(REVOKE);
    expect(page.querySelector('.question')).toBeNull();
    expect(invitationRows(page)[1].textContent).toContain('Open');
  });

  it('says that an invitation was used in the meantime, and shows by whom', async () => {
    const { fixture, page } = await open((req) => req.flush([ADMIN]), [OPEN]);

    await press(fixture, 'Revoke');
    await press(fixture, 'Yes, revoke it');
    http.expectOne(REVOKE).flush({ error: 'conflict' }, { status: 409, statusText: 'Conflict' });
    await settle(fixture);
    list([{ ...USED, id: OPEN.id }]);
    await settle(fixture);

    expect(page.querySelector('[role=alert]')?.textContent).toContain('not open any more');
    expect(invitationRows(page)[0].textContent).toContain('bob');
  });

  it('keeps an invitation that could not be revoked', async () => {
    const { fixture, page } = await open((req) => req.flush([ADMIN]), [OPEN]);

    await press(fixture, 'Revoke');
    await press(fixture, 'Yes, revoke it');
    http.expectOne(REVOKE).flush(null, { status: 500, statusText: 'Server Error' });
    await settle(fixture);

    expect(page.querySelector('[role=alert]')?.textContent).toContain('could not be revoked');
    expect(button(page)?.disabled).toBe(false);
  });

  it('says that nobody has been invited', async () => {
    const { page } = await open((req) => req.flush([ADMIN]));

    expect(page.querySelector('.invitations')?.textContent).toContain('Nobody has been invited');
  });
});
