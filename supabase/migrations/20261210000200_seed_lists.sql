-- Generic lists copied from the spreadsheets' Menus tabs. No client or staff data here.

-- Client attendance codes (Client Attendance Tracker → Menus), sheet order.
insert into public.attendance_codes (code_set, code, label, rule, weight_in, sort) values
  ('client', 'P',  'Present',            'in',  1, 1),
  ('client', 'T',  'Tardy',              'in',  1, 2),
  ('client', 'D',  'Doc Appt',           'dnc', 0, 3),
  ('client', 'H',  'Holiday',            'dnc', 0, 4),
  ('client', 'I',  'Illness',            'dnc', 0, 5),
  ('client', 'L',  'Left Early',         'in',  1, 6),
  ('client', 'N',  'No Call No Show',    'out', 0, 7),
  ('client', 'A',  'After Hours Pickup', 'in',  1, 8),
  ('client', 'U',  'Unexcused',          'out', 0, 9),
  ('client', 'V',  'Vacation',           'out', 0, 10),
  ('client', 'C',  'Cancel No Cover',    'dnc', 0, 11),
  ('client', 'E',  'Family Emergency',   'dnc', 0, 12),
  ('client', 'NA', 'No Auth',            'dnc', 0, 13),
  ('client', 'AM', 'Out AM',             'in',  1, 14),
  ('client', 'NS', 'Not Scheduled',      'dnc', 0, 15);

-- Staff attendance codes (Employee Attendance Tracker → Menus), sheet order.
-- "Beraevement" typo fixed. Half days count 0.5 IN / 0.5 OUT, as the tracker does.
-- blocks_schedule / deducts_available are ASSUMPTIONS (data-map Q4): planned absences block scheduling;
-- after-the-fact codes (No Call/No Show, Unexcused, Left Early, Tardy) don't.
insert into public.attendance_codes (code_set, code, label, rule, weight_in, blocks_schedule, deducts_available, sort) values
  ('staff', 'P',  'Present',          'in',  1,   false, false, 1),
  ('staff', 'A',  'Approved Time Off','out', 0,   true,  true,  2),
  ('staff', 'I',  'Illness/Dr/Note',  'dnc', 0,   true,  true,  3),
  ('staff', 'H',  'Holiday',          'dnc', 0,   true,  false, 4),
  ('staff', 'B',  'Bereavement',      'dnc', 0,   true,  true,  5),
  ('staff', 'PM', 'Half Day out PM',  'out', 0.5, true,  true,  6),
  ('staff', 'F',  'Family Leave',     'dnc', 0,   true,  true,  7),
  ('staff', 'T',  'Tardy',            'in',  1,   false, false, 8),
  ('staff', 'C',  'Clinic Closed',    'dnc', 0,   true,  false, 9),
  ('staff', 'NS', 'No Call/No Show',  'out', 0,   false, false, 10),
  ('staff', 'Pe', 'Personal',         'out', 0,   true,  true,  11),
  ('staff', 'AM', 'Half Day out AM',  'out', 0.5, true,  true,  12),
  ('staff', 'L',  'Left Early',       'out', 0,   false, false, 13),
  ('staff', 'U',  'Unexcused',        'out', 0,   false, false, 14),
  ('staff', 'V',  'Vacation',         'dnc', 0,   true,  true,  15),
  -- New (ASSUMPTION, data-map Q4): statuses from the schedule's PTO_Unavailable tab that had no staff code.
  ('staff', 'TR', 'Training',         'dnc', 0,   true,  true,  16),
  ('staff', 'M',  'Meeting',          'dnc', 0,   true,  true,  17),
  ('staff', 'UN', 'Unavailable',      'dnc', 0,   true,  true,  18);

-- Job titles seen in the Employee tracker. Credential requirements are ASSUMPTIONS; each staff
-- member's credentials can still be marked not required individually.
insert into public.job_titles (name, default_schedule_role, requires_rbt, requires_bls, requires_lba, sort) values
  ('RBT',                    'RBT',   true,  true,  false, 1),
  ('BT',                     'RBT',   false, true,  false, 2),
  ('BCBA',                   null,    false, true,  true,  3),
  ('Lead Trainer',           'Float', true,  true,  false, 4),
  ('Asst. Trainer',          'Float', true,  true,  false, 5),
  ('Ops Manager',            null,    false, false, false, 6),
  ('Admin',                  null,    false, false, false, 7),
  ('Facilities Coordinator', null,    false, false, false, 8);

-- Holidays and closures (Client Attendance Tracker → Menus; the Employee tracker's list is empty).
insert into public.clinic_calendar (date, kind, name) values
  ('2026-01-01', 'holiday', 'New Year''s'),
  ('2026-01-02', 'closure', 'Clinic Closed'),
  ('2026-01-19', 'holiday', 'MLK Jr Day'),
  ('2026-02-16', 'holiday', 'Washington''s Birthday'),
  ('2026-03-06', 'closure', 'Clinic Closed'),
  ('2026-04-30', 'closure', 'Clinic Closed'),
  ('2026-05-01', 'closure', 'Clinic Closed'),
  ('2026-05-25', 'holiday', 'Memorial Day'),
  ('2026-06-19', 'holiday', 'Juneteenth'),
  ('2026-07-02', 'closure', 'Clinic Closed'),
  ('2026-07-03', 'closure', 'Clinic Closed'),
  ('2026-07-05', 'closure', 'Clinic Closed'),
  ('2026-09-04', 'closure', 'Clinic Closed'),
  ('2026-09-07', 'holiday', 'Labor Day'),
  ('2026-10-12', 'holiday', 'Columbus Day'),
  ('2026-11-06', 'closure', 'Clinic Closed'),
  ('2026-11-11', 'holiday', 'Veteran''s Day'),
  ('2026-11-25', 'closure', 'Thanksgiving Break'),
  ('2026-11-26', 'holiday', 'Thanksgiving Break'),
  ('2026-11-27', 'closure', 'Thanksgiving Break'),
  ('2026-12-21', 'closure', 'Christmas Break'),
  ('2026-12-22', 'closure', 'Christmas Break'),
  ('2026-12-23', 'closure', 'Christmas Break'),
  ('2026-12-24', 'closure', 'Christmas Break'),
  ('2026-12-25', 'holiday', 'Christmas Break');
