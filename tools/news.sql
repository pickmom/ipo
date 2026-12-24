/* 공모주 메이커 소식 게시판: Supabase의 SQL Editor에 전부 붙여 넣고 한 번 실행한다.
   Q&A 게시판(tools/qna.sql)을 먼저 실행해 두어야 한다. 다시 실행해도 올린 소식과 Q&A 글은 지워지지 않는다.

   지키는 방법
   - 표는 qna 안에 두고 바깥에서 직접 읽거나 쓸 수 없게 막는다. 사이트는 아래 public.news_ 함수만 부를 수 있다.
   - 방문자는 읽기만 한다. 쓰기, 고치기, 지우기는 Q&A 운영자 계정만 할 수 있다. */

do $$ begin
  if to_regprocedure('qna.is_owner()') is null then raise exception 'Q&A 게시판 설정(qna.sql)을 먼저 실행해 주세요.'; end if;
end $$;

create table if not exists qna.news (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('update', 'story')),
  title text not null, body text not null, pinned boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz
);
alter table qna.news enable row level security;
revoke all on qna.news from public, anon, authenticated;

create or replace function qna.news_row(n qna.news) returns json language sql immutable set search_path = '' as
$$ select json_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'pinned', n.pinned, 'at', n.created_at) $$;
revoke all on function qna.news_row(qna.news) from public, anon, authenticated;

/* 맨 위에 고정한 글은 pin으로 따로 주고, 나머지는 새 글부터 20개씩 준다. */
create or replace function public.news_list(p_kind text default null, p_before bigint default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'pin', case when p_before is null then (select qna.news_row(n) from qna.news n where pinned and (p_kind is null or kind = p_kind) order by id desc limit 1) end,
    'total', (select count(*) from qna.news where not pinned and (p_kind is null or kind = p_kind)),
    'posts', (select coalesce(json_agg(qna.news_row(t) order by t.id desc), '[]')
              from (select * from qna.news where not pinned and (p_kind is null or kind = p_kind) and (p_before is null or id < p_before) order by id desc limit 20) t))
$$;

/* p_id가 비어 있으면 새로 올리고, 있으면 고친다. 고정은 한 글만 되므로 새로 고정하면 앞의 고정은 풀린다. */
create or replace function public.news_admin_save(p_id bigint, p_kind text, p_title text, p_body text, p_pinned boolean) returns json language plpgsql security definer set search_path = '' as $$
declare t text := trim(coalesce(p_title, '')); b text := trim(coalesce(p_body, '')); pin boolean := coalesce(p_pinned, false); the_id bigint := p_id;
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  if t = '' or b = '' or length(t) > 60 or length(b) > 5000 or p_kind is null or p_kind not in ('update', 'story') then return json_build_object('err', 'form'); end if;
  if p_id is null then insert into qna.news (kind, title, body, pinned) values (p_kind, t, b, pin) returning id into the_id;
  else
    update qna.news set kind = p_kind, title = t, body = b, pinned = pin, updated_at = now() where id = p_id;
    if not found then return json_build_object('err', 'gone'); end if;
  end if;
  if pin then update qna.news set pinned = false where pinned and id <> the_id; end if;
  return json_build_object('id', the_id);
end $$;

create or replace function public.news_admin_delete(p_id bigint) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  delete from qna.news where id = p_id;
  return json_build_object('ok', true);
end $$;

/* 새 함수는 누구나 부를 수 있는 것이 기본값이라, 모두 막고 필요한 것만 연다. */
revoke all on function public.news_list(text, bigint), public.news_admin_save(bigint, text, text, text, boolean), public.news_admin_delete(bigint) from public, anon, authenticated;
grant execute on function public.news_list(text, bigint) to anon, authenticated;
grant execute on function public.news_admin_save(bigint, text, text, text, boolean), public.news_admin_delete(bigint) to authenticated;

notify pgrst, 'reload schema';
select '완료: 소식 게시판 준비가 끝났어요.' as "결과";
