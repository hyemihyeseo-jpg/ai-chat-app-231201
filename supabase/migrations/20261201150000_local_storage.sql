-- Chat session and MCP inspector state previously kept in localStorage.
-- The app has no user accounts yet, so the publishable key (anon) can read and write these rows.

create table public.chat_sessions (
  id text primary key check (char_length(id) between 1 and 80),
  updated_at timestamptz not null
);

create table public.chat_messages (
  id text primary key check (char_length(id) between 1 and 80),
  session_id text not null references public.chat_sessions (id) on delete cascade,
  position integer not null check (position between 1 and 100),
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 200000),
  created_at timestamptz not null,
  status text not null check (status in ('streaming', 'complete', 'error', 'cancelled')),
  error_code text check (
    error_code is null
    or error_code in (
      'INVALID_REQUEST',
      'UNAUTHORIZED',
      'FORBIDDEN',
      'RATE_LIMIT',
      'UPSTREAM',
      'CONFIG',
      'NETWORK'
    )
  ),
  error_message text check (error_message is null or char_length(error_message) <= 500),
  unique (session_id, position),
  check ((error_code is null) = (error_message is null))
);

create table public.chat_message_images (
  id uuid primary key default gen_random_uuid(),
  message_id text not null references public.chat_messages (id) on delete cascade,
  position integer not null check (position between 1 and 4),
  mime_type text not null check (char_length(mime_type) between 1 and 100),
  src text not null check (char_length(src) <= 1500000),
  unique (message_id, position)
);

create table public.mcp_servers (
  id text primary key check (char_length(id) between 1 and 80),
  name text not null unique check (char_length(name) between 1 and 64),
  transport text not null check (transport in ('stdio', 'streamable-http')),
  command text not null default '' check (char_length(command) <= 300),
  args jsonb not null default '[]'::jsonb check (jsonb_typeof(args) = 'array'),
  cwd text not null default '' check (char_length(cwd) <= 300),
  url text not null default '' check (char_length(url) <= 2000),
  connection_id text check (
    connection_id is null
    or connection_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ),
  catalog jsonb,
  remote_name text check (remote_name is null or char_length(remote_name) <= 64),
  remote_version text check (remote_version is null or char_length(remote_version) <= 300),
  instructions text check (instructions is null or char_length(instructions) <= 2000),
  sort_order integer not null check (sort_order between 1 and 40)
);

create table public.mcp_server_pairs (
  id uuid primary key default gen_random_uuid(),
  server_id text not null references public.mcp_servers (id) on delete cascade,
  kind text not null check (kind in ('env', 'header')),
  position integer not null check (position between 1 and 30),
  pair_key text not null check (char_length(pair_key) between 1 and 4000),
  pair_value text not null check (char_length(pair_value) <= 4000),
  unique (server_id, kind, position)
);

create table public.inspector_state (
  id integer primary key default 1 check (id = 1),
  selected_server_id text references public.mcp_servers (id) on delete set null,
  workspace jsonb not null
);

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_message_images enable row level security;
alter table public.mcp_servers enable row level security;
alter table public.mcp_server_pairs enable row level security;
alter table public.inspector_state enable row level security;

grant select, insert, update, delete on public.chat_sessions to anon, authenticated;
grant select, insert, update, delete on public.chat_messages to anon, authenticated;
grant select, insert, update, delete on public.chat_message_images to anon, authenticated;
grant select, insert, update, delete on public.mcp_servers to anon, authenticated;
grant select, insert, update, delete on public.mcp_server_pairs to anon, authenticated;
grant select, insert, update, delete on public.inspector_state to anon, authenticated;

create policy chat_sessions_access on public.chat_sessions
for all to anon, authenticated using (true) with check (true);
create policy chat_messages_access on public.chat_messages
for all to anon, authenticated using (true) with check (true);
create policy chat_message_images_access on public.chat_message_images
for all to anon, authenticated using (true) with check (true);
create policy mcp_servers_access on public.mcp_servers
for all to anon, authenticated using (true) with check (true);
create policy mcp_server_pairs_access on public.mcp_server_pairs
for all to anon, authenticated using (true) with check (true);
create policy inspector_state_access on public.inspector_state
for all to anon, authenticated using (true) with check (true);

create or replace function public.replace_chat_session(payload jsonb)
returns void
language plpgsql
set search_path = public
as $fn$
declare
  sid text;
  updated_at timestamptz;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'invalid session';
  end if;
  if octet_length(payload::text) > 5500000 then
    raise exception 'payload too large';
  end if;

  sid := payload->>'id';
  if sid is null or char_length(sid) < 1 or char_length(sid) > 80 then
    raise exception 'invalid session id';
  end if;
  if jsonb_typeof(payload->'messages') <> 'array' or jsonb_array_length(payload->'messages') > 100 then
    raise exception 'invalid messages';
  end if;

  updated_at := (payload->>'updatedAt')::timestamptz;
  if updated_at is null then
    raise exception 'invalid updatedAt';
  end if;

  delete from public.chat_sessions where id <> sid;

  insert into public.chat_sessions (id, updated_at)
  values (sid, updated_at)
  on conflict (id) do update set updated_at = excluded.updated_at;

  delete from public.chat_messages where session_id = sid;

  insert into public.chat_messages (
    id, session_id, position, role, content, created_at, status, error_code, error_message
  )
  select
    item->>'id',
    sid,
    ordinality::integer,
    item->>'role',
    item->>'content',
    (item->>'createdAt')::timestamptz,
    item->>'status',
    nullif(item #>> '{error,code}', ''),
    nullif(item #>> '{error,message}', '')
  from jsonb_array_elements(payload->'messages') with ordinality as rows(item, ordinality);

  insert into public.chat_message_images (message_id, position, mime_type, src)
  select
    msg.item->>'id',
    img.ordinality::integer,
    img.item->>'mimeType',
    img.item->>'src'
  from jsonb_array_elements(payload->'messages') with ordinality as msg(item, msg_index)
  cross join lateral jsonb_array_elements(coalesce(msg.item->'images', '[]'::jsonb)) with ordinality as img(item, ordinality)
  where img.ordinality <= 4;
end;
$fn$;

create or replace function public.replace_inspector_state(payload jsonb)
returns void
language plpgsql
set search_path = public
as $fn$
declare
  selected text;
begin
  if payload is null or jsonb_typeof(payload) <> 'object' then
    raise exception 'invalid inspector state';
  end if;
  if octet_length(payload::text) > 2000000 then
    raise exception 'payload too large';
  end if;
  if jsonb_typeof(payload->'servers') <> 'array' or jsonb_array_length(payload->'servers') > 40 then
    raise exception 'invalid servers';
  end if;

  delete from public.inspector_state where id = 1;
  delete from public.mcp_servers where id is not null;

  insert into public.mcp_servers (
    id, name, transport, command, args, cwd, url,
    connection_id, catalog, remote_name, remote_version, instructions, sort_order
  )
  select
    item->>'id',
    item->>'name',
    item->>'transport',
    coalesce(item->>'command', ''),
    coalesce(item->'args', '[]'::jsonb),
    coalesce(item->>'cwd', ''),
    coalesce(item->>'url', ''),
    nullif(item->>'connectionId', ''),
    case when jsonb_typeof(item->'catalog') = 'object' then item->'catalog' else null end,
    nullif(item->>'remoteName', ''),
    nullif(item->>'remoteVersion', ''),
    nullif(item->>'instructions', ''),
    ordinality::integer
  from jsonb_array_elements(payload->'servers') with ordinality as rows(item, ordinality);

  insert into public.mcp_server_pairs (server_id, kind, position, pair_key, pair_value)
  select server.item->>'id', 'env', pair.ordinality::integer, pair.item->>'key', pair.item->>'value'
  from jsonb_array_elements(payload->'servers') as server(item)
  cross join lateral jsonb_array_elements(coalesce(server.item->'env', '[]'::jsonb)) with ordinality as pair(item, ordinality)
  where pair.ordinality <= 30;

  insert into public.mcp_server_pairs (server_id, kind, position, pair_key, pair_value)
  select server.item->>'id', 'header', pair.ordinality::integer, pair.item->>'key', pair.item->>'value'
  from jsonb_array_elements(payload->'servers') as server(item)
  cross join lateral jsonb_array_elements(coalesce(server.item->'headers', '[]'::jsonb)) with ordinality as pair(item, ordinality)
  where pair.ordinality <= 30;

  selected := nullif(payload->>'selectedId', '');
  if selected is not null and not exists (select 1 from public.mcp_servers where id = selected) then
    selected := null;
  end if;

  insert into public.inspector_state (id, selected_server_id, workspace)
  values (
    1,
    selected,
    case
      when jsonb_typeof(payload->'workspace') = 'object' then payload->'workspace'
      else '{}'::jsonb
    end
  );
end;
$fn$;

revoke all on function public.replace_chat_session(jsonb) from public;
revoke all on function public.replace_inspector_state(jsonb) from public;
grant execute on function public.replace_chat_session(jsonb) to anon, authenticated, service_role;
grant execute on function public.replace_inspector_state(jsonb) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
