import {
  EMAIL_SIGN_UP_PATH,
  INVITATION_PATH,
  MEMBERFUL_CALLBACK_PATH,
  MEMBERFUL_CONNECTION_CODES_PATH,
  MEMBERFUL_CONNECTIONS_PATH,
  MEMBERFUL_SIGN_IN_PATH,
  MEMBERFUL_WEBHOOK_PATH,
  SIGN_UP_PATH,
  type AccountSettings,
} from "@atoll/protocol";
import { SSO_CALLBACK_PATH, SSO_CONNECTIONS_PATH, SSO_SETTINGS_PATH, SSO_SIGN_IN_PATH } from "@atoll/protocol/sso";
import { jsonBodyOf } from "./bodies";
import { pilotLocked, type Env } from "./env";
import type { JoinableAccount } from "./workspace-store";

// Restricted mode, for small private deployments. With ATOLL_PILOT_LOCK "true" (wrangler.pilot.jsonc)
// the deployment is invite-only and must cost nothing. People join only with an invitation's link, which
// an administrator copies and sends privately, since restricted mode sends no email. Everything that
// could cost money or let someone in another way stays off, whatever the account has stored: uploads to
// R2 and Images, huddles, Atoll AI and AI apps, Resend, open sign-up, the join link, Email domain,
// signing in with just a name, Memberful and single sign-on. Turning those off still works. Chat and
// push work as always. With the mode off, none of this changes anything. The Worker and rooms see no R2
// or Images in restricted mode, but the Workspace still sees a bound bucket, for its deletes only; the
// wrangler.pilot.jsonc template binds none.

/** What the API answers a request restricted mode refuses. */
export const PILOT_LOCKED = "This is turned off in restricted mode";

/** Every way in but an invitation, which restricted mode keeps off. */
const WAYS_IN_OFF = {
  joinLink: false,
  openSignUp: false,
  memberfulJoin: false,
  memberfulSignIn: false,
  ssoJoin: false,
  ssoSignIn: false,
  emailDomainSignUp: false,
} as const satisfies AccountSettings;

/** `account` as restricted mode leaves it: every way in but an invitation off, whatever is stored. */
export const withPilotLock = (env: Env, account: JoinableAccount): JoinableAccount => (pilotLocked(env) ? { ...account, ...WAYS_IN_OFF } : account);

/**
 * `env` without the bindings that can cost money, R2's FILES and Cloudflare Images, while restricted mode
 * is on, as the Worker and rooms take it. The Workspace keeps FILES, to delete with.
 */
export const withoutPaidBindings = (env: Env): Env => (pilotLocked(env) ? { ...env, FILES: undefined, IMAGES: undefined } : env);

/** Pages for joining or signing in other than with an invitation, which answer 404 in restricted mode. */
const LOCKED_PAGES = new Set([SIGN_UP_PATH, EMAIL_SIGN_UP_PATH, MEMBERFUL_SIGN_IN_PATH, MEMBERFUL_CALLBACK_PATH, MEMBERFUL_WEBHOOK_PATH, SSO_SIGN_IN_PATH, SSO_CALLBACK_PATH]);


/** API requests the lock refuses whatever their body: `METHOD path`. */
const LOCKED_REQUESTS = new Set([
  "POST /api/join",
  "POST /api/email_links",
  "POST /api/memberful_codes",
  "PUT /api/memberful_codes",
  `POST ${MEMBERFUL_CONNECTIONS_PATH}`,
  `POST ${MEMBERFUL_CONNECTION_CODES_PATH}`,
  `PUT ${MEMBERFUL_CONNECTION_CODES_PATH}`,
  `POST ${SSO_CONNECTIONS_PATH}`,
  "PUT /api/account/memberful_keys",
  `PUT ${SSO_SETTINGS_PATH}`,
  "PUT /api/account/resend_api_key",
  "PUT /api/account/huddles",
  "PUT /api/account/huddles/relay",
  "PUT /api/account/assistant",
  "POST /api/account/assistant/offered",
]);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * What restricted mode answers `request` in place of the app, or null while the mode is off or lets the
 * request through. A request that only turns something off, or changes something else, goes through.
 */
export async function pilotRefusal(request: Request, env: Env, pathname: string): Promise<Response | null> {
  if (!pilotLocked(env)) return null;
  const { method } = request;
  if (LOCKED_PAGES.has(pathname) || (pathname.startsWith("/join/") && pathname !== INVITATION_PATH)) return new Response(null, { status: 404 });
  // The join link's form, and Email domain's, but never an invitation's.
  const joining = method === "POST" && pathname.startsWith("/api/join/") && pathname !== "/api/join/invitation";
  if (joining || LOCKED_REQUESTS.has(`${method} ${pathname}`)) return refused();
  if (method === "PATCH" && pathname === "/api/account") {
    const body = await jsonBodyOf(request.clone());
    const settings = isObject(body) && isObject(body.settings) ? body.settings : {};
    return Object.keys(WAYS_IN_OFF).some((key) => settings[key] === true) ? refused() : null;
  }
  if (method === "PUT" && pathname === "/api/account/outside_ai") {
    const body = await jsonBodyOf(request.clone());
    return isObject(body) && body.on === true ? refused() : null;
  }
  return null;
}

const refused = () => Response.json({ error: PILOT_LOCKED }, { status: 403 });
