/* 공모주 메이커 종목별 블로그 글: Supabase의 SQL Editor에 전부 붙여 넣고 한 번 실행한다.
   Q&A 게시판(tools/qna.sql)을 먼저 실행해 두어야 한다. 다시 실행해도 연결한 글, 소식, Q&A 글은 지워지지 않는다.

   지키는 방법
   - 표는 qna 안에 두고 바깥에서 직접 읽거나 쓸 수 없게 막는다. 사이트는 아래 public.posts_ 함수만 부를 수 있다.
   - 방문자는 읽기만 한다. 연결하고 빼는 일은 Q&A 운영자 계정만 할 수 있다.
   - 주소가 아니라 픽맘 블로그의 글 번호만 저장한다. 그래서 다른 사이트 주소는 들어갈 수 없다. */

do $$ begin
  if to_regprocedure('qna.is_owner()') is null then raise exception 'Q&A 게시판 설정(qna.sql)을 먼저 실행해 주세요.'; end if;
end $$;

/* 한 줄이 한 종목이다. about 기업분석, demand 수요예측, result 발행실적. */
create table if not exists qna.stock_posts (
  stock text primary key check (length(stock) between 1 and 80),
  name text not null check (length(name) between 1 and 80),
  about text check (about ~ '^[0-9]{6,20}$'), demand text check (demand ~ '^[0-9]{6,20}$'), result text check (result ~ '^[0-9]{6,20}$'),
  updated_at timestamptz not null default now()
);
alter table qna.stock_posts enable row level security;
revoke all on qna.stock_posts from public, anon, authenticated;

create or replace function public.posts_list() returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('posts', coalesce(json_agg(json_build_object('stock', stock, 'name', name, 'about', about, 'demand', demand, 'result', result) order by stock), '[]')) from qna.stock_posts
$$;

/* 한 종목의 세 칸을 한꺼번에 저장한다. 셋 다 비어 있으면 그 종목을 뺀다. */
create or replace function public.posts_admin_save(p_stock text, p_name text, p_about text, p_demand text, p_result text) returns json language plpgsql security definer set search_path = '' as $$
declare a text := nullif(trim(p_about), ''); d text := nullif(trim(p_demand), ''); r text := nullif(trim(p_result), '');
begin
  if not qna.is_owner() then raise exception 'not owner' using errcode = '42501'; end if;
  if coalesce(length(p_stock), 0) not between 1 and 80 or coalesce(length(p_name), 0) not between 1 and 80
    or coalesce(a, '000000') !~ '^[0-9]{6,20}$' or coalesce(d, '000000') !~ '^[0-9]{6,20}$' or coalesce(r, '000000') !~ '^[0-9]{6,20}$' then return json_build_object('err', 'form'); end if;
  if a is null and d is null and r is null then delete from qna.stock_posts where stock = p_stock;
  else
    insert into qna.stock_posts (stock, name, about, demand, result) values (p_stock, p_name, a, d, r)
    on conflict (stock) do update set name = excluded.name, about = excluded.about, demand = excluded.demand, result = excluded.result, updated_at = now();
  end if;
  return json_build_object('ok', true);
end $$;

/* 새 함수는 누구나 부를 수 있는 것이 기본값이라, 모두 막고 필요한 것만 연다. */
revoke all on function public.posts_list(), public.posts_admin_save(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.posts_list() to anon, authenticated;
grant execute on function public.posts_admin_save(text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
select '완료: 블로그 글 연결 준비가 끝났어요.' as "결과";
