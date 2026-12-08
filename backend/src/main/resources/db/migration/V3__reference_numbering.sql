ALTER TABLE public.booking ADD COLUMN legacy_reference text UNIQUE;

-- One native sequence per record type and full Kuala Lumpur calendar year.
-- Existing numbers are consulted only when initializing a sequence.
CREATE FUNCTION public.next_diladrive_reference_number(prefix text, reference_year integer)
RETURNS bigint
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
DECLARE
    sequence_name text;
    sequence_path text;
    sequence_oid oid;
    source_table text;
    source_column text;
    number_pattern text;
    first_number bigint;
BEGIN
    IF prefix IS NULL OR prefix NOT IN ('BK', 'QT', 'INV', 'RCT')
        OR reference_year IS NULL OR reference_year NOT BETWEEN 2000 AND 9999 THEN
        RAISE EXCEPTION 'Invalid reference namespace';
    END IF;

    sequence_name := lower('diladrive_ref_' || prefix || '_' || reference_year);
    sequence_path := format('public.%I', sequence_name);

    SELECT c.oid INTO sequence_oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = sequence_name AND c.relkind = 'S';
    IF sequence_oid IS NULL THEN
        PERFORM pg_advisory_xact_lock(hashtext(sequence_path), 182643982);
        -- A fresh SQL snapshot sees a sequence committed while this transaction waited.
        SELECT c.oid INTO sequence_oid FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = sequence_name AND c.relkind = 'S';
        IF sequence_oid IS NULL THEN
            source_table := CASE prefix
                WHEN 'BK' THEN 'booking' WHEN 'QT' THEN 'quotation'
                WHEN 'INV' THEN 'invoice' WHEN 'RCT' THEN 'receipt'
            END;
            source_column := CASE WHEN prefix = 'BK' THEN 'reference' ELSE 'number' END;
            number_pattern := '^' || prefix || '-' || right(reference_year::text, 2) || '-([0-9]{4,})'
                || CASE WHEN prefix = 'QT' THEN '(-R[0-9]{2,})?$' ELSE '$' END;
            EXECUTE format('SELECT coalesce(max(substring(%I from $1)::bigint), 0) + 1 FROM public.%I',
                source_column, source_table)
                INTO first_number USING number_pattern;
            EXECUTE format('CREATE SEQUENCE %s AS bigint START WITH %s NO CYCLE', sequence_path, first_number);
            sequence_oid := sequence_path::regclass;
        END IF;
    END IF;

    RETURN nextval(sequence_oid::regclass);
END;
$$;
