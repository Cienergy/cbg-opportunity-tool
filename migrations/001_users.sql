create table if not exists desk_users (
  id bigserial primary key,
  email text not null unique,
  name text not null default '',
  role text not null default 'member',
  status text not null default 'active',
  password_hash text,
  must_change_password boolean not null default true,
  is_owner boolean not null default false,
  token_version integer not null default 1,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz
);

create table if not exists desk_settings (
  key text primary key,
  value text not null
);

create table if not exists desk_user_events (
  id bigserial primary key,
  actor_email text,
  action text not null,
  target_email text,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists desk_user_events_created_at on desk_user_events (created_at desc);
