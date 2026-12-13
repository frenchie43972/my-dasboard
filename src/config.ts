// Public settings that need a one-time setup step. None of these are secrets:
// a Google OAuth client ID is public by design, and the worker URL is just an address.

/** Google Cloud OAuth client ID (Web application) for read-only calendar access. Empty = not set up yet. */
export const GOOGLE_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''

/** The dashboard's Cloudflare Worker (`worker/`): train status at its root, shopping list under /list. Empty = not set up yet. */
export const WORKER_URL: string = (import.meta.env.VITE_TRAIN_WORKER_URL ?? '').replace(/\/$/, '')
/** Train status lives at the worker's root. */
export const TRAIN_WORKER_URL = WORKER_URL
