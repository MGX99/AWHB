# Secure Browser Control (Global)

This adds a global "Force Logout" control for the Awad Secure Browser / Extension.

## Admin UI
Open:
- `/admin/secure-browser`

Buttons:
- **Force Logout (Global)**: sets `forceLogoutNonce = Date.now()` in KV
- **Clear Flag**: clears the nonce

## Public endpoint (for Electron)
- `GET /api/secure-browser/control`
Returns JSON containing `forceLogoutNonce`.

## Admin endpoint
- `POST /api/secure-browser/control-set`
Protected by `awad_admin_auth=1` cookie via middleware.
