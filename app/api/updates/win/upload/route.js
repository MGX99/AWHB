import { handleUpload } from '@vercel/blob/client';

// Client-upload endpoint (large files):
// - Generates short-lived client tokens for uploads
// - Receives upload completion callbacks from Vercel Blob
//
// The file bytes go directly from the browser to Vercel Blob (no 4.5MB Vercel Function limit).
export async function POST(request) {
  try {
    // IMPORTANT (Vercel Blob Client Uploads):
    // `handleUpload()` expects the parsed JSON body from the client SDK.
    // If you don't pass `body`, it will throw and the client will show:
    // "Failed to retrieve the client token".
    const body = await request.json();
    return await handleUpload({
      body,
      request,

    // Called before issuing the client token.
    // You can validate pathname/payload here and restrict content types/sizes.
    onBeforeGenerateToken: async (pathname, clientPayload, multipart) => {
      // Only allow EXE and blockmap uploads.
      const lower = String(pathname || '').toLowerCase();
      const allowed =
        lower.endsWith('.exe') ||
        lower.endsWith('.exe.blockmap') ||
        lower.endsWith('.blockmap');

      if (!allowed) {
        throw new Error('Only .exe and .blockmap uploads are allowed.');
      }

      return {
        // Do NOT add random suffix (we want deterministic names like "Awad Car Checker Setup 1.0.2.exe")
        addRandomSuffix: false,
        allowOverwrite: true,

        // Accept common Windows installer content types (browsers differ)
        allowedContentTypes: [
          'application/vnd.microsoft.portable-executable',
          'application/x-msdownload',
          'application/octet-stream',
        ],

        // Optional: 10GB (adjust as you need)
        maximumSizeInBytes: 10 * 1024 * 1024 * 1024,

        // Pass through any metadata you want to receive in onUploadCompleted
        tokenPayload: clientPayload,
      };
    },

    // Called by Vercel Blob after the upload completes.
    // We don't need to persist anything here because your /publish route generates latest.yml.
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        // No-op (you can log if needed)
        void blob;
        void tokenPayload;
      },
    });
  } catch (err) {
    // If this endpoint returns HTML (redirect) or a generic 500, the client SDK reports:
    // "Failed to retrieve the client token".
    // Returning a JSON error here makes debugging straightforward.
    return new Response(
      JSON.stringify({
        ok: false,
        error: String(err?.message || err),
        hint: 'If you see this in the UI, ensure BLOB_READ_WRITE_TOKEN is set and the endpoint is not redirected by middleware.',
      }),
      { status: 500, headers: { 'content-type': 'application/json' } }
    );
  }
}
