CREATE OR REPLACE FUNCTION public.jobtrack_identity_url(raw_url text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER SET search_path = '' AS $$
  SELECT CASE
    WHEN btrim(raw_url) ~* '^https?://([a-z0-9-]+\.)?linkedin\.com/jobs/view/[^?#]+' AND
         substring(split_part(split_part(btrim(raw_url),'?',1),'#',1) from '(?:-|/)([0-9]{6,})/?$') IS NOT NULL
    THEN 'linkedin:' || substring(split_part(split_part(btrim(raw_url),'?',1),'#',1) from '(?:-|/)([0-9]{6,})/?$')
    ELSE nullif(regexp_replace(split_part(btrim(raw_url),'#',1), '/$', ''),'')
  END
$$;

CREATE OR REPLACE FUNCTION public.promote_job_candidate(candidate_id bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  c public.job_candidates%ROWTYPE;
  new_id bigint;
  owner_id uuid := auth.uid();
  ident text;
BEGIN
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  -- Serialize promotion per owner, not across owners.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 20261223));
  SELECT * INTO c FROM public.job_candidates WHERE id=candidate_id AND user_id=owner_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Candidate not found'; END IF;
  -- Repeated promotion must return the original owned record.
  IF c.main_job_id IS NOT NULL THEN
    SELECT id INTO new_id FROM public.jobs WHERE id=c.main_job_id AND user_id=owner_id;
    IF new_id IS NOT NULL THEN RETURN new_id; END IF;
  END IF;
  ident := public.jobtrack_identity_url(c.source_url);
  SELECT j.id INTO new_id FROM public.jobs j
  WHERE j.user_id=owner_id AND (
    (ident IS NOT NULL AND public.jobtrack_identity_url(j.source_url)=ident)
    OR (nullif(c.external_job_id,'') IS NOT NULL AND j.external_job_id=c.external_job_id AND lower(btrim(j.source))=lower(btrim(c.source)))
    OR (nullif(btrim(c.company),'') IS NOT NULL AND nullif(btrim(c.position),'') IS NOT NULL
        AND regexp_replace(lower(coalesce(j.company,'')), '[[:space:][:punct:]]+', '', 'g')=regexp_replace(lower(c.company),'[[:space:][:punct:]]+','','g')
        AND regexp_replace(lower(coalesce(j.position,'')), '[[:space:][:punct:]]+', '', 'g')=regexp_replace(lower(c.position),'[[:space:][:punct:]]+','','g')
        AND regexp_replace(lower(coalesce(j.location,'')), '[[:space:][:punct:]]+', '', 'g')=regexp_replace(lower(coalesce(c.location,'')),'[[:space:][:punct:]]+','','g')
        -- Explicit different LinkedIn IDs may represent separate requisitions.
        AND NOT coalesce((ident LIKE 'linkedin:%' AND public.jobtrack_identity_url(j.source_url) LIKE 'linkedin:%' AND ident<>public.jobtrack_identity_url(j.source_url)),false))
  )
  ORDER BY (j.status IN ('Applied','Interview Scheduled','Interviewed','Follow Up','Offer')) DESC NULLS LAST,
           (j.notes IS NOT NULL) DESC, length(coalesce(j.description,'')) DESC, j.id
  LIMIT 1;
  IF new_id IS NULL THEN
    INSERT INTO public.jobs(company,position,location,work_mode,fit_score,priority,status,next_action,source,source_url,description,insertion_date,user_id,website_url,external_job_id,published_at)
    VALUES(c.company,c.position,c.location,c.work_mode,c.fit_score,c.priority,'New',c.next_action,c.source,c.source_url,c.description,coalesce(c.discovered_at,now()),owner_id,c.website_url,c.external_job_id,c.published_at)
    RETURNING id INTO new_id;
  ELSE
    -- Preserve application state and notes; only fill reliable missing metadata.
    UPDATE public.jobs j SET published_at=coalesce(j.published_at,c.published_at),
      insertion_date=least(j.insertion_date,c.discovered_at),
      website_url=coalesce(j.website_url,c.website_url),
      external_job_id=coalesce(j.external_job_id,c.external_job_id)
    WHERE j.id=new_id AND j.user_id=owner_id;
  END IF;
  UPDATE public.job_candidates SET review_status='Added',reviewed_at=now(),added_to_jobs_at=coalesce(added_to_jobs_at,now()),main_job_id=new_id
  WHERE id=candidate_id AND user_id=owner_id;
  RETURN new_id;
END
$$;
REVOKE EXECUTE ON FUNCTION public.promote_job_candidate(bigint) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.promote_job_candidate(bigint) TO authenticated;
