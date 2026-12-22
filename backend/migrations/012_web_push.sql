-- Persistent VAPID keypair and Web Push subscriptions (auto-cascades on account deletion).
create table if not exists identity.push_settings (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists identity.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references identity.accounts(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);

create index if not exists push_subscriptions_account_idx
  on identity.push_subscriptions (account_id);
