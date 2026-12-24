/* 공모주 메이커 Q&A 게시판: Supabase의 SQL Editor에 전부 붙여 넣고 한 번 실행한다.
   먼저 Authentication > Users에서 운영자 계정을 하나 만들어 두어야 한다. 다시 실행해도 저장된 글은 지워지지 않는다.

   지키는 방법
   - 표는 모두 qna 안에 두고 바깥에서 직접 읽을 수 없게 막는다. 사이트는 아래 public.qna_ 함수만 부를 수 있다.
   - 비밀번호는 bcrypt로 바꿔 저장하므로 운영자도 원래 값을 볼 수 없다.
   - 틀린 비밀번호와 글쓰기 횟수를 센다. 접속 주소는 되돌릴 수 없게 바꿔서 하루만 둔다. */

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists qna;
revoke all on schema qna from public, anon, authenticated;

create table if not exists qna.owner (id uuid primary key);
create table if not exists qna.posts (
  id bigint generated always as identity primary key,
  nick text not null, pw text not null, body text not null,
  answer text, created_at timestamptz not null default now(), answered_at timestamptz
);
create table if not exists qna.faq (
  id bigint generated always as identity primary key,
  q text not null, a text not null, updated_at timestamptz not null default now()
);
create table if not exists qna.hits (kind text not null, who text not null, at timestamptz not null default now());
create index if not exists hits_look on qna.hits (kind, who, at);
create table if not exists qna.conf (one boolean primary key default true check (one), salt text not null, seen timestamptz not null default now());
insert into qna.conf (salt) values (encode(extensions.gen_random_bytes(32), 'hex')) on conflict do nothing;

alter table qna.owner enable row level security;
alter table qna.posts enable row level security;
alter table qna.faq enable row level security;
alter table qna.hits enable row level security;
alter table qna.conf enable row level security;
revoke all on all tables in schema qna from public, anon, authenticated;

/* 운영자는 처음 실행할 때 있던 계정 하나로 정하고, 그 뒤에는 바꾸지 않는다. */
do $$
begin
  if not exists (select 1 from qna.owner) then
    if (select count(*) from auth.users) <> 1 then
      raise exception '운영자 계정이 하나만 있어야 해요. Authentication > Users에서 계정을 하나 만든 뒤 다시 실행해 주세요. (지금 %개)', (select count(*) from auth.users);
    end if;
    insert into qna.owner select id from auth.users;
  end if;
end $$;

/* ---------- 안에서만 쓰는 함수 ---------- */
create or replace function qna.is_owner() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from qna.owner where id = auth.uid()) $$;

/* 접속 주소를 소금과 섞어 바꾼다. cf-connecting-ip는 방문자가 바꿔 보낼 수 없고, x-forwarded-for는 맨 뒤 값만 믿는다. */
create or replace function qna.who() returns text language plpgsql stable security definer set search_path = '' as $$
declare h json := nullif(current_setting('request.headers', true), '')::json; a text;
begin
  a := trim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', -1), ''));
  begin
    if family(a::inet) = 6 then a := host(network(set_masklen(a::inet, 64))); end if;
  exception when others then null;
  end;
  return encode(extensions.digest(a || (select salt from qna.conf), 'sha256'), 'hex');
end $$;

create or replace function qna.count_hits(k text, w text, span interval) returns bigint language sql stable security definer set search_path = '' as
$$ select count(*) from qna.hits where kind = k and (w is null or who = w) and at > now() - span $$;

/* 글 하나를 비밀번호로 연다. 틀린 횟수가 남아야 하므로 오류를 던지지 않고 이유를 돌려준다. */
create or replace function qna.unlock(p_id bigint, p_pw text) returns text language plpgsql security definer set search_path = '' as $$
declare me text := qna.who(); h text;
begin
  perform pg_advisory_xact_lock(hashtextextended('qna.who' || me, 0));
  perform pg_advisory_xact_lock(hashtextextended('qna.post' || coalesce(p_id, 0), 0));
  delete from qna.hits where at < now() - interval '1 day';
  if qna.count_hits('fail', me, '1 hour') >= 10 or qna.count_hits('post' || p_id, null, '1 day') >= 50 then return 'many'; end if;
  select pw into h from qna.posts where id = p_id;
  if h is null then return 'gone'; end if;
  if p_pw is not null and octet_length(p_pw) <= 72 and extensions.crypt(p_pw, h) = h then return 'ok'; end if;
  insert into qna.hits (kind, who) values ('fail', me), ('post' || p_id, me);
  return 'wrong';
end $$;

revoke all on all functions in schema qna from public, anon, authenticated;

/* ---------- 방문자가 부르는 함수 ---------- */
/* 목록에는 번호, 날짜, 답변 여부만 나간다. */
create or replace function public.qna_list(p_before bigint default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'faq', case when p_before is null then (select coalesce(json_agg(json_build_object('id', id, 'q', q, 'a', a) order by id), '[]') from qna.faq) end,
    'total', (select count(*) from qna.posts),
    'posts', (select coalesce(json_agg(json_build_object('id', id, 'at', created_at, 'done', answer is not null) order by id desc), '[]')
              from (select * from qna.posts where p_before is null or id < p_before order by id desc limit 20) t))
$$;

create or replace function public.qna_ask(p_nick text, p_pw text, p_body text) returns json language plpgsql security definer set search_path = '' as $$
declare me text := qna.who(); n text := trim(coalesce(p_nick, '')); b text := trim(coalesce(p_body, '')); new_id bigint;
begin
  if n = '' or length(n) > 20 or length(b) < 5 or length(b) > 1000 or length(coalesce(p_pw, '')) < 6 or octet_length(p_pw) > 72 then return json_build_object('err', 'form'); end if;
  if b ~* '(https?://|www\.)' then return json_build_object('err', 'link'); end if;
  if (n || ' ' || b) ~ '01[016789][-. ]?[0-9]{3,4}[-. ]?[0-9]{4}' or (n || ' ' || b) ~ '[0-9](-?[0-9]){9,}' then return json_build_object('err', 'number'); end if;
  perform pg_advisory_xact_lock(hashtextextended('qna.ask', 0));
  delete from qna.hits where at < now() - interval '1 day';
  if qna.count_hits('ask', me, '1 hour') >= 5 then return json_build_object('err', 'many'); end if;
  if qna.count_hits('ask', null, '1 day') >= 100 then return json_build_object('err', 'full'); end if;
  insert into qna.hits (kind, who) values ('ask', me);
  insert into qna.posts (nick, pw, body) values (n, extensions.crypt(p_pw, extensions.gen_salt('bf', 10)), b) returning id into new_id;
  return json_build_object('id', new_id);
end $$;

create or replace function public.qna_open(p_id bigint, p_pw text) returns json language plpgsql security definer set search_path = '' as $$
declare r text := qna.unlock(p_id, p_pw);
begin
  if r <> 'ok' then return json_build_object('err', r); end if;
  return (select json_build_object('id', id, 'nick', nick, 'body', body, 'answer', answer, 'at', created_at, 'answered', answered_at) from qna.posts where id = p_id);
end $$;

create or replace function public.qna_delete(p_id bigint, p_pw text) returns json language plpgsql security definer set search_path = '' as $$
declare r text := qna.unlock(p_id, p_pw);
begin
  if r <> 'ok' then return json_build_object('err', r); end if;
  delete from qna.posts where id = p_id;
  return json_build_object('ok', true);
end $$;

/* 하루 두 번 GitHub 자동 작업이 부른다. 무료 저장소가 쉬는 상태로 바뀌지 않게 하고, 하루 지난 접속 기록을 지운다. */
create or replace function public.qna_ping() returns json language plpgsql security definer set search_path = '' as $$
begin
  delete from qna.hits where at < now() - interval '1 day';
  update qna.conf set seen = now() where seen < now() - interval '1 hour';
  return json_build_object('ok', true, 'posts', (select count(*) from qna.posts));
end $$;

/* ---------- 운영자만 부르는 함수 ---------- */
create or replace function public.qna_admin_list() returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  return json_build_object(
    'faq', (select coalesce(json_agg(json_build_object('id', id, 'q', q, 'a', a) order by id), '[]') from qna.faq),
    'posts', (select coalesce(json_agg(json_build_object('id', id, 'nick', nick, 'body', body, 'answer', answer, 'at', created_at, 'answered', answered_at) order by (answer is not null), id desc), '[]') from qna.posts));
end $$;

create or replace function public.qna_admin_answer(p_id bigint, p_answer text) returns json language plpgsql security definer set search_path = '' as $$
declare a text := nullif(trim(coalesce(p_answer, '')), '');
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  if length(a) > 3000 then return json_build_object('err', 'form'); end if;
  update qna.posts set answer = a, answered_at = case when a is null then null else now() end where id = p_id;
  if not found then return json_build_object('err', 'gone'); end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.qna_admin_delete(p_id bigint) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  delete from qna.posts where id = p_id;
  return json_build_object('ok', true);
end $$;

/* p_id가 비어 있으면 새로 만들고, 있으면 고친다. */
create or replace function public.qna_admin_faq(p_id bigint, p_q text, p_a text) returns json language plpgsql security definer set search_path = '' as $$
declare q1 text := trim(coalesce(p_q, '')); a1 text := trim(coalesce(p_a, ''));
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  if q1 = '' or a1 = '' or length(q1) > 300 or length(a1) > 3000 then return json_build_object('err', 'form'); end if;
  if p_id is null then insert into qna.faq (q, a) values (q1, a1);
  else
    update qna.faq set q = q1, a = a1, updated_at = now() where id = p_id;
    if not found then return json_build_object('err', 'gone'); end if;
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.qna_admin_faq_delete(p_id bigint) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  delete from qna.faq where id = p_id;
  return json_build_object('ok', true);
end $$;

/* 새 함수는 누구나 부를 수 있는 것이 기본값이라, 모두 막고 필요한 것만 연다. */
revoke all on function public.qna_list(bigint), public.qna_ask(text, text, text), public.qna_open(bigint, text), public.qna_delete(bigint, text), public.qna_ping(),
  public.qna_admin_list(), public.qna_admin_answer(bigint, text), public.qna_admin_delete(bigint), public.qna_admin_faq(bigint, text, text), public.qna_admin_faq_delete(bigint) from public, anon, authenticated;
grant execute on function public.qna_list(bigint), public.qna_ask(text, text, text), public.qna_open(bigint, text), public.qna_delete(bigint, text), public.qna_ping() to anon, authenticated;
grant execute on function public.qna_admin_list(), public.qna_admin_answer(bigint, text), public.qna_admin_delete(bigint), public.qna_admin_faq(bigint, text, text), public.qna_admin_faq_delete(bigint) to authenticated;

notify pgrst, 'reload schema';
select '완료: Q&A 게시판 준비가 끝났어요.' as "결과";
