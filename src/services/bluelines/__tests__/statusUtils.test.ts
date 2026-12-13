import {
  getBluelinesErrorText,
  getHangupReasonText,
} from '@/src/services/bluelines/locales';
import {
  canCallPeerWithPolicy,
  canCallPresence,
  chunkArray,
  formatCallElapsed,
  formatTimeRemaining,
  getEffectiveSelfStatus,
  getStatusRemainingMinutes,
  groupPresenceList,
} from '@/src/services/bluelines/statusUtils';

describe('Bluelines statusUtils', () => {
  test('getEffectiveSelfStatus returns hidden when visible is false', () => {
    expect(
      getEffectiveSelfStatus({
        visible: false,
        status: { state: 'callme', createdAt: '2026-12-11T00:00:00Z' },
      })
    ).toBe('hidden');
  });

  test('getEffectiveSelfStatus falls back to available when status expired', () => {
    const now = Date.parse('2026-12-11T01:00:00Z');
    expect(
      getEffectiveSelfStatus(
        {
          visible: true,
          status: {
            state: 'callme',
            expiresAt: '2026-12-11T00:59:59Z',
            createdAt: '2026-12-11T00:29:59Z',
          },
        },
        now
      )
    ).toBe('available');
  });

  test('getStatusRemainingMinutes computes positive remaining minutes', () => {
    const now = Date.parse('2026-12-11T00:00:00Z');
    const expiresAt = '2026-12-11T00:14:20Z';
    expect(getStatusRemainingMinutes(expiresAt, now)).toBe(15);
    expect(getStatusRemainingMinutes('2026-12-10T23:59:00Z', now)).toBeNull();
  });

  test('groupPresenceList groups callme, online, and offline accurately', () => {
    const grouped = groupPresenceList([
      { did: 'did:1', state: 'callme' },
      { did: 'did:2', state: 'available' },
      { did: 'did:3', state: 'busy' },
      { did: 'did:4', state: 'offline' },
    ]);
    expect(grouped.callme.map((p) => p.did)).toEqual(['did:1']);
    expect(grouped.online.map((p) => p.did)).toEqual(['did:2', 'did:3']);
    expect(grouped.offline.map((p) => p.did)).toEqual(['did:4']);
  });

  test('canCallPresence allows only callme and available', () => {
    expect(canCallPresence({ state: 'callme' })).toBe(true);
    expect(canCallPresence({ state: 'available' })).toBe(true);
    expect(canCallPresence({ state: 'busy' })).toBe(false);
    expect(canCallPresence({ state: 'offline' })).toBe(false);
  });

  test('canCallPeerWithPolicy respects allowIncoming and follow relationships', () => {
    const avail = { state: 'available' as const };
    // Default policy ('following-or-follower')
    expect(
      canCallPeerWithPolicy({ person: avail, isFollowing: false, isFollower: false })
    ).toBe(false);
    expect(
      canCallPeerWithPolicy({ person: avail, isFollowing: true, isFollower: false })
    ).toBe(true);
    expect(
      canCallPeerWithPolicy({ person: avail, isFollowing: false, isFollower: true })
    ).toBe(true);

    // 'mutuals'
    expect(
      canCallPeerWithPolicy({
        person: avail,
        allowIncoming: 'mutuals',
        isFollowing: true,
        isFollower: false,
      })
    ).toBe(false);
    expect(
      canCallPeerWithPolicy({
        person: avail,
        allowIncoming: 'mutuals',
        isFollowing: true,
        isFollower: true,
      })
    ).toBe(true);

    // 'all'
    expect(
      canCallPeerWithPolicy({
        person: avail,
        allowIncoming: 'all',
        isFollowing: false,
        isFollower: false,
      })
    ).toBe(true);

    // Blocked always false
    expect(
      canCallPeerWithPolicy({
        person: avail,
        allowIncoming: 'all',
        isFollowing: true,
        isFollower: true,
        isBlocked: true,
      })
    ).toBe(false);
  });

  test('chunkArray splits DIDs into batches of 25', () => {
    const items = Array.from({ length: 53 }, (_, i) => `did:${i}`);
    const chunks = chunkArray(items, 25);
    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(25);
    expect(chunks[1]).toHaveLength(25);
    expect(chunks[2]).toHaveLength(3);
  });

  test('formatCallElapsed formats mm:ss and hh:mm:ss', () => {
    expect(formatCallElapsed(null)).toBe('00:00');
    expect(formatCallElapsed(0, 65_000)).toBe('01:05');
    expect(formatCallElapsed(0, 3_665_000)).toBe('01:01:05');
  });

  test('formatTimeRemaining shows only under 1 hour and marks urgent under 1 min', () => {
    expect(formatTimeRemaining(null)).toEqual({
      show: false,
      urgent: false,
      beep: false,
      text: '',
    });
    expect(formatTimeRemaining(65 * 60_000, 0).show).toBe(false);

    const under1Min = formatTimeRemaining(45_000, 0);
    expect(under1Min.show).toBe(true);
    expect(under1Min.urgent).toBe(true);
    expect(under1Min.beep).toBe(false);

    const under10Sec = formatTimeRemaining(8_000, 0);
    expect(under10Sec.beep).toBe(true);
  });

  test('locales return Japanese strings for error and hangup codes', () => {
    expect(getBluelinesErrorText('already_in_call')).toContain('通話中');
    expect(getHangupReasonText('declined')).toContain('拒否');
  });
});
