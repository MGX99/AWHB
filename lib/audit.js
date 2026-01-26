import { kv } from '@vercel/kv';

export const runtime = 'nodejs';

// Primary activity stream for the dashboard.
const KEY = 'awad:ext:events';
// Legacy key kept for backward compatibility with older deployments.
const LEGACY_KEY = 'awad:events';
const MAX_KEEP = 2000; // keep last 2000 events

export async function audit({ type, actor, target, details } = {}) {
  try {
    const item = {
      type: String(type || 'event'),
      actor: actor == null ? '—' : String(actor),
      target: target == null ? '' : String(target),
      details: details == null ? null : details,
      at: Date.now(),
    };
    // Write to the primary key.
    await kv.lpush(KEY, JSON.stringify(item));
    await kv.ltrim(KEY, 0, MAX_KEEP - 1);

    // Also write to legacy key so Activity keeps working across deployments.
    await kv.lpush(LEGACY_KEY, JSON.stringify(item));
    await kv.ltrim(LEGACY_KEY, 0, MAX_KEEP - 1);
  } catch (e) {
    // Never break the primary action because of audit logging.
  }
}
