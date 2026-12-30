# Goodstuff Work accounts

The Goodstuff Work Supabase project is in London (`eu-west-2`). The app uses its
publishable key for email/password authentication and narrowly scoped access RPCs.
Chats, projects, files and settings remain on the device or local host.

## First administrator

The private bootstrap record is prepared for `marketing@titangw.co.za`.
Register with that address and follow its email confirmation link. Once Supabase
confirms ownership, the database promotes that account exactly once. Other new
accounts remain pending until an administrator approves them.

Open Settings → Profile → Manage account on desktop or web, or Account in the
standalone menu, to manage users and log out. Administrators can approve, suspend
until a specified time, suspend indefinitely, or unban accounts.

## Authentication configuration

In the Supabase dashboard, enable email/password sign-in and email confirmation.
Configure a production SMTP provider for reliable delivery to users outside the
Supabase organization. Add the exact deployed web origin and callback URL to the
Auth redirect allowlist. For the packaged desktop and Android app, add
`http://127.0.0.1:4318/?work_auth=callback`,
`http://127.0.0.1:4317/?work_auth=callback` for local development, and
`goodstuffwork://auth/callback` for Android. Set the Site URL to the intended
web deployment when one exists. The connected tools used for setup do not expose
Auth redirect or SMTP settings, so these dashboard settings require configuration
where they are not already present.

The app uses the implicit email callback flow. Android receives its callback via
the app link scheme. Desktop email links open the local web host in the browser.
Keep the desktop host running when opening a desktop recovery link.

## Security boundaries

Private database tables have RLS enabled and no direct client grants. The public
RPCs check the current database account status and session, and admin operations
also check the administrator flag. No service-role key is included in the app.
The host verifies access online for protected API calls and socket messages.
It rechecks connected sessions periodically and stops local work when no approved
session remains. Standalone clients also require periodic online verification.

The local workspace is shared within a host installation. This gate does not
separate files between approved users on that host. Someone controlling the
computer can read local files, change the client or run a modified host. Access
checks cannot provide tamper-proof protection for local data or revoke copies
already made. Use operating-system accounts and disk encryption where local
isolation is needed.
