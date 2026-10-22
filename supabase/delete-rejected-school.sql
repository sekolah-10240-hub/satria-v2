-- Permanently delete a rejected, suspended, or archived school and its school-scoped data.
-- Apply only after the multi-school and admin-session migrations are installed.
BEGIN;

CREATE OR REPLACE FUNCTION public.delete_rejected_school(
  p_school_id uuid,
  p_admin uuid,
  p_session_token text,
  p_confirm_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_school public.schools%ROWTYPE;
  v_remaining oid[];
  v_user_ids uuid[];
  v_leaf oid;
  v_has_school_id boolean;
  v_link_predicate text;
  v_predicate text;
  v_rows bigint;
  v_total bigint := 0;
  v_user_count bigint;
  v_cross_school_reference boolean;
BEGIN
  IF p_school_id IS NULL OR p_admin IS NULL OR p_session_token IS NULL THEN
    RAISE EXCEPTION 'Super Admin session required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.sessions s
    JOIN public.users u ON u.id = s.user_id
    WHERE s.token = p_session_token
      AND s.user_id = p_admin
      AND s.expires_at > now()
      AND u.role = 'super_admin'
      AND u.status = 'aktif'
  ) THEN
    RAISE EXCEPTION 'Super Admin session required';
  END IF;

  SELECT * INTO v_school
  FROM public.schools
  WHERE id = p_school_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Sekolah tidak ditemui.');
  END IF;
  IF v_school.status NOT IN ('rejected', 'suspended', 'archived') OR p_confirm_name IS DISTINCT FROM v_school.name THEN
    RETURN jsonb_build_object('error', 'Pengesahan tidak sah atau sekolah masih aktif. Gantung akses sekolah dahulu.');
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.users WHERE school_id = p_school_id AND role = 'super_admin'
  ) THEN
    RETURN jsonb_build_object('error', 'Sekolah mempunyai akaun Super Admin dan tidak boleh dipadam.');
  END IF;

  SELECT array_agg(id), count(*)
  INTO v_user_ids, v_user_count
  FROM public.users
  WHERE school_id = p_school_id;

  SELECT array_agg(c.oid)
  INTO v_remaining
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND c.oid <> 'public.schools'::regclass
    AND (
      EXISTS (
        SELECT 1
        FROM pg_attribute a
        WHERE a.attrelid = c.oid
          AND a.attname = 'school_id'
          AND a.attnum > 0
          AND NOT a.attisdropped
      )
      OR EXISTS (
        SELECT 1
        FROM pg_constraint fk
        JOIN LATERAL unnest(fk.confkey) WITH ORDINALITY AS key_col(attnum, ord) ON true
        JOIN pg_attribute referenced_col
          ON referenced_col.attrelid = fk.confrelid
         AND referenced_col.attnum = key_col.attnum
        WHERE fk.conrelid = c.oid
          AND fk.confrelid IN (
            'public.users'::regclass,
            'public.school_admin_requests'::regclass
          )
          AND fk.contype = 'f'
          AND referenced_col.attname = 'id'
      )
    );

  WHILE coalesce(cardinality(v_remaining), 0) > 0 LOOP
    SELECT remaining.oid
    INTO v_leaf
    FROM unnest(v_remaining) AS remaining(oid)
    WHERE NOT EXISTS (
      SELECT 1
      FROM unnest(v_remaining) AS child(oid)
      JOIN pg_constraint fk ON fk.conrelid = child.oid
      WHERE child.oid <> remaining.oid
        AND fk.confrelid = remaining.oid
        AND fk.contype = 'f'
    )
    ORDER BY remaining.oid
    LIMIT 1;

    IF v_leaf IS NULL THEN
      RAISE EXCEPTION 'Unable to safely order school data deletion due to a foreign-key cycle';
    END IF;

    SELECT EXISTS (
      SELECT 1
      FROM pg_attribute a
      WHERE a.attrelid = v_leaf
        AND a.attname = 'school_id'
        AND a.attnum > 0
        AND NOT a.attisdropped
    ) INTO v_has_school_id;

    SELECT string_agg(
      CASE fk.confrelid
        WHEN 'public.users'::regclass THEN
          format('%I IN (SELECT id FROM public.users WHERE school_id = $1)', local_col.attname)
        ELSE
          format('%I IN (SELECT id FROM public.school_admin_requests WHERE school_id = $1)', local_col.attname)
      END,
      ' OR '
    )
    INTO v_link_predicate
    FROM pg_constraint fk
    JOIN LATERAL unnest(fk.conkey) WITH ORDINALITY AS local_key(attnum, ord) ON true
    JOIN LATERAL unnest(fk.confkey) WITH ORDINALITY AS foreign_key(attnum, ord)
      ON foreign_key.ord = local_key.ord
    JOIN pg_attribute local_col
      ON local_col.attrelid = fk.conrelid
     AND local_col.attnum = local_key.attnum
    JOIN pg_attribute referenced_col
      ON referenced_col.attrelid = fk.confrelid
     AND referenced_col.attnum = foreign_key.attnum
    WHERE fk.conrelid = v_leaf
      AND fk.confrelid IN (
        'public.users'::regclass,
        'public.school_admin_requests'::regclass
      )
      AND fk.contype = 'f'
      AND referenced_col.attname = 'id';

    IF v_has_school_id AND v_link_predicate IS NOT NULL THEN
      EXECUTE format(
        'SELECT EXISTS (SELECT 1 FROM %s WHERE school_id IS NOT NULL AND school_id <> $1 AND (%s))',
        v_leaf::regclass,
        v_link_predicate
      )
      INTO v_cross_school_reference
      USING p_school_id;

      IF v_cross_school_reference THEN
        RAISE EXCEPTION 'School-owned users are referenced by rows assigned to another school in relation %', v_leaf::regclass;
      END IF;
    END IF;

    IF v_has_school_id AND v_link_predicate IS NOT NULL AND v_leaf <> 'public.users'::regclass THEN
      v_predicate := '(school_id = $1 OR (school_id IS NULL AND (' || v_link_predicate || ')))';
    ELSIF v_has_school_id THEN
      v_predicate := 'school_id = $1';
    ELSIF v_link_predicate IS NOT NULL THEN
      v_predicate := '(' || v_link_predicate || ')';
    ELSE
      RAISE EXCEPTION 'Cannot identify school-owned rows in relation %', v_leaf::regclass;
    END IF;

    EXECUTE format('DELETE FROM %s WHERE %s', v_leaf::regclass, v_predicate)
      USING p_school_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_total := v_total + v_rows;
    v_remaining := array_remove(v_remaining, v_leaf);
    v_leaf := NULL;
  END LOOP;

  DELETE FROM public.schools WHERE id = p_school_id;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  v_total := v_total + v_rows;

  RETURN jsonb_build_object(
    'school_id', p_school_id,
    'school_name', v_school.name,
    'deleted_users', v_user_count,
    'deleted_records', v_total,
    'deleted_user_ids', to_jsonb(coalesce(v_user_ids, ARRAY[]::uuid[]))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_rejected_school(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_rejected_school(uuid, uuid, text, text) TO service_role;

COMMIT;
