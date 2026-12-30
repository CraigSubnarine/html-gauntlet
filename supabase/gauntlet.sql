-- Gauntlet's VS and King of the Hill (applied to the Arcade project as migration gauntlet_vs_and_king).
-- Only facts are stored. Every phone works out the fights and the winner itself from the match seed,
-- which is as trustworthy as the scores are: fine for a hobby arcade.

create table public.gauntlet_matches (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  opponent uuid not null references public.profiles(id) on delete cascade,
  region text not null check (region ~ '^[a-z]{4,10}$'),
  seed bigint not null check (seed >= 0),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','done')),
  created_at timestamptz not null default now(),
  check (challenger <> opponent)
);
create index on public.gauntlet_matches (challenger, created_at desc);
create index on public.gauntlet_matches (opponent, created_at desc);

create table public.gauntlet_sides (
  match_id uuid not null references public.gauntlet_matches(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  run jsonb not null check (pg_column_size(run) < 20000),
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

-- The final order for the showdown: locked once sent, and hidden until you've sent yours.
create table public.gauntlet_orders (
  match_id uuid not null references public.gauntlet_matches(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  team jsonb not null check (jsonb_typeof(team) = 'array' and jsonb_array_length(team) <= 6 and pg_column_size(team) < 2000),
  primary key (match_id, user_id)
);

create table public.gauntlet_kings (
  region text not null check (region ~ '^[a-z]{4,10}$'),
  week date not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  team jsonb not null check (jsonb_typeof(team) = 'array' and jsonb_array_length(team) between 1 and 6 and pg_column_size(team) < 2000),
  defenses int not null default 0,
  since timestamptz not null default now(),
  primary key (region, week)
);

alter table public.gauntlet_matches enable row level security;
alter table public.gauntlet_sides enable row level security;
alter table public.gauntlet_orders enable row level security;
alter table public.gauntlet_kings enable row level security;

revoke all on public.gauntlet_matches, public.gauntlet_sides, public.gauntlet_orders, public.gauntlet_kings from anon, authenticated;
grant select, insert, update on public.gauntlet_matches, public.gauntlet_sides to authenticated;
grant select, insert on public.gauntlet_orders to authenticated;
grant select on public.gauntlet_kings to anon, authenticated;

create policy "see your matches" on public.gauntlet_matches for select to authenticated
  using ((select auth.uid()) in (challenger, opponent));
create policy "send a challenge" on public.gauntlet_matches for insert to authenticated
  with check (challenger = (select auth.uid()) and status = 'pending' and created_at > now() - interval '1 minute');
create policy "answer a challenge" on public.gauntlet_matches for update to authenticated
  using ((select auth.uid()) in (challenger, opponent)) with check ((select auth.uid()) in (challenger, opponent));

create policy "see both sides of your matches" on public.gauntlet_sides for select to authenticated
  using (exists (select 1 from public.gauntlet_matches m where m.id = match_id and (select auth.uid()) in (m.challenger, m.opponent)));
create policy "start your side" on public.gauntlet_sides for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.gauntlet_matches m
    where m.id = match_id and (select auth.uid()) in (m.challenger, m.opponent) and m.status = 'accepted' and m.created_at > now() - interval '48 hours'));
create policy "move your side on" on public.gauntlet_sides for update to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.gauntlet_matches m
    where m.id = match_id and m.status = 'accepted' and m.created_at > now() - interval '48 hours'))
  with check (user_id = (select auth.uid()));

-- A policy can't look at its own table, so these two run as the owner.
create schema if not exists private;
grant usage on schema private to authenticated;
create function private.sent_order(m uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select exists (select 1 from public.gauntlet_orders where match_id = m and user_id = auth.uid()) $$;
create function private.showdown_closed(m uuid) returns boolean language sql stable security definer set search_path = '' as
  $$ select coalesce(max(updated_at) < now() - interval '24 hours', false) from public.gauntlet_sides where match_id = m $$;

create policy "see orders once yours is in" on public.gauntlet_orders for select to authenticated
  using (exists (select 1 from public.gauntlet_matches g where g.id = match_id and (select auth.uid()) in (g.challenger, g.opponent))
    and (user_id = (select auth.uid()) or private.sent_order(match_id) or private.showdown_closed(match_id)));
create policy "lock in your order" on public.gauntlet_orders for insert to authenticated
  with check (user_id = (select auth.uid()) and not private.showdown_closed(match_id)
    and exists (select 1 from public.gauntlet_matches g where g.id = match_id and g.status in ('accepted','done') and (select auth.uid()) in (g.challenger, g.opponent)));

create policy "the throne is public" on public.gauntlet_kings for select to anon, authenticated using (true);

-- Sending the same run again must not push the showdown deadline back.
create function private.touch() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.run = old.run then new.updated_at := old.updated_at; return new; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger touch before insert or update on public.gauntlet_sides for each row execute function private.touch();

-- One live match per pair, ten unanswered challenges at most, and only sensible status changes.
create function private.match_rules() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext(new.opponent::text));
    if exists (select 1 from public.gauntlet_matches m
        where least(m.challenger, m.opponent) = least(new.challenger, new.opponent) and greatest(m.challenger, m.opponent) = greatest(new.challenger, new.opponent)
        and ((m.status = 'pending' and m.created_at > now() - interval '48 hours') or (m.status = 'accepted' and m.created_at > now() - interval '72 hours'))) then
      raise exception 'match_already_active';
    end if;
    if (select count(*) from public.gauntlet_matches m where m.opponent = new.opponent and m.status = 'pending' and m.created_at > now() - interval '48 hours') >= 10 then
      raise exception 'inbox_full';
    end if;
    return new;
  end if;
  if row(new.id, new.challenger, new.opponent, new.region, new.seed, new.created_at) is distinct from row(old.id, old.challenger, old.opponent, old.region, old.seed, old.created_at)
    then raise exception 'not_allowed'; end if;
  if (old.status = 'pending' and new.status in ('accepted','declined') and auth.uid() = old.opponent and old.created_at > now() - interval '48 hours')
    or (old.status = 'pending' and new.status = 'cancelled' and auth.uid() = old.challenger)
    or (old.status = 'accepted' and new.status = 'done') then return new; end if;
  raise exception 'not_allowed';
end $$;
create trigger rules before insert or update on public.gauntlet_matches for each row execute function private.match_rules();

-- King of the Hill. The week starts Friday 15:00 UTC, like the boards.
create function public.gauntlet_week() returns date language sql stable set search_path = '' as
  $$ select (date_trunc('week', (now() at time zone 'utc') - interval '4 days 15 hours') + interval '4 days')::date $$;

-- The first full clear of the week takes an empty throne.
create function public.gauntlet_claim_throne(p_region text, p_team jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  insert into public.gauntlet_kings (region, week, user_id, team) values (p_region, public.gauntlet_week(), auth.uid(), p_team) on conflict do nothing;
  return found;
end $$;

-- After that it only moves by a fight. p_since says which reign was fought, so a stale result is ignored.
create function public.gauntlet_challenge(p_region text, p_since timestamptz, p_won boolean, p_team jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  update public.gauntlet_kings set
    user_id = case when p_won then auth.uid() else user_id end,
    team = case when p_won then p_team else team end,
    since = case when p_won then now() else since end,
    defenses = case when p_won then 0 else defenses + 1 end
  where region = p_region and week = public.gauntlet_week() and since = p_since and user_id <> auth.uid();
  return found;
end $$;

revoke execute on function public.gauntlet_claim_throne(text, jsonb), public.gauntlet_challenge(text, timestamptz, boolean, jsonb) from public, anon;
grant execute on function public.gauntlet_claim_throne(text, jsonb), public.gauntlet_challenge(text, timestamptz, boolean, jsonb) to authenticated;
