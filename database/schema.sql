BEGIN;

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(255) UNIQUE NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  phone varchar(30),
  role varchar(20) NOT NULL,
  status varchar(20) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE customer (
  account_id uuid PRIMARY KEY REFERENCES account(id),
  customer_type varchar(20) NOT NULL,
  company_name text,
  company_reg_no text,
  company_address text,
  contact_person text,
  verification_status varchar(20) NOT NULL DEFAULT 'PENDING',
  verified_by uuid REFERENCES account(id),
  verified_at timestamptz,
  rejection_reason text
);

CREATE TABLE driver (
  account_id uuid PRIMARY KEY REFERENCES account(id),
  ic_number varchar(30) UNIQUE NOT NULL,
  ic_image_url text NOT NULL,
  licence_number text NOT NULL,
  licence_image_url text NOT NULL,
  licence_expiry_date date NOT NULL
);

CREATE TABLE vehicle_category (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  max_passengers integer NOT NULL CHECK (max_passengers > 0),
  rate_per_km numeric(12,2) CHECK (rate_per_km <> 'NaN'::numeric AND rate_per_km > 0),
  extra_hour_rate numeric(12,2) NOT NULL DEFAULT 60 CHECK (extra_hour_rate = 60)
);

CREATE TABLE vehicle (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid REFERENCES driver(account_id),
  category_id uuid REFERENCES vehicle_category(id) NOT NULL,
  plate_number text UNIQUE NOT NULL,
  brand text NOT NULL,
  model text NOT NULL,
  passenger_capacity integer NOT NULL CHECK (passenger_capacity > 0),
  luggage_capacity integer NOT NULL CHECK (luggage_capacity >= 0),
  roadtax_image_url text NOT NULL,
  roadtax_expiry_date date NOT NULL,
  status varchar(20) NOT NULL
);

CREATE TABLE booking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text UNIQUE NOT NULL,
  customer_id uuid REFERENCES customer(account_id) NOT NULL,
  category_id uuid REFERENCES vehicle_category(id) NOT NULL,
  pickup_address text NOT NULL,
  pickup_lat numeric(9,6) NOT NULL CHECK (pickup_lat BETWEEN -90 AND 90),
  pickup_lng numeric(9,6) NOT NULL CHECK (pickup_lng BETWEEN -180 AND 180),
  dropoff_address text NOT NULL,
  dropoff_lat numeric(9,6) NOT NULL CHECK (dropoff_lat BETWEEN -90 AND 90),
  dropoff_lng numeric(9,6) NOT NULL CHECK (dropoff_lng BETWEEN -180 AND 180),
  pickup_at timestamptz NOT NULL,
  estimated_end_at timestamptz NOT NULL,
  buffer_minutes integer NOT NULL CHECK (buffer_minutes >= 0),
  passengers integer NOT NULL CHECK (passengers > 0),
  luggage_small integer NOT NULL DEFAULT 0 CHECK (luggage_small >= 0),
  luggage_medium integer NOT NULL DEFAULT 0 CHECK (luggage_medium >= 0),
  luggage_large integer NOT NULL DEFAULT 0 CHECK (luggage_large >= 0),
  special_request text,
  flight_number text,
  flight_at timestamptz,
  distance_km numeric(12,2) NOT NULL CHECK (distance_km <> 'NaN'::numeric AND distance_km > 0),
  rate_snapshot numeric(12,2) NOT NULL CHECK (rate_snapshot <> 'NaN'::numeric AND rate_snapshot > 0),
  extra_hour_rate_snapshot numeric(12,2) NOT NULL CHECK (extra_hour_rate_snapshot = 60),
  estimated_fare numeric(12,2) NOT NULL CHECK (estimated_fare <> 'NaN'::numeric AND estimated_fare >= 0),
  quotation_required boolean NOT NULL DEFAULT false,
  po_required boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'PENDING',
  verified_by uuid REFERENCES account(id),
  verified_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE assignment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES booking(id) NOT NULL,
  driver_id uuid REFERENCES driver(account_id) NOT NULL,
  vehicle_id uuid REFERENCES vehicle(id) NOT NULL,
  assigned_by uuid REFERENCES account(id),
  reserved_from timestamptz NOT NULL,
  reserved_until timestamptz NOT NULL,
  status varchar(20) NOT NULL,
  assigned_at timestamptz,
  reassignment_reason text,
  emergency_flag boolean NOT NULL DEFAULT false
);

CREATE TABLE trip (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid REFERENCES assignment(id) UNIQUE NOT NULL,
  booking_id uuid REFERENCES booking(id) UNIQUE NOT NULL,
  status varchar(30) NOT NULL,
  on_the_way_at timestamptz,
  arrived_pickup_at timestamptz,
  picked_up_at timestamptz,
  arrived_destination_at timestamptz,
  completed_at timestamptz,
  proof_image_url text,
  proof_uploaded_at timestamptz,
  base_fare numeric(12,2)  CHECK (base_fare <> 'NaN'::numeric AND base_fare >= 0),
  toll_fee numeric(12,2)  CHECK (toll_fee <> 'NaN'::numeric AND toll_fee >= 0),
  parking_fee numeric(12,2)  CHECK (parking_fee <> 'NaN'::numeric AND parking_fee >= 0),
  extra_minutes integer CHECK (extra_minutes >= 0),
  extra_hour_rate numeric(12,2)  CHECK (extra_hour_rate = 60),
  final_fare numeric(12,2)  CHECK (final_fare <> 'NaN'::numeric AND final_fare >= 0),
  charges_confirmed_by uuid REFERENCES account(id),
  charges_confirmed_at timestamptz
);

CREATE TABLE quotation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES booking(id) NOT NULL,
  number text UNIQUE NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  status varchar(20) NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount <> 'NaN'::numeric AND amount >= 0),
  valid_until timestamptz NOT NULL,
  terms text,
  issued_by uuid REFERENCES account(id),
  issued_at timestamptz,
  responded_at timestamptz,
  rejection_reason text,
  snapshot jsonb
);

CREATE TABLE purchase_order (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES booking(id) NOT NULL,
  quotation_id uuid REFERENCES quotation(id),
  reference text NOT NULL,
  po_date date NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount <> 'NaN'::numeric AND amount >= 0),
  document_url text NOT NULL,
  recorded_by uuid REFERENCES account(id) NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  remarks text
);

CREATE TABLE invoice (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid REFERENCES trip(id) UNIQUE NOT NULL,
  number text UNIQUE NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount <> 'NaN'::numeric AND amount >= 0),
  issued_by uuid REFERENCES account(id) NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  snapshot jsonb NOT NULL
);

CREATE TABLE receipt (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid REFERENCES invoice(id) UNIQUE NOT NULL,
  number text UNIQUE NOT NULL,
  amount_received numeric(12,2) NOT NULL CHECK (amount_received <> 'NaN'::numeric AND amount_received >= 0),
  payment_method text NOT NULL,
  payment_date timestamptz NOT NULL,
  payment_reference text,
  issued_by uuid REFERENCES account(id) NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  remarks text
);

CREATE TABLE notification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES account(id) NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  type text NOT NULL,
  target_route text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE device_token (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES account(id) NOT NULL,
  token text UNIQUE NOT NULL,
  platform text NOT NULL,
  revoked_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX one_active_vehicle ON vehicle(driver_id) WHERE status = 'ACTIVE';

CREATE UNIQUE INDEX one_live_assignment ON assignment(booking_id) WHERE status IN ('HELD','CONFIRMED');

ALTER TABLE assignment ADD CHECK (reserved_until > reserved_from);

ALTER TABLE booking ADD CHECK (estimated_end_at > pickup_at AND passengers > 0);

ALTER TABLE assignment ADD CHECK (status IN ('HELD','CONFIRMED','RELEASED','REASSIGNED','COMPLETED'));



ALTER TABLE assignment ADD CONSTRAINT no_driver_overlap EXCLUDE USING gist (driver_id WITH =, tstzrange(reserved_from,reserved_until,'[)') WITH &&) WHERE (status IN ('HELD','CONFIRMED'));

ALTER TABLE assignment ADD CONSTRAINT no_vehicle_overlap EXCLUDE USING gist (vehicle_id WITH =, tstzrange(reserved_from,reserved_until,'[)') WITH &&) WHERE (status IN ('HELD','CONFIRMED'));

ALTER TABLE assignment ADD UNIQUE (id,booking_id);

ALTER TABLE trip ADD FOREIGN KEY (assignment_id,booking_id) REFERENCES assignment(id,booking_id);

ALTER TABLE quotation ADD UNIQUE (booking_id,revision);


-- Final row constraints
ALTER TABLE account ADD CONSTRAINT account_rule_1 CHECK (role IN ('ADMIN','SUPER_ADMIN','CUSTOMER','DRIVER'));
ALTER TABLE account ADD CONSTRAINT account_rule_2 CHECK (status IN ('ACTIVE','INACTIVE'));
ALTER TABLE account ADD CONSTRAINT account_rule_3 CHECK (email = lower(btrim(email)) AND email <> '');
ALTER TABLE customer ADD CONSTRAINT customer_rule_1 CHECK (customer_type IN ('INDIVIDUAL','CORPORATE'));
ALTER TABLE customer ADD CONSTRAINT customer_rule_2 CHECK (verification_status IN ('PENDING','VERIFIED','REJECTED'));
ALTER TABLE customer ADD CONSTRAINT customer_rule_3 CHECK (customer_type <> 'CORPORATE' OR (nullif(btrim(company_name),'') IS NOT NULL AND nullif(btrim(company_address),'') IS NOT NULL AND nullif(btrim(contact_person),'') IS NOT NULL));
ALTER TABLE customer ADD CONSTRAINT customer_rule_4 CHECK ((verification_status = 'PENDING' AND verified_by IS NULL AND verified_at IS NULL AND rejection_reason IS NULL) OR (verification_status = 'VERIFIED' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND rejection_reason IS NULL) OR (verification_status = 'REJECTED' AND verified_by IS NOT NULL AND verified_at IS NOT NULL AND nullif(btrim(rejection_reason),'') IS NOT NULL));
ALTER TABLE vehicle ADD CONSTRAINT vehicle_rule_1 CHECK (status IN ('ACTIVE','INACTIVE','MAINTENANCE'));
ALTER TABLE vehicle ADD CONSTRAINT vehicle_rule_2 CHECK (status <> 'ACTIVE' OR driver_id IS NOT NULL);
ALTER TABLE booking ADD CONSTRAINT booking_rule_1 CHECK (status IN ('PENDING','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED','REJECTED'));
ALTER TABLE booking ADD CONSTRAINT booking_rule_2 CHECK (estimated_fare = round(distance_km * rate_snapshot,2));
ALTER TABLE booking ADD CONSTRAINT booking_rule_3 CHECK ((flight_number IS NULL) = (flight_at IS NULL));
ALTER TABLE booking ADD CONSTRAINT booking_rule_4 CHECK (status <> 'REJECTED' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL AND nullif(btrim(rejection_reason),'') IS NOT NULL));
ALTER TABLE booking ADD CONSTRAINT booking_rule_5 CHECK (status NOT IN ('ASSIGNED','IN_PROGRESS','COMPLETED') OR (verified_by IS NOT NULL AND verified_at IS NOT NULL));
ALTER TABLE assignment ADD CONSTRAINT assignment_rule_1 CHECK (status NOT IN ('CONFIRMED','REASSIGNED','COMPLETED') OR (assigned_by IS NOT NULL AND assigned_at IS NOT NULL));
ALTER TABLE assignment ADD CONSTRAINT assignment_rule_2 CHECK (NOT emergency_flag OR nullif(btrim(reassignment_reason),'') IS NOT NULL);
ALTER TABLE trip ADD CONSTRAINT trip_rule_1 CHECK (status IN ('ASSIGNED','ON_THE_WAY','ARRIVED_PICKUP','PICKED_UP','ARRIVED_DESTINATION','COMPLETED'));
ALTER TABLE trip ADD CONSTRAINT trip_rule_2 CHECK (status <> 'COMPLETED' OR (completed_at IS NOT NULL AND on_the_way_at IS NOT NULL AND arrived_pickup_at IS NOT NULL AND picked_up_at IS NOT NULL AND arrived_destination_at IS NOT NULL AND nullif(btrim(proof_image_url),'') IS NOT NULL AND proof_uploaded_at IS NOT NULL));
ALTER TABLE trip ADD CONSTRAINT trip_rule_3 CHECK ((charges_confirmed_at IS NULL AND charges_confirmed_by IS NULL) OR (status = 'COMPLETED' AND charges_confirmed_at IS NOT NULL AND charges_confirmed_by IS NOT NULL AND base_fare IS NOT NULL AND toll_fee IS NOT NULL AND parking_fee IS NOT NULL AND extra_minutes IS NOT NULL AND extra_hour_rate IS NOT NULL AND final_fare IS NOT NULL AND final_fare = base_fare + toll_fee + parking_fee + round(extra_minutes * extra_hour_rate / 60,2)));
ALTER TABLE quotation ADD CONSTRAINT quotation_rule_1 CHECK (status IN ('DRAFT','ISSUED','APPROVED','REJECTED','EXPIRED','SUPERSEDED'));
ALTER TABLE quotation ADD CONSTRAINT quotation_rule_2 CHECK (revision > 0);
ALTER TABLE quotation ADD CONSTRAINT quotation_rule_3 CHECK (status = 'DRAFT' OR (issued_by IS NOT NULL AND issued_at IS NOT NULL AND snapshot IS NOT NULL AND valid_until > issued_at));
ALTER TABLE quotation ADD CONSTRAINT quotation_rule_4 CHECK (status NOT IN ('APPROVED','REJECTED') OR responded_at IS NOT NULL);
ALTER TABLE quotation ADD CONSTRAINT quotation_rule_5 CHECK (status <> 'REJECTED' OR nullif(btrim(rejection_reason),'') IS NOT NULL);
ALTER TABLE receipt ADD CONSTRAINT receipt_rule_1 CHECK (payment_date <= issued_at);
ALTER TABLE device_token ADD CONSTRAINT device_token_rule_1 CHECK (platform IN ('ANDROID','IOS','WEB'));
ALTER TABLE quotation ADD UNIQUE (id,booking_id);
ALTER TABLE purchase_order ADD FOREIGN KEY (quotation_id,booking_id) REFERENCES quotation(id,booking_id);
CREATE UNIQUE INDEX one_current_quotation ON quotation(booking_id) WHERE status IN ('DRAFT','ISSUED','APPROVED');
CREATE INDEX booking_customer_idx ON booking(customer_id);
CREATE INDEX booking_pickup_idx ON booking(pickup_at);
CREATE INDEX assignment_booking_idx ON assignment(booking_id);
CREATE INDEX notification_inbox_idx ON notification(account_id,created_at DESC);
CREATE INDEX device_account_idx ON device_token(account_id);
CREATE INDEX vehicle_category_idx ON vehicle(category_id);
CREATE INDEX po_booking_idx ON purchase_order(booking_id);
-- Cross-row document amount equality, with immutable issued invoice/receipt.
CREATE FUNCTION guard_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Issued invoice is immutable'; END IF;
 IF NOT EXISTS (SELECT 1 FROM trip WHERE id=NEW.trip_id AND status='COMPLETED' AND charges_confirmed_at IS NOT NULL AND final_fare=NEW.amount) THEN RAISE EXCEPTION 'Invoice requires confirmed final fare'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER invoice_guard BEFORE INSERT OR UPDATE OR DELETE ON invoice FOR EACH ROW EXECUTE FUNCTION guard_invoice();
CREATE FUNCTION guard_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Issued receipt is immutable'; END IF;
 IF NOT EXISTS (SELECT 1 FROM invoice WHERE id=NEW.invoice_id AND amount=NEW.amount_received) THEN RAISE EXCEPTION 'Receipt must equal invoice full amount'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER receipt_guard BEFORE INSERT OR UPDATE OR DELETE ON receipt FOR EACH ROW EXECUTE FUNCTION guard_receipt();

INSERT INTO vehicle_category(name,max_passengers,rate_per_km) VALUES
 ('Sedan',4,NULL),('MPV',5,NULL),('10-seater Van',8,NULL),('14-seater Van',11,NULL),('18-seater Van',15,NULL);

COMMIT;
