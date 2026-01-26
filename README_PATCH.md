Patch: Show Lots/Review in Admin User Profile (No Cache)

This patch replaces:
- app/admin/extension-users/[email]/page.jsx

It renders Lots + Review directly from Vercel KV keys:
- awad:ext:lots:<email>
- awad:ext:review:<email>

How to apply:
1) Copy the `app/` folder from this ZIP into your repo root (merge/overwrite).
2) Commit + push to the same branch deployed on Vercel.
3) Open /admin/extension-users/<email> and refresh.

Notes:
- Uses @vercel/kv (already in your project).
- Forces dynamic rendering to avoid Next.js caching.
