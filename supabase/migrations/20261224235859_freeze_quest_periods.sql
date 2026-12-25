-- Existing templates formed the original pool, including the partial launch
-- week and month. Record publication only for future additions. available_from
-- remains the start of reconciliation and may also schedule a later release.
alter table quest_private.goals add column published_at timestamptz;
alter table quest_private.goals alter column published_at set default clock_timestamp();

-- A week excludes the goals of BOTH months it touches. Freeze each month's
-- pool at the start of the Sunday containing (or preceding) its first day.
-- This also keeps a late import from drawing a newly added goal in a past period.
create function quest_private.eligible_goals(p_owner uuid, p_cadence text, p_start date)
returns setof quest_private.goals language sql stable strict set search_path = '' as $$
  select g.*
  from quest_private.goals g
  where g.cadence = p_cadence and g.family <> 'legacy'
    and (
      g.published_at is null
      or greatest(g.published_at, g.available_from) <= (
        select quest_private.period_start(p_start, 'weekly')::timestamp at time zone w.timezone
        from quest_private.wardrobes w where w.user_id = p_owner
      )
    );
$$;
revoke all on function quest_private.eligible_goals(uuid, text, date) from public, anon, authenticated;

create or replace function quest_private.monthly_goals(p_owner uuid, p_start date)
returns setof quest_private.goals language sql stable strict set search_path = '' as $$
  select distinct on (g.family) g.*
  from quest_private.eligible_goals(p_owner, 'monthly', p_start) g
  order by g.family, hashtextextended(p_owner::text || g.metric, p_start - date '2000-01-01'), g.metric;
$$;

create or replace function quest_private.draw_goals(p_owner uuid, p_cadence text, p_start date)
returns setof quest_private.goals language plpgsql stable strict set search_path = '' as $$
begin
  if p_cadence = 'monthly' then
    return query select * from quest_private.monthly_goals(p_owner, p_start);
  else
    return query
      select distinct on (g.family) g.*
      from quest_private.eligible_goals(p_owner, 'weekly', p_start) g
      where g.metric not in (
        select metric from quest_private.monthly_goals(p_owner, quest_private.period_start(p_start, 'monthly'))
        union
        select metric from quest_private.monthly_goals(p_owner, quest_private.period_start(p_start + 6, 'monthly'))
      )
      order by g.family, hashtextextended(p_owner::text || g.metric, p_start - date '2000-01-01'), g.metric;
  end if;
end;
$$;

revoke all on function quest_private.monthly_goals(uuid, date) from public, anon, authenticated;
revoke all on function quest_private.draw_goals(uuid, text, date) from public, anon, authenticated;
