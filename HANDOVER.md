# Handover notes: True Touch United website editor

*Updated 2026-12-16. Plan decided by Kev: Roam keeps hosting (GitHub repo roamcollective/True-Touch-United and Roam's Vercel project). Editors sign in with an email code, no GitHub account needed.*

Everything here is free except the domain renewal.

## How editing works
1. The editor opens **https://www.truetouchunited.com/admin/**.
2. They type their email and press **Send me a code**.
3. If that email is on the editor list, a 6-digit code arrives by email. It expires after 10 minutes and works once.
4. They enter the code and the Sveltia editor opens. They stay signed in for 7 days on that browser.
5. **Save** commits the change to the site. The site rebuilds and the change is live in about a minute.
6. **Log out** (bottom right) ends the session.

The browser never receives a GitHub token. The site's server checks the sign-in cookie and talks to GitHub with a token that only Roam holds.

## Adding or removing an editor
The editor list is the Vercel environment variable **EDITOR_EMAILS**.

1. Vercel -> project **true-touch-united** -> Settings -> Environment Variables.
2. Edit **EDITOR_EMAILS** (Production). Use a comma-separated list, for example: `thane@example.com, other@example.com` (replace with the real addresses).
3. Save, then redeploy Production so the change takes effect (Deployments -> the current Production deployment -> Redeploy).
4. **To add:** add the email to the list. **To remove:** delete the email from the list. Their existing sessions stop working once the redeploy is live, because every request checks the list.

Editors do not need a GitHub account, a Vercel account, or a password.

## Environment variables (Production)
| Name | Purpose |
|---|---|
| `EDITOR_EMAILS` | Comma-separated emails allowed to edit |
| `EDITOR_SESSION_SECRET` | Random secret, at least 32 characters, used to sign codes and sessions. Changing it signs everyone out. |
| `RESEND_API_KEY` | Sends the code emails (Roam's Resend account) |
| `GITHUB_CMS_TOKEN` | GitHub token used by the server to save changes. Fine-grained, only this repository, Contents: Read and write. |
| `EDITOR_EMAIL_FROM` | Optional. Sender shown on the code email. Default: `True Touch United Website <noreply@roamprints.studio>` |
| `CMS_GIT_BRANCH` | Optional. Forces the branch saves go to. Leave unset: Production saves to `main`, previews save to their own branch and never to `main`. |

## Limits and safety
- Codes: 6 digits, 10 minutes, single use, at most 5 wrong tries per code.
- Code requests: at most 3 per email and 10 per IP address in 15 minutes. Code checks: at most 20 per IP in 15 minutes.
- An email that is not on the list gets exactly the same reply as one that is, and no email is sent.
- The session cookie is signed, HttpOnly, Secure and SameSite=Lax.
- The server only lets the editor read and save this one repository, and only on the branch that deployment edits.
- The old GitHub sign-in addresses (`/api/auth`, `/api/callback`) are switched off and answer "no longer used".
- Codes are not kept in a database. The code is tied to a signed cookie in the browser that asked for it, so it only works in that browser. The "already used" record and the rate-limit counters live in server memory, per instance, so they are best effort across serverless instances.

## Contact form
The form posts to Web3Forms with the access key in `content/site.json` (`contactForm.accessKey`). It can be changed in the editor under **Site settings -> Contact form delivery**.

## Known items in the existing content (not changed)
The expired April 19 launch event and countdown, the Saturday/Sunday mismatch on the Events page, the broken gallery image path, the newsletter box that is not connected, and large photos.
