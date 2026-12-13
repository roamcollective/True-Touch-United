# Handover notes (for whoever owns the site)

Everything here is free except the domain renewal.

## Accounts the owner needs
| What | Used for | Cost |
|---|---|---|
| GitHub account/organization | Holds the site files and the edit history | Free |
| Vercel account (Hobby) | Builds and hosts the site | Free |
| Domain registrar login (truetouchunited.com is registered at Wix) | Domain renewal and DNS | Domain renewal only |
| Web3Forms key | Emails contact-form messages | Free |
| Zeffy account | Donations (already theirs) | Free |

## One-time dashboard login setup (about 10 minutes, free)
1. On GitHub (as the owner account/organization): Settings → Developer settings → OAuth Apps → **New OAuth App**.
   - Homepage URL: `https://www.truetouchunited.com`
   - Authorization callback URL: `https://www.truetouchunited.com/api/callback`
2. Copy the **Client ID**, generate a **Client secret**.
3. In Vercel → the project → Settings → Environment Variables, add `GITHUB_OAUTH_ID` and `GITHUB_OAUTH_SECRET` (Production), then redeploy.
4. In `admin/config.yml`, set `backend.repo` to the repository's final `owner/name` if it has moved.
5. Add each editor as a collaborator (Write access) on the repository. They sign in at `/admin/` with their own free GitHub account.

If you skip steps 1-3, editors can still sign in with "Sign In Using Access Token" (a GitHub personal access token), which is more technical.

## Contact form
The form posts to Web3Forms with the access key in `content/site.json` (`contactForm.accessKey`).
Create a free key at web3forms.com using the email address that should receive messages and paste it in via **Site settings → Contact form delivery**.

## Known items in the existing content (not changed in this update)
See the report in the project notes: expired countdown/event dates, a broken gallery image path, a non-working newsletter box, and oversized photos.
