\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.key(name text) RETURNS uuid
LANGUAGE sql IMMUTABLE AS $$ SELECT md5(name)::uuid $$;

CREATE FUNCTION pg_temp.expect(command text, expected_state text, expected_constraint text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual_state text; actual_constraint text;
BEGIN
  BEGIN
    EXECUTE command;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual_state = RETURNED_SQLSTATE, actual_constraint = CONSTRAINT_NAME;
    IF actual_state = expected_state AND
       (expected_constraint IS NULL OR expected_constraint = actual_constraint) THEN RETURN; END IF;
    RAISE EXCEPTION 'Unexpected % (%), wanted % (%) for %',
      actual_state, actual_constraint, expected_state, expected_constraint, command;
  END;
  RAISE EXCEPTION 'Unexpected success for %', command;
END;
$$;

DO $$
BEGIN
  IF current_database() !~ '^diladrive_v2_dev(_[a-z0-9_]+)?$' THEN
    RAISE EXCEPTION 'Run tests on a dedicated Phase 2 database';
  END IF;
  IF (SELECT array_agg(name || ':' || max_passengers ORDER BY max_passengers)
      FROM vehicle_category WHERE rate_per_km IS NULL AND extra_hour_rate = 60)
     IS DISTINCT FROM ARRAY['Sedan:4','MPV:5','10-seater Van:8','14-seater Van:11','18-seater Van:15']
     OR (SELECT count(*) FROM vehicle_category) <> 5 THEN
    RAISE EXCEPTION 'Unexpected categories or pricing';
  END IF;
END;
$$;

INSERT INTO account (id,email,password_hash,full_name,role,status)
SELECT pg_temp.key(k),k || '@fixture.test','fixture-only',k,r,'ACTIVE'
FROM (VALUES ('admin','ADMIN'),('person','CUSTOMER'),('company','CUSTOMER'),
             ('driver-a','DRIVER'),('driver-b','DRIVER')) AS fixture(k,r);
INSERT INTO customer(account_id,customer_type,verification_status,verified_by,verified_at)
VALUES (pg_temp.key('person'),'INDIVIDUAL','VERIFIED',pg_temp.key('admin'),now());
INSERT INTO customer(account_id,customer_type,company_name,company_address,contact_person)
VALUES (pg_temp.key('company'),'CORPORATE','Company','Address','Contact');
INSERT INTO driver
SELECT pg_temp.key(k),k,'private/ic',k,'private/licence','2100-01-01'
FROM unnest(ARRAY['driver-a','driver-b']) AS k;
INSERT INTO vehicle (id,driver_id,category_id,plate_number,brand,model,passenger_capacity,
                     luggage_capacity,roadtax_image_url,roadtax_expiry_date,status)
SELECT pg_temp.key(v),pg_temp.key(d),c.id,v,'Brand','Model',4,3,'private/roadtax','2100-01-01',s
FROM (VALUES ('car-a','driver-a','ACTIVE'),('car-b','driver-b','ACTIVE'),
             ('car-c','driver-a','INACTIVE')) AS fixture(v,d,s)
CROSS JOIN vehicle_category c WHERE c.name = 'Sedan';
INSERT INTO booking (id,reference,customer_id,category_id,pickup_address,pickup_lat,pickup_lng,
                     dropoff_address,dropoff_lat,dropoff_lng,pickup_at,estimated_end_at,buffer_minutes,
                     passengers,distance_km,rate_snapshot,extra_hour_rate_snapshot,estimated_fare)
SELECT pg_temp.key(k),k,pg_temp.key('person'),c.id,'Pickup',90,180,'Dropoff',-90,-180,
       '2099-01-01 10:00+08','2099-01-01 11:00+08',0,2,1.23,2.34,60,2.88
FROM unnest(ARRAY['booking-a','booking-b','booking-c','booking-d']) AS k
CROSS JOIN vehicle_category c WHERE c.name = 'Sedan';

INSERT INTO assignment(id,booking_id,driver_id,vehicle_id,reserved_from,reserved_until,status)
VALUES (pg_temp.key('hold-a'),pg_temp.key('booking-a'),pg_temp.key('driver-a'),pg_temp.key('car-a'),
        '2099-01-01 10:00+08','2099-01-01 11:00+08','HELD'),
       (pg_temp.key('hold-b'),pg_temp.key('booking-b'),pg_temp.key('driver-a'),pg_temp.key('car-a'),
        '2099-01-01 11:00+08','2099-01-01 12:00+08','HELD');
INSERT INTO trip (id,assignment_id,booking_id,status,on_the_way_at,arrived_pickup_at,picked_up_at,
                  arrived_destination_at,completed_at,proof_image_url,proof_uploaded_at,base_fare,
                  toll_fee,parking_fee,extra_minutes,extra_hour_rate,final_fare,
                  charges_confirmed_by,charges_confirmed_at)
VALUES (pg_temp.key('trip-a'),pg_temp.key('hold-a'),pg_temp.key('booking-a'),'COMPLETED',
        now(),now(),now(),now(),now(),'private/proof',now(),2.88,3,1,5,60,11.88,pg_temp.key('admin'),now());
INSERT INTO quotation (id,booking_id,number,status,amount,valid_until)
VALUES (pg_temp.key('quote-a'),pg_temp.key('booking-a'),'test-quote','DRAFT',2.88,now() + interval '1 day');
INSERT INTO purchase_order (booking_id,quotation_id,reference,po_date,amount,document_url,recorded_by)
VALUES (pg_temp.key('booking-a'),pg_temp.key('quote-a'),'test-po',current_date,2.88,'private/po',pg_temp.key('admin'));
INSERT INTO invoice (id,trip_id,number,amount,issued_by,snapshot)
VALUES (pg_temp.key('invoice-a'),pg_temp.key('trip-a'),'test-invoice',11.88,pg_temp.key('admin'),'{}');
INSERT INTO receipt (invoice_id,number,amount_received,payment_method,payment_date,issued_by)
VALUES (pg_temp.key('invoice-a'),'test-receipt',11.88,'TEST',now(),pg_temp.key('admin'));
INSERT INTO notification (account_id,title,description,type)
VALUES (pg_temp.key('person'),'Title','Description','TEST');
INSERT INTO device_token (account_id,token,platform)
VALUES (pg_temp.key('person'),'test-token','ANDROID');

DO $$
DECLARE test record;
BEGIN
  FOR test IN SELECT * FROM (VALUES
    ('vehicle','status = ''ACTIVE'' WHERE id = pg_temp.key(''car-c'')','23505','one_active_vehicle'),
    ('assignment','booking_id = pg_temp.key(''booking-a'') WHERE id = pg_temp.key(''hold-b'')','23505','one_live_assignment'),
    ('assignment','reserved_from = reserved_from - interval ''1 minute'' WHERE id = pg_temp.key(''hold-b'')','23P01','no_driver_overlap'),
    ('trip','booking_id = pg_temp.key(''booking-c'')','23503','trip_assignment_id_booking_id_fkey'),
    ('purchase_order','booking_id = pg_temp.key(''booking-c'')','23503','purchase_order_quotation_id_booking_id_fkey')
  ) AS cases(tbl,mutation,state,con) LOOP
    PERFORM pg_temp.expect(format('UPDATE %I SET %s',test.tbl,test.mutation),test.state,test.con);
  END LOOP;
  PERFORM pg_temp.expect($sql$
    UPDATE assignment SET driver_id = pg_temp.key('driver-b'),
      reserved_from = reserved_from - interval '1 minute' WHERE id = pg_temp.key('hold-b')
  $sql$,'23P01','no_vehicle_overlap');
  PERFORM pg_temp.expect($sql$
    INSERT INTO quotation (booking_id,number,revision,status,amount,valid_until)
    VALUES (pg_temp.key('booking-a'),'second-quote',2,'DRAFT',2.88,now())
  $sql$,'23505','one_current_quotation');
  PERFORM pg_temp.expect($sql$
    INSERT INTO invoice (trip_id,number,amount,issued_by,snapshot)
    VALUES (pg_temp.key('trip-a'),'wrong-invoice',11.87,pg_temp.key('admin'),'{}')
  $sql$,'P0001');
  PERFORM pg_temp.expect($sql$
    INSERT INTO receipt (invoice_id,number,amount_received,payment_method,payment_date,issued_by)
    VALUES (pg_temp.key('invoice-a'),'partial-receipt',11.87,'TEST',now(),pg_temp.key('admin'))
  $sql$,'P0001');
  PERFORM pg_temp.expect($sql$
    INSERT INTO receipt (invoice_id,number,amount_received,payment_method,payment_date,issued_by)
    VALUES (pg_temp.key('invoice-a'),'second-receipt',11.88,'TEST',now(),pg_temp.key('admin'))
  $sql$,'23505','receipt_invoice_id_key');
  PERFORM pg_temp.expect('UPDATE invoice SET snapshot = ''{"changed":true}''','P0001');
  PERFORM pg_temp.expect('DELETE FROM invoice WHERE id = pg_temp.key(''invoice-a'')','P0001');
  PERFORM pg_temp.expect('UPDATE receipt SET remarks = ''changed''','P0001');
  PERFORM pg_temp.expect('DELETE FROM receipt WHERE invoice_id = pg_temp.key(''invoice-a'')','P0001');

  -- A failed pending edit rolls back the release in the same subtransaction.
  BEGIN
    UPDATE assignment SET status = 'RELEASED' WHERE id = pg_temp.key('hold-a');
    INSERT INTO assignment(booking_id,driver_id,vehicle_id,reserved_from,reserved_until,status)
    VALUES (pg_temp.key('booking-a'),pg_temp.key('driver-a'),pg_temp.key('car-a'),
            '2099-01-01 10:30+08','2099-01-01 11:30+08','HELD');
    RAISE EXCEPTION 'Conflicting edit unexpectedly succeeded';
  EXCEPTION WHEN exclusion_violation THEN NULL;
  END;
  IF (SELECT status FROM assignment WHERE id = pg_temp.key('hold-a')) <> 'HELD' THEN
    RAISE EXCEPTION 'Failed edit lost its hold';
  END IF;
  UPDATE assignment SET status = 'RELEASED' WHERE id = pg_temp.key('hold-a');
  INSERT INTO assignment(booking_id,driver_id,vehicle_id,reserved_from,reserved_until,status)
  VALUES (pg_temp.key('booking-c'),pg_temp.key('driver-a'),pg_temp.key('car-a'),
          '2099-01-01 10:00+08','2099-01-01 11:00+08','HELD');
  RAISE NOTICE 'Passed reservation, document guards, partial uniqueness and composite-key cases';
END;
$$;

-- Exercise declarative constraints independently of the document trigger checks above.
ALTER TABLE invoice DISABLE TRIGGER USER;
ALTER TABLE receipt DISABLE TRIGGER USER;

CREATE TEMP TABLE check_cases (tbl text, mutation text, con text PRIMARY KEY);
INSERT INTO check_cases VALUES
 ('account','role = ''UNKNOWN''','account_rule_1'),
 ('account','status = ''PENDING''','account_rule_2'),
 ('account','email = '' MixedCase@Fixture.test ''','account_rule_3'),
 ('customer','customer_type = ''INVALID''','customer_rule_1'),
 ('customer','verification_status = ''INVALID''','customer_rule_2'),
 ('customer','company_name = '' '' WHERE customer_type = ''CORPORATE''','customer_rule_3'),
 ('customer','verification_status = ''REJECTED'' WHERE customer_type = ''INDIVIDUAL''','customer_rule_4'),
 ('vehicle_category','max_passengers = 0','vehicle_category_max_passengers_check'),
 ('vehicle_category','rate_per_km = 0','vehicle_category_rate_per_km_check'),
 ('vehicle_category','extra_hour_rate = 61','vehicle_category_extra_hour_rate_check'),
 ('vehicle','passenger_capacity = 0','vehicle_passenger_capacity_check'),
 ('vehicle','luggage_capacity = -1','vehicle_luggage_capacity_check'),
 ('vehicle','status = ''INVALID''','vehicle_rule_1'),
 ('vehicle','driver_id = NULL WHERE status = ''ACTIVE''','vehicle_rule_2'),
 ('booking','pickup_lat = 90.000001','booking_pickup_lat_check'),
 ('booking','pickup_lng = 180.000001','booking_pickup_lng_check'),
 ('booking','dropoff_lat = -90.000001','booking_dropoff_lat_check'),
 ('booking','dropoff_lng = -180.000001','booking_dropoff_lng_check'),
 ('booking','estimated_end_at = pickup_at','booking_check'),
 ('booking','buffer_minutes = -1','booking_buffer_minutes_check'),
 ('booking','passengers = 0','booking_passengers_check'),
 ('booking','luggage_small = -1','booking_luggage_small_check'),
 ('booking','luggage_medium = -1','booking_luggage_medium_check'),
 ('booking','luggage_large = -1','booking_luggage_large_check'),
 ('booking','distance_km = 0, estimated_fare = 0','booking_distance_km_check'),
 ('booking','rate_snapshot = 0, estimated_fare = 0','booking_rate_snapshot_check'),
 ('booking','extra_hour_rate_snapshot = 61','booking_extra_hour_rate_snapshot_check'),
 ('booking','estimated_fare = -1','booking_estimated_fare_check'),
 ('booking','status = ''INVALID''','booking_rule_1'),
 ('booking','estimated_fare = 3','booking_rule_2'),
 ('booking','flight_number = ''TEST''','booking_rule_3'),
 ('booking','status = ''REJECTED''','booking_rule_4'),
 ('booking','status = ''ASSIGNED''','booking_rule_5'),
 ('assignment','reserved_until = reserved_from','assignment_check'),
 ('assignment','status = ''INVALID''','assignment_status_check'),
 ('assignment','status = ''CONFIRMED''','assignment_rule_1'),
 ('assignment','emergency_flag = true','assignment_rule_2'),
 ('trip','status = ''INVALID'', charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_rule_1'),
 ('trip','proof_image_url = '' ''','trip_rule_2'),
 ('trip','final_fare = 11.87','trip_rule_3'),
 ('trip','base_fare = -1, charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_base_fare_check'),
 ('trip','toll_fee = -1, charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_toll_fee_check'),
 ('trip','parking_fee = -1, charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_parking_fee_check'),
 ('trip','extra_minutes = -1, charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_extra_minutes_check'),
 ('trip','extra_hour_rate = 61, charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_extra_hour_rate_check'),
 ('trip','final_fare = -1, charges_confirmed_at = NULL, charges_confirmed_by = NULL','trip_final_fare_check'),
 ('quotation','status = ''INVALID'', issued_by = pg_temp.key(''admin''), issued_at = now(), snapshot = ''{}''','quotation_rule_1'),
 ('quotation','revision = 0','quotation_rule_2'),
 ('quotation','status = ''ISSUED''','quotation_rule_3'),
 ('quotation','status = ''APPROVED'', issued_by = pg_temp.key(''admin''), issued_at = now(), snapshot = ''{}''','quotation_rule_4'),
 ('quotation','status = ''REJECTED'', issued_by = pg_temp.key(''admin''), issued_at = now(), snapshot = ''{}'', responded_at = now()','quotation_rule_5'),
 ('quotation','amount = -1','quotation_amount_check'),
 ('purchase_order','amount = -1','purchase_order_amount_check'),
 ('invoice','amount = -1','invoice_amount_check'),
 ('receipt','amount_received = -1','receipt_amount_received_check'),
 ('receipt','payment_date = issued_at + interval ''1 minute''','receipt_rule_1'),
 ('device_token','platform = ''INVALID''','device_token_rule_1');

DO $$
DECLARE test record; affected bigint; tested integer := 0;
BEGIN
  FOR test IN SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
              WHERE contype = 'c' AND connamespace = 'public'::regnamespace LOOP
    IF NOT EXISTS (SELECT 1 FROM check_cases WHERE con = test.conname) THEN
      RAISE EXCEPTION 'Missing CHECK test for %.%', test.tbl, test.conname;
    END IF;
    -- The combined window check also tests passenger count and masks the column check.
    IF test.conname <> 'booking_passengers_check' THEN
      PERFORM pg_temp.expect(format('UPDATE %I SET %s',c.tbl,c.mutation),'23514',c.con)
      FROM check_cases c WHERE c.con = test.conname;
    END IF;
    tested := tested + 1;
  END LOOP;
  IF tested <> (SELECT count(*) FROM check_cases) THEN RAISE EXCEPTION 'Stale CHECK test'; END IF;
  ALTER TABLE booking DROP CONSTRAINT booking_check;
  PERFORM pg_temp.expect('UPDATE booking SET passengers = 0','23514','booking_passengers_check');
  PERFORM pg_temp.expect('UPDATE vehicle_category SET rate_per_km = ''NaN''','23514','vehicle_category_rate_per_km_check');
  PERFORM pg_temp.expect('UPDATE account SET email = '' ''','23514','account_rule_3');
  PERFORM pg_temp.expect($sql$
    UPDATE customer SET verification_status = 'PENDING' WHERE customer_type = 'INDIVIDUAL'
  $sql$,'23514','customer_rule_4');
  PERFORM pg_temp.expect($sql$
    UPDATE customer SET verification_status = 'VERIFIED' WHERE customer_type = 'CORPORATE'
  $sql$,'23514','customer_rule_4');
  RAISE NOTICE 'Passed % CHECK constraints and 4 additional CHECK cases', tested;

  tested := 0;
  FOR test IN SELECT conrelid::regclass AS tbl, conname, attname, attnotnull
              FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
              WHERE contype = 'f' AND connamespace = 'public'::regnamespace
              AND cardinality(conkey) = 1 LOOP
    IF test.conname = 'customer_account_id_fkey' THEN
      PERFORM pg_temp.expect('INSERT INTO customer(account_id,customer_type) VALUES (gen_random_uuid(),''INDIVIDUAL'')',
                             '23503',test.conname);
    ELSIF test.conname = 'driver_account_id_fkey' THEN
      PERFORM pg_temp.expect('INSERT INTO driver VALUES (gen_random_uuid(),''new-ic'',''private/ic'',''licence'',''private/licence'',current_date)',
                             '23503',test.conname);
    ELSIF test.conname = 'quotation_booking_id_fkey' THEN
      PERFORM pg_temp.expect('INSERT INTO quotation (booking_id,number,status,amount,valid_until)
                              VALUES (gen_random_uuid(),''new-quote'',''DRAFT'',0,now())','23503',test.conname);
    ELSE
      PERFORM pg_temp.expect(format('UPDATE %s SET %I = gen_random_uuid() WHERE ctid = (SELECT ctid FROM %s LIMIT 1)',
                                    test.tbl,test.attname,test.tbl),'23503',test.conname);
    END IF;
    tested := tested + 1;
  END LOOP;
  RAISE NOTICE 'Passed % direct foreign keys', tested;

  tested := 0;
  FOR test IN SELECT conrelid::regclass AS tbl, conname FROM pg_constraint
              WHERE contype IN ('p','u') AND connamespace = 'public'::regnamespace
              AND conrelid <> 'flyway_schema_history'::regclass LOOP
    EXECUTE format('INSERT INTO %s SELECT * FROM %s LIMIT 1 ON CONFLICT ON CONSTRAINT %I DO NOTHING',
                   test.tbl,test.tbl,test.conname);
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 0 THEN RAISE EXCEPTION 'Expected conflict for %',test.conname; END IF;
    tested := tested + 1;
  END LOOP;
  RAISE NOTICE 'Passed % primary-key and unique constraints', tested;

  tested := 0;
  FOR test IN SELECT table_name,column_name FROM information_schema.columns
              WHERE table_schema = 'public' AND is_nullable = 'NO' AND table_name <> 'flyway_schema_history' LOOP
    PERFORM pg_temp.expect(format('UPDATE %I SET %I = NULL WHERE ctid = (SELECT ctid FROM %I LIMIT 1)',
                                  test.table_name,test.column_name,test.table_name),'23502');
    tested := tested + 1;
  END LOOP;
  RAISE NOTICE 'Passed % NOT NULL columns', tested;
END;
$$;

ROLLBACK;
