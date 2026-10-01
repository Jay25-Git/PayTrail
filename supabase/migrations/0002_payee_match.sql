-- 0002_payee_match.sql : payee matching for extraction and categorisation
-- Order of precedence: exact UPI ID, then fuzzy name (pg_trgm similarity > 0.6).
-- SECURITY INVOKER: RLS on payees still applies; the business filter is explicit as well.

create or replace function public.match_payee(
  p_business_id uuid,
  p_upi_id text,
  p_name text
)
returns table (
  id uuid,
  name text,
  upi_id text,
  default_category_id uuid,
  is_personal boolean,
  match_type text,
  score real
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select m.id, m.name, m.upi_id, m.default_category_id, m.is_personal, m.match_type, m.score
  from (
    (
      select p.id, p.name, p.upi_id, p.default_category_id, p.is_personal,
             'upi'::text as match_type, 1.0::real as score
      from public.payees p
      where p.business_id = p_business_id
        and nullif(trim(p_upi_id), '') is not null
        and lower(p.upi_id) = lower(trim(p_upi_id))
      limit 1
    )
    union all
    (
      select p.id, p.name, p.upi_id, p.default_category_id, p.is_personal,
             'name'::text as match_type, similarity(p.name, trim(p_name))::real as score
      from public.payees p
      where p.business_id = p_business_id
        and nullif(trim(p_name), '') is not null
        and similarity(p.name, trim(p_name)) > 0.6
      order by similarity(p.name, trim(p_name)) desc
      limit 1
    )
  ) m
  order by (m.match_type = 'upi') desc, m.score desc
  limit 1;
$$;

grant execute on function public.match_payee(uuid, text, text) to authenticated;
