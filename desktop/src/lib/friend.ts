// Focus with a friend, with no server: an invite code holds the start time and length.
// Both apps start the same session at the same moment, wherever each person is.

export interface FriendSession { start: number; min: number }

/** "GS-" + start (minutes since 1970, base 36) + "-" + minutes. Same moment in every time zone. */
export function makeInvite(start: number, min: number): string {
  return `GS-${Math.floor(start / 60000).toString(36).toUpperCase()}-${min}`;
}

export function parseInvite(text: string): FriendSession | null {
  const m = /GS-([0-9A-Z]{4,9})-(\d{1,3})/i.exec(text.trim());
  if (!m) return null;
  const start = parseInt(m[1], 36) * 60000;
  const min = Number(m[2]);
  if (!Number.isFinite(start) || min < 5 || min > 180) return null;
  // Codes are for sessions that start within a day and haven't ended.
  if (start > Date.now() + 24 * 3600_000 || start + min * 60000 < Date.now()) return null;
  return { start, min };
}

export function inviteText(start: number, min: number): string {
  const t = new Date(start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return `Focus with me on GoalStack: ${min} minutes starting at ${t} (my time). In GoalStack, open Focus, then Focus with a friend, and paste this code: ${makeInvite(start, min)}`;
}
