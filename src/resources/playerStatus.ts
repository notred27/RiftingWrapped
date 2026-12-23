import type { PlayerStatus } from '../types/api.ts';

// "done_with_errors": finished, but a few matches failed to load.
const READY_STATUSES = new Set<PlayerStatus | undefined>(["done", "done_with_errors"]);

export function isWrapReady(status: PlayerStatus | undefined) {
    return READY_STATUSES.has(status);
}
