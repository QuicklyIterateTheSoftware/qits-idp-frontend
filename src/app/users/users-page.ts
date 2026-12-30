import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Badge, type BadgeTone } from '../ui/badge';
import { Button } from '../ui/button';
import { AdminApi, readFailure } from '../api/admin-api';
import type { CliDownload, Invitation, NewInvitation, User } from '../api/dto';
import { AUTH_BROWSER } from '../auth/browser';
import { Empty } from '../ui/empty';

const STATES: Record<Invitation['state'], { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Open', tone: 'warning' },
  USED: { label: 'Used', tone: 'success' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
  REVOKED: { label: 'Revoked', tone: 'neutral' },
};

/**
 * The people with an account here (qits-2531): `GET /idp/api/users`, read with the session.
 *
 * A row is a name, when it was made and its roles; the service sends no credential. The list needs
 * an account with `qits:admin`, and any other session is told so rather than shown an empty table.
 * Deleting is on the CLI (`qits users delete`).
 *
 * "Invite a person" makes an invitation whose link also connects the person's first device (qits-5480).
 * The link is worth an admin account, so it is shown once, as text and not as an address to follow, and
 * stays in this page's memory only.
 *
 * Below it is every token ever made, those for one more device of a user included (qits-5478), the record of who let whom in, with a button that
 * takes back an open one, after a question that names it. The service never sends the token, so a lost one cannot be read here.
 */
@Component({
  selector: 'app-users-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, Empty, Badge, Button],
  styleUrls: ['../ui/page.css'],
  styles: `
    .roles {
      display: flex;
      flex-wrap: wrap;
      gap: 0.3rem;
    }

    section {
      margin-top: 2rem;
      padding-top: 1.5rem;
      border-top: 1px solid #e5e7eb;
    }

    h2 {
      margin: 0;
      font-size: 1.1rem;
    }

    .ended td {
      color: #6b7280;
    }

    .actions {
      text-align: right;
      padding-right: 0;
    }

    td {
      overflow-wrap: anywhere;
    }

    .link {
      margin: 0.4rem 0 0.8rem;
      padding: 0.7rem 0.8rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.85rem;
      background: #f9fafb;
      border: 1px solid #d1d5db;
      border-radius: 6px;
      overflow-wrap: anywhere;
      user-select: all;
    }

    .cli-hashes {
      margin: 0.6rem 0 0.8rem;
    }

    .cli-hashes ul {
      margin: 0.3rem 0 0;
      padding-left: 1.2rem;
    }

    .cli-hashes li {
      margin: 0.25rem 0;
      font-size: 0.85rem;
    }

    .cli-hashes code {
      display: inline-block;
      margin-left: 0.4rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      overflow-wrap: anywhere;
      user-select: all;
    }

    .warn {
      padding: 0.5rem 0.65rem;
      font-size: 0.9rem;
      color: #92400e;
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 6px;
    }

    .question {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;
      padding: 0.4rem 0;
    }

    .question p {
      flex: 1 1 16rem;
      margin: 0;
    }

    /* On a phone each invitation is a block of labelled lines: five columns do not fit. */
    @media (max-width: 640px) {
      .invitations table,
      .invitations tbody,
      .invitations tr,
      .invitations td {
        display: block;
      }

      .invitations thead {
        display: none;
      }

      .invitations tr {
        padding: 0.6rem 0;
        border-bottom: 1px solid #e5e7eb;
      }

      .invitations td {
        padding: 0.1rem 0;
        border: 0;
      }

      .invitations td[data-label]::before {
        content: attr(data-label) ': ';
        color: #6b7280;
      }

      .invitations .actions {
        text-align: left;
      }

      .invitations .actions:empty {
        display: none;
      }
    }
  `,
  template: `
    <header class="head">
      <h1>Users</h1>
      <p class="lede">The people with an account on this identity provider, and their roles.</p>
    </header>

    @if (failure()) {
      <p class="failed" role="alert">{{ failure() }}</p>
    } @else if (users().length === 0) {
      @if (!loading()) {
        <app-empty
          message="There are no users. A person gets an account by spending a register token."
        />
      }
    } @else {
      <table>
        <thead>
          <tr>
            <th>Username</th>
            <th>Created</th>
            <th>Roles</th>
          </tr>
        </thead>
        <tbody>
          @for (user of users(); track user.username) {
            <tr>
              <td>{{ user.username }}</td>
              <td>{{ user.createdAt | date: 'medium' }}</td>
              <td>
                <span class="roles">
                  @for (role of user.roles; track role) {
                    <app-badge tone="info" [label]="role" />
                  } @empty {
                    —
                  }
                </span>
              </td>
            </tr>
          }
        </tbody>
      </table>
    }

    <p class="note">Remove a person with <code>qits users delete</code>.</p>

    <section class="invite">
      <h2>Invite a person</h2>
      @if (invited(); as link) {
        <p class="warn" role="note">
          Whoever opens this link first can connect a device and become an admin here. Send it to
          one person only, and privately. It is shown only this once.
        </p>
        <p class="link" data-testid="invitation-link">{{ link.url }}</p>
        <p class="lede">
          The person opens it on their phone or computer, connects that device, and then makes their
          account. The link ends {{ link.expiresAt | date: 'medium' }}, or when you revoke it below.
        </p>
        @if (!link.isPublic) {
          <p class="failed" role="alert">
            The public page does not answer now, so this link works only on the private network. For
            somebody outside, revoke it and try again later.
          </p>
        }
        @if (link.cliDownloads.length > 0) {
          <div class="cli-hashes" data-testid="cli-downloads">
            <p class="lede">
              CLI download SHA-256 (to verify the binary downloaded from the link):
            </p>
            <ul>
              @for (cli of link.cliDownloads; track cli.platform) {
                <li>
                  <span>{{ cli.platform }} ({{ cli.version }})</span>
                  <code>{{ cli.sha256 }}</code>
                </li>
              }
            </ul>
          </div>
        }
        <div class="question">
          <app-button size="sm" (pressed)="copy(link.url)">Copy the link</app-button>
          <app-button variant="secondary" size="sm" (pressed)="invited.set(null)">Done</app-button>
          <span role="status">{{ copied() }}</span>
        </div>
      } @else {
        <p class="lede">
          Makes a link for one new person. It connects their first device to the private network,
          and with it they make their account.
        </p>
        <app-button [busy]="inviting()" [disabled]="inviting()" (pressed)="invite()">
          Invite a person
        </app-button>
        @if (inviteFailure()) {
          <p class="failed" role="alert">{{ inviteFailure() }}</p>
        }
      }
    </section>

    <section class="invitations">
      <h2>Invitations</h2>
      <p class="lede">
        Whoever holds an open one for a new person can register, once, and is then an admin. One for
        a device connects one more device of that user. Revoke those that nobody needs any more.
      </p>

      @if (invitationsFailure()) {
        <p class="failed" role="alert">{{ invitationsFailure() }}</p>
      }

      @if (invitations().length === 0) {
        @if (!invitationsLoading() && !invitationsFailure()) {
          <app-empty message="Nobody has been invited yet." />
        }
      } @else {
        <table>
          <thead>
            <tr>
              <th>State</th>
              <th>For</th>
              <th>Made by</th>
              <th>Made</th>
              <th>End</th>
              <th>User</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (invitation of invitations(); track invitation.id) {
              <tr [class.ended]="invitation.state !== 'OPEN'">
                <td>
                  <app-badge
                    [tone]="states[invitation.state].tone"
                    [label]="states[invitation.state].label"
                  />
                </td>
                <td data-label="For">{{ purpose(invitation) }}</td>
                <td data-label="Made by">{{ invitation.mintedByName }}</td>
                <td data-label="Made">{{ invitation.createdAt | date: 'medium' }}</td>
                @if (invitation.revokedAt) {
                  <td data-label="Revoked">
                    {{ invitation.revokedAt | date: 'medium' }} by {{ invitation.revokedByName }}
                  </td>
                } @else if (invitation.consumedAt) {
                  <td data-label="Used">{{ invitation.consumedAt | date: 'medium' }}</td>
                } @else {
                  <td data-label="Ends">{{ invitation.expiresAt | date: 'medium' }}</td>
                }
                <td data-label="User">{{ invitation.createdUsername ?? '—' }}</td>
                <td class="actions">
                  @if (invitation.state === 'OPEN') {
                    <app-button
                      variant="secondary"
                      size="sm"
                      [busy]="revoking() === invitation.id"
                      [disabled]="revoking() !== null || asking() === invitation.id"
                      (pressed)="asking.set(invitation.id)"
                    >
                      Revoke
                    </app-button>
                  }
                </td>
              </tr>
              @if (asking() === invitation.id && invitation.state === 'OPEN') {
                <tr>
                  <td colspan="7">
                    <div
                      #question
                      class="question"
                      role="group"
                      tabindex="-1"
                      aria-labelledby="revoke-question"
                    >
                      <p id="revoke-question">
                        Revoke the invitation that {{ invitation.mintedByName }} made on
                        {{ invitation.createdAt | date: 'medium' }}? Whoever holds it cannot use it
                        any more.
                      </p>
                      <app-button size="sm" (pressed)="revoke(invitation)"
                        >Yes, revoke it</app-button
                      >
                      <app-button variant="secondary" size="sm" (pressed)="asking.set(null)">
                        Keep it
                      </app-button>
                    </div>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      }
    </section>
  `,
})
export class UsersPage {
  private readonly api = inject(AdminApi);

  protected readonly users = signal<User[]>([]);
  protected readonly loading = signal(true);
  protected readonly failure = signal<string | null>(null);

  protected readonly states = STATES;
  protected readonly invitations = signal<readonly Invitation[]>([]);
  protected readonly invitationsLoading = signal(true);
  protected readonly invitationsFailure = signal<string | null>(null);
  /** The invitation whose revocation waits for a yes. */
  protected readonly asking = signal<string | null>(null);
  protected readonly revoking = signal<string | null>(null);

  /** The link just made, until Done or the page is left. */
  protected readonly invited = signal<{
    readonly url: string;
    readonly isPublic: boolean;
    readonly expiresAt: string;
    readonly cliDownloads: readonly CliDownload[];
  } | null>(null);
  protected readonly inviting = signal(false);
  protected readonly inviteFailure = signal<string | null>(null);
  protected readonly copied = signal('');
  private readonly browser = inject(AUTH_BROWSER);
  private readonly question = viewChild<ElementRef<HTMLElement>>('question');

  constructor() {
    // So that a keyboard and a screen reader are at the question.
    effect(() => this.question()?.nativeElement.focus());
    void this.load();
    void this.loadInvitations();
  }

  /** Who a token is for, and the device that used it. */
  protected purpose({ purpose, username, deviceName }: Invitation): string {
    const who =
      purpose === 'DEVICE' ? `A device of ${username ?? 'a deleted user'}` : 'A new person';
    return deviceName ? `${who} (${deviceName})` : who;
  }

  protected async invite(): Promise<void> {
    if (this.inviting()) return;
    this.inviting.set(true);
    this.inviteFailure.set(null);
    this.copied.set('');
    try {
      this.invited.set(linkOf(await this.api.invite()));
      await this.loadInvitations();
    } catch (error) {
      this.inviteFailure.set(
        error instanceof HttpErrorResponse && error.status === 403
          ? 'Only an account with the qits:admin role can invite a person.'
          : 'No invitation could be made. Try again in a minute.',
      );
    } finally {
      this.inviting.set(false);
    }
  }

  protected async copy(link: string): Promise<void> {
    this.copied.set(
      (await this.browser.copy(link)) ? 'Copied.' : 'Not copied: select the link and copy it.',
    );
  }

  protected async revoke(invitation: Invitation): Promise<void> {
    if (this.revoking()) return;
    this.asking.set(null);
    this.revoking.set(invitation.id);
    this.invitationsFailure.set(null);
    try {
      await this.api.revokeInvitation(invitation.id);
      await this.loadInvitations();
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 409) {
        // Used or expired since the list was read: the fresh list shows which.
        await this.loadInvitations();
        this.invitationsFailure.set('That invitation was not open any more. Nothing was revoked.');
      } else {
        this.invitationsFailure.set(
          'That invitation could not be revoked. Reload the page and try again.',
        );
      }
    } finally {
      this.revoking.set(null);
    }
  }

  private async loadInvitations(): Promise<void> {
    try {
      this.invitations.set(await this.api.invitations());
    } catch (error) {
      this.invitationsFailure.set(readFailure(error, 'invitations'));
    } finally {
      this.invitationsLoading.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      this.users.set(await this.api.users());
    } catch (error) {
      this.failure.set(readFailure(error, 'users'));
    } finally {
      this.loading.set(false);
    }
  }
}

/** The link to hand over: the public one once it answers, else the one on the private network. */
function linkOf({ publicUrl, publicOpen, privateUrl, expiresAt, cliDownloads }: NewInvitation) {
  const downloads = cliDownloads ?? [];
  return publicUrl && publicOpen
    ? { url: publicUrl, isPublic: true, expiresAt, cliDownloads: downloads }
    : { url: privateUrl, isPublic: false, expiresAt, cliDownloads: downloads };
}
