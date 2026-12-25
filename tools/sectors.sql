/* 공모주 메이커 섹터·테마: Supabase의 SQL Editor에 전부 붙여 넣고 한 번 실행한다.
   Q&A 게시판(tools/qna.sql)을 먼저 실행해 두어야 한다. 다시 실행해도 고친 섹터, 블로그 글, 소식, Q&A 글은 지워지지 않는다.

   지키는 방법
   - 표는 qna 안에 두고 바깥에서 직접 읽거나 쓸 수 없게 막는다. 사이트는 아래 public.sectors_ 함수만 부를 수 있다.
   - 방문자는 읽기만 한다. 고치는 일은 Q&A 운영자 계정만 할 수 있다.
   - 여기에는 픽맘이 직접 고친 값만 있다. 초안은 사이트의 sectors.json에 있고, 여기 있는 값이 언제나 먼저다. */

do $$ begin
  if to_regprocedure('qna.is_owner()') is null then raise exception 'Q&A 게시판 설정(qna.sql)을 먼저 실행해 주세요.'; end if;
end $$;

/* 직접 더한 섹터와 이름을 바꾼 섹터. moved_to가 있으면 지금은 그 이름으로 부르는(또는 그 섹터에 합친) 옛 이름이다. */
create table if not exists qna.sector_names (
  name text primary key check (length(name) between 1 and 20),
  moved_to text check (length(moved_to) between 1 and 20 and moved_to <> name),
  created_at timestamptz not null default now()
);
/* 직접 고친 종목. 한 줄이 한 종목이다. */
create table if not exists qna.stock_sectors (
  stock text primary key check (length(stock) between 1 and 80),
  name text not null check (length(name) between 1 and 80),
  sector text not null check (length(sector) between 1 and 20),
  themes text[] not null default '{}' check (cardinality(themes) <= 10),
  updated_at timestamptz not null default now()
);
alter table qna.sector_names enable row level security;
alter table qna.stock_sectors enable row level security;
revoke all on qna.sector_names, qna.stock_sectors from public, anon, authenticated;

create or replace function public.sectors_list() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'stocks', (select coalesce(json_agg(json_build_object('stock', stock, 'name', name, 'sector', sector, 'themes', themes) order by stock), '[]') from qna.stock_sectors),
    'sectors', (select coalesce(json_agg(json_build_object('name', name, 'to', moved_to) order by created_at, name), '[]') from qna.sector_names))
$$;

/* 한 종목을 저장한다. 섹터가 비어 있으면 고친 값을 지워 처음 값으로 되돌린다. */
create or replace function public.sectors_admin_save(p_stock text, p_name text, p_sector text, p_themes text[]) returns json language plpgsql security definer set search_path = '' as $$
declare s text := nullif(trim(p_sector), ''); t text[];
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  if coalesce(length(p_stock), 0) not between 1 and 80 or coalesce(length(p_name), 0) not between 1 and 80 or length(s) > 20 then return json_build_object('err', 'form'); end if;
  if s is null then delete from qna.stock_sectors where stock = p_stock; return json_build_object('ok', true); end if;
  select coalesce(array_agg(x order by i), '{}') into t from (select trim(u) x, min(o) i from unnest(p_themes) with ordinality v(u, o) where trim(u) <> '' group by 1) q;
  if cardinality(t) > 10 or exists (select 1 from unnest(t) u where length(u) > 20) then return json_build_object('err', 'form'); end if;
  if exists (select 1 from qna.sector_names where name = s and moved_to is not null) then return json_build_object('err', 'used'); end if;
  insert into qna.sector_names (name) values (s) on conflict (name) do nothing;
  insert into qna.stock_sectors (stock, name, sector, themes) values (p_stock, p_name, s, t)
  on conflict (stock) do update set name = excluded.name, sector = excluded.sector, themes = excluded.themes, updated_at = now();
  return json_build_object('ok', true);
end $$;

/* 섹터 이름. p_from이 비어 있으면 p_to를 새로 더한다. 아니면 p_from의 종목을 모두 p_to로 옮긴다(p_to가 이미 있으면 합치기, 없으면 이름 바꾸기). */
create or replace function public.sectors_admin_name(p_from text, p_to text) returns json language plpgsql security definer set search_path = '' as $$
declare f text := nullif(trim(p_from), ''); t text := nullif(trim(p_to), ''); was text;
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  if t is null or length(t) > 20 or length(f) > 20 or f = t then return json_build_object('err', 'form'); end if;
  select moved_to into was from qna.sector_names where name = t;
  /* 예전에 쓰던 이름은 그 이름을 이어받은 섹터를 되돌릴 때만 다시 쓸 수 있다. */
  if was is not null and was is distinct from f then return json_build_object('err', 'used'); end if;
  insert into qna.sector_names (name) values (t) on conflict (name) do update set moved_to = null;
  if f is not null then
    insert into qna.sector_names (name, moved_to) values (f, t) on conflict (name) do update set moved_to = excluded.moved_to;
    update qna.sector_names set moved_to = t where moved_to = f and name <> t;
    update qna.stock_sectors set sector = t, updated_at = now() where sector = f;
  end if;
  return json_build_object('ok', true);
end $$;

/* 새 함수는 누구나 부를 수 있는 것이 기본값이라, 모두 막고 필요한 것만 연다. */
revoke all on function public.sectors_list(), public.sectors_admin_save(text, text, text, text[]), public.sectors_admin_name(text, text) from public, anon, authenticated;
grant execute on function public.sectors_list() to anon, authenticated;
grant execute on function public.sectors_admin_save(text, text, text, text[]), public.sectors_admin_name(text, text) to authenticated;

notify pgrst, 'reload schema';
select '완료: 섹터 관리 준비가 끝났어요.' as "결과";
