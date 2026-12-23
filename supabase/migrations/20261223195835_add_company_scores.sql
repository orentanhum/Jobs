create table public.company_scores (
 user_id uuid not null references public.profiles(id) on delete cascade,
 company_key text not null check (company_key <> '' and company_key = lower(btrim(company_key))),
 company_name text not null check (btrim(company_name) <> ''),
 aliases text[] not null default '{}',
 business_score numeric(5,2) check (business_score between 0 and 100),
 compensation_score numeric(5,2) check (compensation_score between 0 and 100),
 reviews_score numeric(5,2) check (reviews_score between 0 and 100),
 company_score numeric(5,2) generated always as (round(business_score * 0.70 + compensation_score * 0.20 + reviews_score * 0.10, 2)) stored,
 evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array'),
 checked_at timestamptz not null default now(),
 rubric_version text not null default '70-20-10-v1',
 primary key(user_id,company_key)
);
alter table public.company_scores enable row level security;
revoke all on table public.company_scores from public, anon, authenticated;
grant select on table public.company_scores to authenticated;
grant select, insert, update, delete on table public.company_scores to service_role;
create policy "Read own company scores" on public.company_scores for select to authenticated using ((select auth.uid()) = user_id);
comment on column public.company_scores.company_score is 'Independent company rating: 70% business, 20% compensation, 10% employee reviews; NULL if any input is not rated.';
comment on column public.company_scores.evidence is 'Source array: component, url, as_of, checked_at, facts, and scope. Evidence may be present before a component can be rated.';
