-- Chat rooms belong to a confirmed user. Anonymous rows had no owner, so they are removed.
-- Inspector tables stay shared and are not changed here.

delete from public.chat_sessions;

alter table public.chat_sessions
  add column user_id uuid not null references auth.users (id) on delete cascade,
  add column title text not null default '새 대화';

alter table public.chat_sessions
  add constraint chat_sessions_title_len check (char_length(title) between 1 and 80);

create index chat_sessions_user_updated_idx
  on public.chat_sessions (user_id, updated_at desc);

drop policy chat_sessions_access on public.chat_sessions;
drop policy chat_messages_access on public.chat_messages;
drop policy chat_message_images_access on public.chat_message_images;

revoke all on public.chat_sessions from anon;
revoke all on public.chat_messages from anon;
revoke all on public.chat_message_images from anon;

create policy chat_sessions_select on public.chat_sessions
for select to authenticated
using ((select auth.uid()) = user_id);

create policy chat_sessions_insert on public.chat_sessions
for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy chat_sessions_update on public.chat_sessions
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy chat_sessions_delete on public.chat_sessions
for delete to authenticated
using ((select auth.uid()) = user_id);

create policy chat_messages_select on public.chat_messages
for select to authenticated
using (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_messages_insert on public.chat_messages
for insert to authenticated
with check (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_messages_update on public.chat_messages
for update to authenticated
using (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
      and chat_sessions.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_messages_delete on public.chat_messages
for delete to authenticated
using (
  exists (
    select 1 from public.chat_sessions
    where chat_sessions.id = chat_messages.session_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_message_images_select on public.chat_message_images
for select to authenticated
using (
  exists (
    select 1
    from public.chat_messages
    join public.chat_sessions on chat_sessions.id = chat_messages.session_id
    where chat_messages.id = chat_message_images.message_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_message_images_insert on public.chat_message_images
for insert to authenticated
with check (
  exists (
    select 1
    from public.chat_messages
    join public.chat_sessions on chat_sessions.id = chat_messages.session_id
    where chat_messages.id = chat_message_images.message_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_message_images_update on public.chat_message_images
for update to authenticated
using (
  exists (
    select 1
    from public.chat_messages
    join public.chat_sessions on chat_sessions.id = chat_messages.session_id
    where chat_messages.id = chat_message_images.message_id
      and chat_sessions.user_id = (select auth.uid())
  )
)
with check (
  exists (
    select 1
    from public.chat_messages
    join public.chat_sessions on chat_sessions.id = chat_messages.session_id
    where chat_messages.id = chat_message_images.message_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create policy chat_message_images_delete on public.chat_message_images
for delete to authenticated
using (
  exists (
    select 1
    from public.chat_messages
    join public.chat_sessions on chat_sessions.id = chat_messages.session_id
    where chat_messages.id = chat_message_images.message_id
      and chat_sessions.user_id = (select auth.uid())
  )
);

create or replace function public.replace_chat_session(payload jsonb)
returns void
language plpgsql
set search_path = public
as $fn$
declare
  sid text;
  updated_at timestamptz;
  room_title text;
  uid uuid;
begin
  uid := auth.uid();
  if uid is null then
    raise exception 'not authenticated';
  end if;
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

  room_title := left(regexp_replace(btrim(coalesce(payload->>'title', '')), '\s+', ' ', 'g'), 80);
  if room_title is null or char_length(room_title) < 1 then
    room_title := '새 대화';
  end if;
  if room_title = '새 대화' then
    select coalesce(
      (select title from public.chat_sessions where id = sid and user_id = uid and title <> '새 대화'),
      '새 대화'
    ) into room_title;
  end if;

  if not exists (select 1 from public.chat_sessions where id = sid and user_id = uid) then
    if (select count(*) from public.chat_sessions where user_id = uid) >= 40 then
      raise exception 'too many rooms';
    end if;
  end if;

  insert into public.chat_sessions (id, user_id, title, updated_at)
  values (sid, uid, room_title, updated_at)
  on conflict (id) do update
    set updated_at = excluded.updated_at,
        title = excluded.title
    where chat_sessions.user_id = uid;

  if not found then
    raise exception 'room not found';
  end if;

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

revoke all on function public.replace_chat_session(jsonb) from public, anon;
grant execute on function public.replace_chat_session(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';
