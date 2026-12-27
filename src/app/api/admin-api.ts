import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { QITS_API_BASE } from './api-base';
import type { Invitation, NewInvitation, ServiceClient, User } from './dto';

/**
 * The calls behind the Users and Clients pages (qits-2531).
 *
 * All authenticate with the session cookie, like `DevicesApi`, and need an account that holds
 * `qits:admin`: the service answers 403 to any other session. The CLI reads the same APIs:
 * `qits users list`, `qits users invitations list` and `qits service-clients list`.
 */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = inject(QITS_API_BASE);

  /** Every account, sorted by username. */
  users(): Promise<User[]> {
    return firstValueFrom(this.http.get<User[]>(`${this.base}/idp/api/users`));
  }

  /** Every invitation ever made, newest first. */
  invitations(): Promise<Invitation[]> {
    return firstValueFrom(this.http.get<Invitation[]>(`${this.base}/idp/api/register-tokens`));
  }

  /** Make an invitation whose link also connects a device. It may take 15 s, until the public page answers. */
  invite(): Promise<NewInvitation> {
    return firstValueFrom(
      this.http.post<NewInvitation>(`${this.base}/idp/api/register-tokens`, { connect: true }),
    );
  }

  /** Take back an open invitation. One that is not open any more answers 409. */
  revokeInvitation(id: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.base}/idp/api/register-tokens/${id}`));
  }

  /** Every service client. */
  serviceClients(): Promise<ServiceClient[]> {
    return firstValueFrom(this.http.get<ServiceClient[]>(`${this.base}/idp/api/service-clients`));
  }
}

/** The sentence a page shows when a list could not be read. A 403 means the account is no admin. */
export function readFailure(error: unknown, what: string): string {
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 403) {
    return `Only an account with the qits:admin role can see the ${what}.`;
  }
  if (status === 401) {
    return 'You are not signed in. Sign in again and reload the page.';
  }
  return `The ${what} could not be read. Reload the page to try again.`;
}
