/**
 * Seeded case notes: the story behind each case. Intake, the service being coordinated, contact
 * attempts, appointment coordination, and why a case is on hold or closed.
 *
 * Operational wording only. Notes describe scheduling, contact and paperwork, never diagnoses,
 * symptoms or clinical judgments. Every person and organization named here is fictional.
 *
 * Notes use their own random stream, so adding them does not change any member, case or task.
 */
import { addDays, type DateOnly, type NoteType } from 'contracts';
import { nextId, type Db } from '../db.ts';

type Template = { type: NoteType; subject: string; body: string };

/** Placeholders: {first} member's name, {mgr} case manager's first name. */
const BY_SUMMARY: Record<string, Template[]> = {
  'Coordinating transportation for recurring appointments.': [
    {
      type: 'appointment_coordination',
      subject: 'Ride request for Tuesday appointments',
      body: "Called Lakeshore Ride Share to set up a standing pickup for {first}'s Tuesday appointments. Pickup window is 8:30 to 9:00 AM. Confirmation number added to the case file.",
    },
    {
      type: 'phone_contact',
      subject: 'Confirmed pickup address with member',
      body: '{first} confirmed the pickup address and asked for a call the evening before each ride. Added the reminder call to the plan.',
    },
    {
      type: 'general_update',
      subject: 'Return ride missed last week',
      body: 'The return ride did not arrive last Tuesday; {first} got home with a neighbor. Reported it to the ride provider and asked them to confirm return times in writing.',
    },
  ],
  'Recently moved; updating contact details and appointment schedule.': [
    {
      type: 'administrative',
      subject: 'New address recorded',
      body: '{first} moved to a new apartment across town. Updated the address and mailing preferences. Old phone number still works for now.',
    },
    {
      type: 'phone_contact',
      subject: 'Reviewed upcoming appointments after move',
      body: 'Went through the next month of appointments with {first}. Two are now farther away; {first} asked about closer locations. Will check options with the scheduling offices.',
    },
    {
      type: 'appointment_coordination',
      subject: 'Moved two appointments to a closer location',
      body: "Both scheduling offices agreed to move {first}'s visits to the Eastside location. New dates confirmed and sent to {first} by text.",
    },
  ],
  'Follow-up on referral to community support services.': [
    {
      type: 'general_update',
      subject: 'Referral sent to Harbor Street Community Center',
      body: 'Sent the referral for the weekly meal and social program. The center said intake calls usually happen within two weeks.',
    },
    {
      type: 'follow_up_attempt',
      subject: 'Checked on referral status',
      body: 'Called the community center. The referral is received and {first} is on the list for an intake call next week.',
    },
    {
      type: 'phone_contact',
      subject: 'Member completed intake with the center',
      body: '{first} finished the intake call and starts the Thursday program next week. {first} asked for help with a ride for the first visit.',
    },
  ],
  'Arranging home support visits and confirming schedule.': [
    {
      type: 'appointment_coordination',
      subject: 'Home support visits scheduled',
      body: "Set up home support visits on Mondays and Thursdays, 10 AM to noon, with Brightway Home Services. Sent {first} the schedule and the agency's contact number.",
    },
    {
      type: 'phone_contact',
      subject: 'First visit went ahead as planned',
      body: '{first} said the first visit went well and the visit times work. Asked to keep the same support worker if possible; passed that on to the agency.',
    },
    {
      type: 'general_update',
      subject: 'Agency changing support worker next month',
      body: 'Brightway let us know the regular support worker is moving to another route next month. Asked them to introduce the new worker before the change.',
    },
  ],
  'Reviewing communication preferences after missed contacts.': [
    {
      type: 'follow_up_attempt',
      subject: 'No answer, voicemail left',
      body: 'Called {first} at the number on file. No answer; left a voicemail with a callback number and the best times to reach the office.',
    },
    {
      type: 'follow_up_attempt',
      subject: 'Second attempt by text',
      body: 'Sent a short text asking {first} how they prefer to be contacted. No reply yet.',
    },
    {
      type: 'phone_contact',
      subject: 'Member prefers texts in the afternoon',
      body: '{first} called back and said texts after 2 PM work best; phone calls in the morning get missed. Updated the contact preferences.',
    },
  ],
  'Supporting appointment coordination across two providers.': [
    {
      type: 'appointment_coordination',
      subject: 'Lined up visits with both offices',
      body: "Coordinated with Northgate Clinic and Riverside Family Practice so {first}'s visits fall on the same day when possible. Next pair of visits is booked two hours apart.",
    },
    {
      type: 'administrative',
      subject: 'Records request sent between offices',
      body: "With {first}'s signed release on file, asked Northgate to send visit summaries to Riverside ahead of the next appointment.",
    },
    {
      type: 'phone_contact',
      subject: 'Confirmed both appointments with member',
      body: 'Read the times and addresses back to {first}, who wrote them down. Will text a reminder the day before.',
    },
  ],
  'Checking in after a change in daily living support needs.': [
    {
      type: 'phone_contact',
      subject: 'Check-in call about daily support',
      body: '{first} said getting groceries has become harder since the bus route changed. Discussed delivery options and a weekly errand service.',
    },
    {
      type: 'general_update',
      subject: 'Errand service application started',
      body: 'Started the application for the Meadowlark Errand Program with {first} on the phone. The program will call {first} to set up a first visit.',
    },
    {
      type: 'follow_up_attempt',
      subject: 'Left message about errand program',
      body: 'Called to see whether the errand program has been in touch. No answer; left a voicemail and will try again next week.',
    },
  ],
  'Confirming enrollment paperwork with the member.': [
    {
      type: 'administrative',
      subject: 'Enrollment packet mailed',
      body: "Mailed the enrollment packet with a prepaid return envelope. Highlighted the two pages that need {first}'s signature.",
    },
    {
      type: 'follow_up_attempt',
      subject: 'Checked whether packet arrived',
      body: 'Called {first} to confirm the packet arrived. It did; {first} plans to send it back this week.',
    },
    {
      type: 'administrative',
      subject: 'Signed pages received',
      body: 'Signed pages came back by mail. One date was missing; sent a sticky-flagged copy for {first} to date and return.',
    },
  ],
};

const GENERIC: Template[] = [
  {
    type: 'follow_up_attempt',
    subject: 'No answer, will try again',
    body: 'Called {first} at the number on file. No answer. Will try again at a different time of day.',
  },
  {
    type: 'phone_contact',
    subject: 'Monthly check-in',
    body: 'Monthly check-in with {first}. Current arrangements are working and nothing needs to change right now.',
  },
  {
    type: 'general_update',
    subject: 'Updated emergency contact',
    body: '{first} asked to add their sister as an emergency contact. Details recorded.',
  },
];

type Hold = {
  reason: string;
  body: string;
  /** The story stops after this many theme notes, so the hold follows on from what happened. */
  upTo?: number;
};

/** Why a case is paused, matched to its story. Each is also the note that put the case on hold. */
const HOLD_BY_SUMMARY: Record<string, Hold> = {
  'Coordinating transportation for recurring appointments.': {
    reason: 'Waiting for the ride provider to finish switching vendors.',
    body: "Lakeshore Ride Share is moving {first}'s standing order to a new vendor and can't book rides until that's done, in about three weeks. Pausing the case until then.",
  },
  'Recently moved; updating contact details and appointment schedule.': {
    reason: 'Member asked to pause outreach while settling into the new home.',
    body: '{first} asked for a two-week break from calls while settling into the new apartment. Will reach out after that.',
  },
  'Follow-up on referral to community support services.': {
    reason: "On the community center's waitlist for the Thursday program.",
    body: 'Harbor Street Community Center told us the Thursday program is full until January and put {first} on its waitlist. Pausing until they call with a start date.',
    upTo: 2,
  },
  'Arranging home support visits and confirming schedule.': {
    reason: "Waiting for the agency to assign a support worker in the member's area.",
    body: "Brightway Home Services has no support worker covering {first}'s area until next month. Pausing new visits; the agency will call when a worker is assigned.",
  },
  'Supporting appointment coordination across two providers.': {
    reason: 'Waiting for Riverside Family Practice to confirm its next opening.',
    body: 'Riverside Family Practice has no openings until next month and will call back with a date. Pausing until both visits can be booked on the same day.',
  },
  'Checking in after a change in daily living support needs.': {
    reason: "Waiting for the errand program's first visit date.",
    body: 'The Meadowlark Errand Program has a three-week wait for new members. Pausing until they call {first} with a first visit date.',
  },
  'Confirming enrollment paperwork with the member.': {
    reason: 'Waiting for signed paperwork to come back by mail.',
    body: "Enrollment can't be finished until every signed page is back. Sent {first} a reminder letter with a new prepaid envelope.",
  },
};

/** Personal reasons, true of any case. */
const PERSONAL_HOLDS: Hold[] = [
  {
    reason: 'Member is staying with family out of state until mid-January.',
    body: '{first} is staying with family out of state until mid-January and asked us to pause scheduling. Agreed to check in by text every two weeks and restart planning when {first} is back.',
  },
  {
    reason: 'Member is in a short hospital stay; planning resumes after discharge.',
    body: "{first}'s family let us know about a short hospital stay. Pausing scheduling; the hospital's discharge planner will contact us before {first} goes home.",
  },
];

/** A correction that fits the first note of each story, shown as an amendment under it. */
const AMENDMENT_BY_SUMMARY: Record<string, string> = {
  'Coordinating transportation for recurring appointments.':
    'Correction: the pickup window is 8:00 to 8:30 AM, not 8:30 to 9:00 AM.',
  'Recently moved; updating contact details and appointment schedule.':
    'Adding: {first} asked that all mail now go to the new address only.',
  'Follow-up on referral to community support services.':
    'Adding: the center asked that {first} bring a photo ID to the intake visit.',
  'Arranging home support visits and confirming schedule.':
    'Correction: the Thursday visit is 1 to 3 PM, not 10 AM to noon.',
  'Reviewing communication preferences after missed contacts.':
    'Correction: the call was to the mobile number, not the home number.',
  'Supporting appointment coordination across two providers.':
    'Correction: the next pair of visits is three hours apart, not two.',
  'Checking in after a change in daily living support needs.':
    "Adding: {first}'s pharmacy is also on the old bus route.",
  'Confirming enrollment paperwork with the member.': 'Correction: three pages need a signature, not two.',
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface CaseRow {
  id: string;
  status: string;
  summary: string;
  assigned_user_id: string | null;
  supervisor_id: string;
  opened_at: string;
  first_name: string;
  preferred_name: string | null;
}

export function seedNotes(db: Db, opts: { now: Date; today: DateOnly; seed: number }) {
  const rand = mulberry32(opts.seed ^ 0x5eed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T;
  const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const at = (date: DateOnly, hour: number, minute: number) =>
    `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;

  const insNote = db.prepare(
    `INSERT INTO notes(id, case_id, author_id, type, subject, body, status, created_at, updated_at, submitted_at, version)
     VALUES (?,?,?,?,?,?,?,?,?,?,1)`,
  );
  const insAmendment = db.prepare(
    'INSERT INTO note_amendments(id, note_id, author_id, body, created_at) VALUES (?,?,?,?,?)',
  );
  const insEvent = db.prepare(
    'INSERT INTO activity_events(id, case_id, type, actor_id, occurred_at, subject_kind, subject_id, summary) VALUES (?,?,?,?,?,?,?,?)',
  );
  const setHold = db.prepare('UPDATE cases SET hold_reason = ? WHERE id = ?');
  const setContact = db.prepare(
    'UPDATE members SET preferred_contact_method = ? WHERE id = (SELECT member_id FROM cases WHERE id = ?)',
  );

  const cases = db
    .prepare(
      `SELECT c.id, c.status, c.summary, c.assigned_user_id, t.supervisor_id, c.opened_at, m.first_name, m.preferred_name
       FROM cases c JOIN members m ON m.id = c.member_id JOIN teams t ON t.id = c.team_id ORDER BY c.id`,
    )
    .all() as CaseRow[];

  for (const c of cases) {
    const author = c.assigned_user_id ?? c.supervisor_id;
    const first = c.preferred_name ?? c.first_name;
    const fill = (s: string) => s.replaceAll('{first}', first);
    const openedDate = c.opened_at.slice(0, 10) as DateOnly;
    const span = Math.max(1, daysBetween(openedDate, opts.today) - 1);

    const write = (
      t: Template,
      date: DateOnly,
      by = author,
      status: 'draft' | 'submitted' = 'submitted',
      endOfDay = false,
    ) => {
      const id = nextId(db, 'note', 'NTE-', 6);
      const when = endOfDay ? at(date, 23, 30) : at(date, int(14, 22), int(0, 59));
      const latest = new Date(opts.now.getTime() - 30 * 60_000).toISOString(); // never in the future
      const created = when < c.opened_at ? c.opened_at : when > latest ? latest : when;
      const subject = fill(t.subject);
      insNote.run(
        id,
        c.id,
        by,
        t.type,
        subject,
        fill(t.body),
        status,
        created,
        created,
        status === 'submitted' ? created : null,
      );
      insEvent.run(
        nextId(db, 'event', 'EVT-', 7),
        c.id,
        status === 'submitted' ? 'note_submitted' : 'note_drafted',
        by,
        created,
        'note',
        id,
        `${status === 'submitted' ? 'Note submitted' : 'Note draft saved'}: ${subject}`,
      );
      return { id, created };
    };

    // Intake note on the day the case opened.
    write(
      {
        type: 'administrative',
        subject: 'Case opened',
        body: `Case opened. Focus: ${c.summary.charAt(0).toLowerCase()}${c.summary.slice(1)} Preferred contact details confirmed with {first}.`,
      },
      openedDate,
      c.supervisor_id,
    );

    // The story so far: 1 to 3 notes from the case's theme, plus sometimes a general one, in date order.
    const theme = BY_SUMMARY[c.summary] ?? GENERIC;
    // Choose the hold first, so the story stops where the hold follows on from it.
    const themed = HOLD_BY_SUMMARY[c.summary];
    const hold = c.status === 'on_hold' ? (themed && rand() < 0.65 ? themed : pick(PERSONAL_HOLDS)) : null;
    const count = Math.min(theme.length, hold?.upTo ?? 3, int(2, 3));
    const chosen = [...theme.slice(0, count), ...(rand() < 0.35 ? [pick(GENERIC)] : [])];
    // A hold or closing note is the latest word on the case, so the story ends before it.
    const ending =
      c.status === 'on_hold'
        ? addDays(opts.today, -int(2, Math.min(20, span)))
        : c.status === 'closed'
          ? addDays(opts.today, -int(1, Math.min(30, span)))
          : null;
    const storySpan = ending ? Math.max(1, daysBetween(openedDate, ending) - 1) : span;
    const offsets = chosen.map(() => int(1, storySpan)).sort((a, b) => a - b);
    const written = chosen.map((t, i) => write(t, addDays(openedDate, offsets[i]!)));
    // When the story records a new contact preference, the member's record says so too.
    if (chosen.some((t) => t.subject === 'Member prefers texts in the afternoon')) setContact.run('text', c.id);

    if (hold) {
      setHold.run(fill(hold.reason), c.id);
      write(
        { type: 'general_update', subject: 'Case placed on hold', body: hold.body },
        ending!,
        author,
        'submitted',
        true,
      );
    }
    if (c.status === 'closed') {
      write(
        {
          type: 'administrative',
          subject: 'Case closed',
          body: 'Services are in place and {first} agreed no further coordination is needed. Closing the case; {first} can call the office to reopen it.',
        },
        ending!,
        author,
        'submitted',
        true,
      );
    }

    // A few corrections, shown as amendments under the original note.
    const target = written[0];
    const correction = AMENDMENT_BY_SUMMARY[c.summary];
    if (target && correction && rand() < 0.06) {
      const id = nextId(db, 'amendment', 'AMD-', 6);
      const when = new Date(Date.parse(target.created) + 3_600_000).toISOString();
      insAmendment.run(id, target.id, author, fill(correction), when);
      insEvent.run(
        nextId(db, 'event', 'EVT-', 7),
        c.id,
        'note_amended',
        author,
        when,
        'note',
        target.id,
        'Note amended',
      );
    }

    // Some active cases have a draft in progress from today.
    if (c.assigned_user_id && (c.status === 'open' || c.status === 'in_progress') && rand() < 0.1) {
      write(
        {
          type: 'follow_up_attempt',
          subject: 'Call attempt this morning',
          body: 'Called {first} this morning, no answer. Will finish this note after the afternoon attempt.',
        },
        opts.today,
        c.assigned_user_id,
        'draft',
      );
    }
  }
}

function daysBetween(a: DateOnly, b: DateOnly): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}
