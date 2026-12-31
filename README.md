# qits-idp-frontend

The identity provider's standalone authentication frontend: three public pages served by
`qits-idp-goservice` at `/idp/`.

- **`/idp/login`** — where a person signs in, with a passkey or a password.
- **`/idp/register`** — where a person spends a register token to make an account. A link carries the
  token as `#token=…`, which no server sees (qits-5480).
- **`/idp/connect/cli`** — where a person copies a CLI sign-in code at the end of `qits login`.

Administrative views (`/idp/clients`, `/idp/users`, `/idp/devices`) live natively in
`qits-landing-app` rather than here (qits-6073).

**No page draws navigation of its own** (qits-2481). Every page renders outside the platform chrome
and shows nothing but itself.

**Every page loads lazily.** Each route is its own lazy chunk so a visitor at `/idp/login` downloads
only the sign-in flow.

**`login` and `register` talk to `/idp/api/auth/*`.** `connect/cli` makes no network requests at
all: it reads the PKCE code from its query string, strips it from the address bar, and lets the
person copy it.

**Passkeys need a secure context, and one real address does not have one.** `localhost` and
loopback count as secure over plain http, so the ordinary `http://localhost:8080` route runs the
ceremony with no TLS. A raw IP does not — and `http://<wsl-ip>:8080` is today's path from a
Windows browser to this platform. Both pages check `window.isSecureContext`, draw no passkey button
where it is false, and say so in one sentence; the password path works from everywhere and is what
automated tests use.

**Registration is gated by a token, not closed.** The platform's bootstrap mints one register token
and prints it in its closing report. The page takes it, spends it once, and the account it makes is
the installation's first administrator. A token also ends by itself, 24 hours after it
was made by default (qits-5478). Users are per-installation by decision, so a second platform starts
from its own token — which is also why a passkey's binding to the relying-party id
costs nothing here.

**A device that joined with the token is asked about** (qits-5479). A token `qits_idp_…` also connects
one device, and a stranger may have used the link first. So `/idp/register` names the device and when
it joined, and asks whether it is the person's. Only "yes" sends `keepDevice: true`; after anything
else the idp disconnects the device.

**Bare `/idp/` redirects to `/idp/login`.** Unknown paths under `/idp/` render `NotFound` with a
link back to `/idp/login`.

Note what is _not_ under this SPA even though it shares the segment: this service's protocol surface
sits at `/idp/token`, `/idp/jwks` and `/idp/.well-known/openid-configuration`, beside these pages
rather than under an `/api` of its own. Those are answered by the service and never reach this
application.

## How it is served

`qits-idp-goservice` carries this repository as its `webui` git submodule, builds it, and serves
the bundle at `/idp/`. The segment is spelled here as `baseHref` in `angular.json`. This repository
ships no container image of its own.

Note the known wart, which is every client's alike: bare `/idp` (no trailing slash) is a 404.
`/idp/` works.

## Development server

```bash
ng serve
```

Then open `http://localhost:4200/`. `proxy.conf.json` forwards this service's whole surface —
`/idp/api`, `/idp/token`, `/idp/jwks`, `/idp/.well-known` and `/idp/q` — to a gateway on
`localhost:8080`, because `ng serve` puts no gateway in front. In a deployment every call is a
same-origin path behind the real gateway.

Sign-in works against that proxy, and it works because the proxy is same-origin. The ceremony spans
two requests and the challenge travels between them in a `_quarkus_webauthn_challenge` cookie the
page never reads; a cross-origin arrangement would drop it and the second call would fail with
nothing on screen to explain why. `http://localhost:4200` is a secure context in its own right, so
passkeys run here — but the relying-party id the service is configured with must match the host the
browser is on, or the authenticator refuses before any request is made.

## Running the checks

```bash
npm run lint && npm test && npm run build
```

The same three, in the same order, are what `.config/qits/release.yml` (`spa-frontend` archetype)
runs — once per release request, on the folded `release/<id>` branch, with its verdict gating the
release. Nothing builds on a push any more.
Note what that pipeline installs from: the npm proxy behind it is qits-platform-mirror, and the
`@qits` scope comes from qits-artifacts — so a run here cannot be green while either service is
down. Their deploys are taken alone, with the CI queue empty.

Installing on a developer machine needs a registry credential, and it is not in this repository:
`.npmrc` here carries the routing only. `qits help guide --for workstation` sets up the credential
(`qits registry-login --configure`). CI takes both the addresses and the credential from the step
environment.

## Building

```bash
ng build
```

The bundle lands in `dist/qits-platform-spa-idp/browser`. Three lazy chunks come out beside the
initial one, one per auth page — that is the routing above, visible in the output.

## Running unit tests

```bash
ng test
```

Vitest on jsdom — no browser, which is what lets CI run them.
