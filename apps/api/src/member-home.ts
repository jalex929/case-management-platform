/**
 * The member view (DECISIONS.md 2026-12-07): what a signed-in member sees about their own case.
 * Plain words, operational only. Staff wording (hold reasons written for case managers) is mapped
 * to member wording here; anything unmapped gets a neutral line instead of the staff text.
 */
import type { CaseStatus, MemberHome } from 'contracts';

/** Staff paths a member may call. Everything else under /api/ answers 403 for a member. */
export const MEMBER_ALLOWED = new Set(['GET /api/me', 'GET /api/member/home']);

const STATUS_TEXT: Record<CaseStatus, string> = {
  open: 'Your case is open. Your case manager is setting up the first steps with you.',
  in_progress: 'Your case is active. Your case manager is arranging the services and appointments you agreed on.',
  on_hold: 'Your case is paused for now.',
  closed: 'Your case is closed. If you need help again, contact the team.',
};

/** Seeded staff hold reasons (seed/notes.ts) in member wording. */
const HOLD_TEXT: Record<string, string> = {
  'Waiting for the ride provider to finish switching vendors.':
    'The ride service is moving to a new company. Rides can be booked again once that is done.',
  'Member asked to pause outreach while settling into the new home.':
    'You asked for a short break from calls while you settle into your new home.',
  "On the community center's waitlist for the Thursday program.":
    "You are on the community center's waitlist for the Thursday program. They will call when a spot opens.",
  "Waiting for the agency to assign a support worker in the member's area.":
    'The home support agency is finding a support worker for your area. They will call when one is assigned.',
  'Waiting for Riverside Family Practice to confirm its next opening.':
    'Riverside Family Practice is checking for its next opening. Your case manager will book your visits once there is a date.',
  "Waiting for the errand program's first visit date.": 'The errand program will call you with a first visit date.',
  'Waiting for signed paperwork to come back by mail.':
    'We are waiting for your signed paperwork to come back by mail.',
  'Member is staying with family out of state until mid-January.':
    'You are staying with family out of state. Planning starts again when you are back.',
  'Member is in a short hospital stay; planning resumes after discharge.':
    'Planning is paused while you are in the hospital and starts again after you go home.',
};
const HOLD_FALLBACK = 'Your case manager can tell you more about the pause.';

/** Fictional contact details: 555-01xx numbers and example.org addresses are reserved for examples. */
const TEAM_CONTACT: Record<string, { phone: string; email: string }> = {
  'TEAM-community': { phone: '(555) 010-0140', email: 'community-support@example.org' },
  'TEAM-transitions': { phone: '(555) 010-0175', email: 'care-transitions@example.org' },
};
const DEFAULT_CONTACT = { phone: '(555) 010-0100', email: 'care-team@example.org' };
const HOURS = 'Weekdays, 8 AM to 5 PM';

export interface MemberHomeInput {
  caseId: string;
  firstName: string;
  status: CaseStatus;
  holdReason: string | null;
  caseManager: { displayName: string; title: string } | null;
  team: { id: string; name: string };
  /** The earliest active task date on or after today. Task titles are internal and never passed in. */
  nextDate: string | null;
  preferredContactMethod: MemberHome['preferredContactMethod'];
}

export function toMemberHome(i: MemberHomeInput): MemberHome {
  const who = i.caseManager ? i.caseManager.displayName.split(' ')[0] : 'Your care team';
  const contact = TEAM_CONTACT[i.team.id] ?? DEFAULT_CONTACT;
  return {
    firstName: i.firstName,
    caseId: i.caseId,
    status: i.status,
    statusText: STATUS_TEXT[i.status],
    holdText:
      i.status === 'on_hold' ? (i.holdReason ? (HOLD_TEXT[i.holdReason] ?? HOLD_FALLBACK) : HOLD_FALLBACK) : null,
    caseManager: i.caseManager,
    team: { name: i.team.name, ...contact, hours: HOURS },
    nextContact:
      i.status !== 'closed' && i.nextDate
        ? { date: i.nextDate, text: `${who} plans to be in touch with you by this date.` }
        : null,
    preferredContactMethod: i.preferredContactMethod,
  };
}
