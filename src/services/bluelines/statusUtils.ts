import type {
  AllowIncoming,
  KnownStatus,
  PresenceEntry,
  SelfState,
} from '@bluelines-stream/sdk';

export type SelfSwitchChoice = KnownStatus | 'hidden';

export function getEffectiveSelfStatus(
  self: Pick<SelfState, 'visible' | 'status'> | null | undefined,
  now = Date.now()
): SelfSwitchChoice {
  if (!self) return 'available';
  if (!self.visible) return 'hidden';
  const s = self.status;
  if (!s || (s.expiresAt && Date.parse(s.expiresAt) <= now)) {
    return 'available';
  }
  if (s.state === 'callme' || s.state === 'available' || s.state === 'busy') {
    return s.state;
  }
  return 'available';
}

export function getStatusRemainingMinutes(
  expiresAt?: string,
  now = Date.now()
): number | null {
  if (!expiresAt) return null;
  const diff = Date.parse(expiresAt) - now;
  if (!Number.isFinite(diff) || diff <= 0) return null;
  return Math.max(1, Math.ceil(diff / 60_000));
}

export interface GroupedPresence {
  callme: PresenceEntry[];
  online: PresenceEntry[];
  offline: PresenceEntry[];
}

export function groupPresenceList(people: PresenceEntry[]): GroupedPresence {
  return {
    callme: people.filter((p) => p.state === 'callme'),
    online: people.filter((p) => p.state === 'available' || p.state === 'busy'),
    offline: people.filter((p) => p.state === 'offline'),
  };
}

export function canCallPresence(person: Pick<PresenceEntry, 'state'>): boolean {
  return person.state === 'callme' || person.state === 'available';
}

export function canCallPeerWithPolicy(params: {
  person?: Pick<PresenceEntry, 'state'>;
  allowIncoming?: AllowIncoming;
  isFollowing: boolean;
  isFollower: boolean;
  isBlocked?: boolean;
}): boolean {
  if (!params.person || !canCallPresence(params.person)) return false;
  if (params.isBlocked) return false;
  const policy: AllowIncoming = params.allowIncoming ?? 'following-or-follower';
  if (policy === 'all') return true;
  if (policy === 'mutuals') return params.isFollowing && params.isFollower;
  return params.isFollowing || params.isFollower;
}

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (chunkSize <= 0) return [items];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    out.push(items.slice(i, i + chunkSize));
  }
  return out;
}

export function formatCallElapsed(
  connectedAt: number | null,
  now = Date.now()
): string {
  if (connectedAt === null) return '00:00';
  const totalSec = Math.max(0, Math.floor((now - connectedAt) / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatTimeRemaining(
  endsAt: number | null,
  now = Date.now()
): { show: boolean; urgent: boolean; beep: boolean; text: string } {
  if (endsAt === null) {
    return { show: false, urgent: false, beep: false, text: '' };
  }
  const leftMs = endsAt - now;
  if (leftMs >= 60 * 60_000) {
    return { show: false, urgent: false, beep: false, text: '' };
  }
  const clamped = Math.max(0, Math.ceil(leftMs / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return {
    show: true,
    urgent: leftMs < 60_000,
    beep: leftMs > 0 && leftMs <= 10_000,
    text: `残り ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}
