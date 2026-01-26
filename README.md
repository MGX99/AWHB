# awadcarawad — Upload Center (Vercel)

Enterprise-minimal upload dashboard for **Awad Cars Checker** (sharp-corner dark UI).

## Features
- Black professional UI (sharp corners, minimal)
- Login page (Username + Password) at `/login`
- Upload `cars.xlsx` and `locations.xlsx`
- Files stored in **Vercel Blob**
- Latest public URLs published via **Vercel KV** at `/api/latest` (permissive CORS for the Chrome extension)
- Upload UI (`/`) and upload API (`/api/upload`) are protected by login cookie
- `/api/latest` is NOT protected so the Chrome extension can fetch it directly

## Deploy on Vercel
1. Create a Vercel project from this folder.
2. Add products:
   - **Vercel Blob**
   - **Vercel KV**
3. Add Environment Variables:
   - `ADMIN_USER`
   - `ADMIN_PASS`
   - `BLOB_READ_WRITE_TOKEN`
   - KV variables (created automatically when KV is connected):
     - `KV_URL`
     - `KV_REST_API_URL`
     - `KV_REST_API_TOKEN`
     - `KV_REST_API_READ_ONLY_TOKEN`

## Usage
- Open the deployed site, login, select both files, click **Upload & Publish**
- Verify `/api/latest` returns:

```json
{
  "carsUrl": "https://.../cars.xlsx",
  "locationsUrl": "https://.../locations.xlsx",
  "updatedAt": 1730000000000
}
```

## Windows Auto-Update (Electron)
This project also provides an **admin-only** page to publish new Windows installers:

- Page: `/admin/publish-update`
- It uploads the **Setup EXE** and **.blockmap** to **Vercel Blob**
- It stores the latest metadata in **Vercel KV**
- The Electron app should use this feed URL (Generic provider):

  `https://<YOUR_DOMAIN>/api/updates/win`

After publishing, you can verify:

- `GET /api/updates/win/latest.yml` returns a real YAML (no placeholders)
- The `url:` inside the YAML points to your Blob public URL

If publishing fails, the UI now shows the exact backend error (missing env vars, auth, etc.).

## Notes
- Upload API validates extension and size (max 20MB).
- Filenames are stable (`cars.xlsx`, `locations.xlsx`) to keep the Chrome extension logic simple.
