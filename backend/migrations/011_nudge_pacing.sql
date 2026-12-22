-- Anti-burst pacing for WhatsApp nudges (applies even when auto-approve is enabled).
alter table identity.admin_settings
  add column if not exists pace_nudges boolean not null default false,
  add column if not exists nudge_delay_seconds integer not null default 60
    check (nudge_delay_seconds between 5 and 3600),
  add column if not exists last_nudge_sent_at timestamptz;

alter table identity.invites
  add column if not exists send_after timestamptz;

create index if not exists invites_nudge_scheduled_idx
  on identity.invites (send_after asc, created_at asc)
  where nudge_status = 'pending' and send_after is not null and claimed_at is null;
