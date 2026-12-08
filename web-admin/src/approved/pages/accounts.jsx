import React, { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { useData, act } from '../store.js';
import { go } from '../router.js';
import * as R from '../services/queries.js';
import { VEHICLE_STATUS } from '../domain/constants.js';
import { Page, Card, Table, Tabs, Search, Select, Button, Link, Badge, BookingBadge, AssignmentBadge, VerifyBadge, ActiveBadge, VehicleBadge, Expiry, Facts, DocPreview, DocField, Field, Notice, Confirm, Modal, NotFound, Empty, useForm } from '../ui/components.jsx';
import { date, dateTime, money, customerName, route, dateInput, fromDateInput } from '../ui/format.js';

const bookingCols = (s) => [{ h: 'Booking', r: (b) => <Link to={`booking-${b.id}`}>{b.ref}</Link> }, { h: 'Pickup', r: (b) => dateTime(b.pickupAt) }, { h: 'Route', r: route }, { h: 'Estimate', num: true, r: (b) => money(b.estimatedFare) }, { h: 'Status', r: (b) => <BookingBadge b={b} /> }];

export function Customers({ id }) {
  const s = useData();
  const tab = ['PENDING', 'INDIVIDUAL', 'CORPORATE'].includes(id) ? id : 'ALL';
  const [q, setQ] = useState('');
  const match = (c, t) => t === 'ALL' || (t === 'PENDING' ? c.verification === 'PENDING' : c.type === t);
  const rows = s.customers.filter((c) => match(c, tab) && `${c.name} ${c.company?.name || ''} ${c.email}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.registeredAt - a.registeredAt);
  return (
    <Page title="Customers">
      <Tabs value={tab} onChange={(v) => go(v === 'ALL' ? 'customers' : `customers-${v}`)} tabs={[['ALL', 'All'], ['PENDING', 'Verification queue'], ['INDIVIDUAL', 'Individual'], ['CORPORATE', 'Corporate']].map(([k, l]) => [k, l, s.customers.filter((c) => match(c, k)).length])} />
      <Card flush>
        <div className="filters"><Search value={q} onChange={setQ} placeholder="Search name, company or email" /></div>
        <Table rows={rows} onRow={(c) => go(`customer-${c.id}`)} empty={{ title: q ? 'No customers match your search' : tab === 'PENDING' ? 'Verification queue is clear' : 'No customers yet' }} cols={[
          { h: 'Customer', r: (c) => <><Link to={`customer-${c.id}`}>{customerName(c)}</Link><small>{c.company ? `Contact: ${c.company.contact}` : c.phone}</small></> },
          { h: 'Type', r: (c) => (c.type === 'CORPORATE' ? 'Corporate' : 'Individual') }, { h: 'Email', r: (c) => c.email }, { h: 'Registered', r: (c) => date(c.registeredAt) },
          { h: 'Verification', r: (c) => <VerifyBadge c={c} /> }, { h: 'Account', r: (c) => <ActiveBadge active={c.active} /> },
        ]} />
      </Card>
    </Page>
  );
}

export function CustomerDetail({ id }) {
  const s = useData();
  const [dialog, setDialog] = useState(null);
  const c = s.customers.find((x) => x.id === id);
  if (!c) return <NotFound what="Customer" to="customers" />;
  const close = () => setDialog(null), corp = c.type === 'CORPORATE';
  return (
    <Page title={customerName(c)} crumbs={[['Customers', 'customers']]} badge={<VerifyBadge c={c} />} actions={<>
      <Button variant="ghost" onClick={() => setDialog('edit')}>Edit account</Button>
      {c.verification === 'PENDING' && <Button variant="danger-outline" onClick={() => setDialog('reject')}>Reject account</Button>}
      {c.verification !== 'VERIFIED' && <Button onClick={() => setDialog('approve')}>Approve account</Button>}
    </>}>
      {c.verification === 'REJECTED' && <Notice tone="red"><strong>Rejection reason shown to the Customer:</strong> {c.rejectionReason}</Notice>}
      <div className="split wide-left">
        <div>
          <Card title={corp ? 'Contact person' : 'Personal information'}><Facts items={[['Full name', c.name], ['Account type', corp ? 'Corporate' : 'Individual'], ['Email', c.email], ['Phone', c.phone], ['Registered', dateTime(c.registeredAt)]]} /></Card>
          {corp && <Card title="Company information"><Facts items={[['Company name', c.company.name], ['Registration number (optional)', c.company.regNo], ['Address', c.company.address], ['Contact person', c.company.contact]]} /></Card>}
          <Card title="Booking history" flush><Table rows={s.bookings.filter((b) => b.customerId === c.id)} onRow={(b) => go(`booking-${b.id}`)} cols={bookingCols(s)} empty={{ title: 'No bookings yet', text: c.verification === 'VERIFIED' ? undefined : 'Booking is available after verification.' }} /></Card>
        </div>
        <div>
          <Card title="Account status"><Facts cols={1} items={[['Verification', <VerifyBadge c={c} />], ['Activation', <ActiveBadge active={c.active} />]]} /><p className="hint">Verification and activation are controlled separately.</p><Button variant="ghost" disabled title="Account status changes are unavailable in this portal">{c.active ? 'Deactivate account' : 'Activate account'}</Button></Card>
        </div>
      </div>
      {dialog === 'edit' && <EditCustomer c={c} onClose={close} />}
      {dialog === 'approve' && <Confirm title="Approve this account?" label="Approve account" onClose={close} onConfirm={() => act('verifyCustomer', { id }, 'Account verified. The Customer can now create bookings.')}><p>{customerName(c)} will be notified and can create bookings.</p></Confirm>}
      {dialog === 'reject' && <Confirm title="Reject this account?" label="Reject account" danger reason="Reason for rejection (required)" onClose={close} onConfirm={(reason) => act('rejectCustomer', { id, reason }, 'Account rejected. The reason was sent to the Customer.')}><p>The Customer can still sign in and read the reason, but cannot create bookings.</p></Confirm>}
    </Page>
  );
}

export function Drivers() {
  const s = useData();
  const [q, setQ] = useState(''), [f, setF] = useState('');
  const rows = s.drivers.filter((d) => {
    const v = R.vehicleOfDriver(s, d);
    return `${d.name} ${d.email} ${v?.plate || ''}`.toLowerCase().includes(q.toLowerCase()) && (!f || (f === 'active' && d.active) || (f === 'inactive' && !d.active) || (f === 'novehicle' && !v) || (f === 'expiry' && R.expiryState(s, d.licenceExpiry) !== 'valid'));
  });
  return (
    <Page title="Drivers" actions={<Button icon={LuPlus} onClick={() => go('driverform')}>Create Driver</Button>}>
      <Card flush>
        <div className="filters"><Search value={q} onChange={setQ} placeholder="Search name, email or plate" /><Select label="Filter" value={f} onChange={setF} options={[['', 'All drivers'], ['active', 'Active'], ['inactive', 'Inactive'], ['novehicle', 'No vehicle'], ['expiry', 'Licence expiring or expired']]} /></div>
        <Table rows={rows} onRow={(d) => go(`driver-${d.id}`)} empty={{ title: q || f ? 'No drivers match' : 'No drivers yet' }} cols={[
          { h: 'Driver', r: (d) => <><Link to={`driver-${d.id}`}>{d.name}</Link><small>{d.phone}</small></> },
          { h: 'Vehicle', r: (d) => { const v = R.vehicleOfDriver(s, d); return v ? <>{v.plate}<small>{v.brand} {v.model}</small></> : <span className="warn-text">None</span>; } },
          { h: 'Licence expiry', r: (d) => <Expiry s={s} ts={d.licenceExpiry} /> }, { h: 'Account', r: (d) => <ActiveBadge active={d.active} /> },
        ]} />
      </Card>
    </Page>
  );
}

export function DriverDetail({ id }) {
  const s = useData();
  const d = s.drivers.find((x) => x.id === id);
  if (!d) return <NotFound what="Driver" to="drivers" />;
  const v = R.vehicleOfDriver(s, d);
  const trips = s.assignments.filter((a) => a.driverId === id && ['CONFIRMED', 'COMPLETED'].includes(a.status)).map((a) => s.bookings.find((b) => b.id === a.bookingId)).sort((a, b) => b.pickupAt - a.pickupAt);
  return (
    <Page title={d.name} crumbs={[['Drivers', 'drivers']]} badge={<ActiveBadge active={d.active} />} actions={<><Button variant="ghost" disabled title="Account status changes are unavailable in this portal">{d.active ? 'Deactivate' : 'Activate'}</Button><Button onClick={() => go(`driverform-${id}`)}>Edit Driver</Button></>}>
      {R.expiryState(s, d.licenceExpiry) !== 'valid' && <Notice tone="amber">The driving licence {R.expiryState(s, d.licenceExpiry) === 'expired' ? 'has expired' : 'expires soon'}. This driver cannot be assigned to trips after {date(d.licenceExpiry)}.</Notice>}
      <div className="split wide-left">
        <div>
          <Card title="Personal details"><Facts items={[['Full name', d.name], ['Email', d.email], ['Phone', d.phone], ['IC number', d.ic], ['Licence number', d.licenceNumber], ['Licence expiry', <Expiry s={s} ts={d.licenceExpiry} />]]} /></Card>
          <Card title="Assigned trips" flush><Table rows={trips} onRow={(b) => go(`trip-${b.id}`)} cols={bookingCols(s)} empty={{ title: 'No trips assigned' }} /></Card>
        </div>
        <div>
          <Card title="Identity documents"><div className="stack"><DocPreview kind="IC image" file={d.icFile} /><DocPreview kind="Driving licence" file={d.licenceFile} /></div></Card>
          <Card title="Associated vehicle">{v ? <><Facts cols={1} items={[['Registration', <Link to={`vehicle-${v.id}`}>{v.plate}</Link>], ['Model', `${v.brand} ${v.model}`], ['Category', R.categoryOf(s, v.category).name], ['Status', <VehicleBadge v={v} />], ['Roadtax expiry', <Expiry s={s} ts={v.roadtaxExpiry} />]]} /></> : <Empty title="No vehicle" text="This driver cannot be assigned." action={<Button onClick={() => go(`driverform-${id}`)}>Add vehicle</Button>} />}</Card>
        </div>
      </div>
    </Page>
  );
}

const blankVehicle = { plate: '', brand: '', model: '', category: 'SEDAN', pax: 4, luggage: 7, roadtaxFile: '', roadtaxExpiry: '', status: 'ACTIVE' };
function VehicleFields({ s, v, set, errors }) {
  const setCat = (e) => { const c = R.categoryOf(s, e.target.value); set('category')(e.target.value); set('pax')(c.maxPax); };
  return (<div className="form-grid">
    <Field label="Registration number" error={errors.plate}><input value={v.plate} onChange={set('plate')} placeholder="VKL 4821" /></Field>
    <Field label="Brand" error={errors.brand}><input value={v.brand} onChange={set('brand')} placeholder="Toyota" /></Field>
    <Field label="Model" error={errors.model}><input value={v.model} onChange={set('model')} placeholder="Innova" /></Field>
    <Field label="Vehicle category" error={errors.category}><select value={v.category} onChange={setCat}>{s.pricing.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    <Field label="Passenger capacity" error={errors.pax} hint={`Up to ${R.categoryOf(s, v.category)?.maxPax ?? "—"} for this category`}><input type="number" min="1" value={v.pax} onChange={set('pax')} /></Field>
    <Field label="Luggage capacity (units)" error={errors.luggage} hint="Small 1, medium 2, large 3"><input type="number" min="0" value={v.luggage} onChange={set('luggage')} /></Field>
    <Field label="Roadtax expiry date" error={errors.roadtaxExpiry}><input type="date" value={dateInput(v.roadtaxExpiry)} onChange={(e) => set('roadtaxExpiry')(fromDateInput(e.target.value))} /></Field>
    <Field label="Vehicle status" error={errors.status}><Select value={v.status} onChange={set('status')} options={Object.entries(VEHICLE_STATUS)} /></Field>
    <div className="full"><DocField label="Roadtax image" value={v.roadtaxFile} onChange={set('roadtaxFile')} error={errors.roadtaxFile} /></div>
  </div>);
}

export function DriverForm({ id }) {
  const s = useData();
  const d = s.drivers.find((x) => x.id === id);
  if (id && id !== "new" && !d) return <NotFound what="Driver" to="drivers" />;
  return <DriverFormBody key={id || 'new'} s={s} d={d} />;
}
function DriverFormBody({ s, d }) {
  const f = useForm(d || { name: '', email: '', password: '', phone: '', ic: '', licenceNumber: '', icFile: '', licenceFile: '', licenceExpiry: '', active: true });
  const save = async () => {
    const r = await act('saveDriver', f.v, d ? 'Driver updated.' : 'Driver account created.');
    if (f.apply(r)) go(d ? 'driver-' + r.result.id : 'vehicleform-new-' + r.result.id);
  };
  return (
    <Page title={d ? `Edit ${d.name}` : 'Create Driver'} crumbs={[['Drivers', 'drivers']]}>
      <Card title="Personal details"><div className="form-grid">
        <Field label="Full name" error={f.errors.name}><input value={f.v.name} onChange={f.set('name')} /></Field>
        <Field label="Email" error={f.errors.email}><input type="email" value={f.v.email} onChange={f.set('email')} readOnly={Boolean(d)} /></Field>
        <Field label="Phone number" error={f.errors.phone}><input value={f.v.phone} onChange={f.set('phone')} placeholder="012-000 0000" /></Field>
        {!d && <Field label="IC number" error={f.errors.ic}><input value={f.v.ic} onChange={f.set("ic")} placeholder="000000-00-0000" /></Field>}
        {!d && <Field label="Password"><input type="password" autoComplete="new-password" value={f.v.password} onChange={f.set("password")} /></Field>}
        <Field label="Driving licence number" error={f.errors.licenceNumber}><input value={f.v.licenceNumber} onChange={f.set('licenceNumber')} /></Field>
        <Field label="Driving licence expiry date" error={f.errors.licenceExpiry}><input type="date" value={dateInput(f.v.licenceExpiry)} onChange={(e) => f.set('licenceExpiry')(fromDateInput(e.target.value))} /></Field>
        {d && <Field label="Account status"><input readOnly value={d.active ? "Active" : "Inactive"} /></Field>}
      </div></Card>
      <Card title="Identity documents"><div className="form-grid">
        <DocField label="IC image" value={f.v.icFile} onChange={f.set('icFile')} error={f.errors.icFile} readOnly={Boolean(d)} />
        <DocField label="Driving licence image" value={f.v.licenceFile} onChange={f.set('licenceFile')} error={f.errors.licenceFile} />
      </div></Card>
      <Card title="Associated vehicle"><p className="hint">Manage the assigned vehicle in Vehicles after saving the Driver.</p></Card>
      <div className="form-actions"><Button variant="ghost" onClick={() => go(d ? `driver-${d.id}` : 'drivers')}>Cancel</Button><Button onClick={save}>{d ? 'Save changes' : 'Create Driver account'}</Button></div>
    </Page>
  );
}

export function Vehicles() {
  const s = useData();
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [st, setSt] = useState('');
  const rows = s.vehicles.filter((v) => `${v.plate} ${v.brand} ${v.model}`.toLowerCase().includes(q.toLowerCase()) && (!cat || v.category === cat) && (!st || v.status === st));
  return (
    <Page title="Vehicles" actions={<Button icon={LuPlus} onClick={() => go('vehicleform')}>Create Vehicle</Button>}>
      <Card flush>
        <div className="filters"><Search value={q} onChange={setQ} placeholder="Search plate, brand or model" /><Select label="Category" value={cat} onChange={setCat} options={[['', 'All categories'], ...s.pricing.categories.map((c) => [c.id, c.name])]} /><Select label="Status" value={st} onChange={setSt} options={[['', 'All statuses'], ...Object.entries(VEHICLE_STATUS)]} /></div>
        <Table rows={rows} onRow={(v) => go(`vehicle-${v.id}`)} empty={{ title: q || cat || st ? 'No vehicles match' : 'No vehicles yet' }} cols={[
          { h: 'Registration', r: (v) => <><Link to={`vehicle-${v.id}`}>{v.plate}</Link><small>{v.brand} {v.model}</small></> }, { h: 'Category', r: (v) => R.categoryOf(s, v.category).name },
          { h: 'Capacity', r: (v) => <>{v.pax} passengers<small>{v.luggage} luggage units</small></> }, { h: 'Driver', r: (v) => R.driverOfVehicle(s, v.id)?.name || <span className="warn-text">Unassociated</span> },
          { h: 'Roadtax expiry', r: (v) => <Expiry s={s} ts={v.roadtaxExpiry} /> }, { h: 'Status', r: (v) => <VehicleBadge v={v} /> },
        ]} />
      </Card>
    </Page>
  );
}

export function VehicleDetail({ id }) {
  const s = useData();
  const v = s.vehicles.find((x) => x.id === id);
  if (!v) return <NotFound what="Vehicle" to="vehicles" />;
  const d = R.driverOfVehicle(s, id);
  const upcoming = R.commitments(s).filter((c) => c.vehicleId === id).sort((a, b) => a.booking.pickupAt - b.booking.pickupAt);
  const past = s.assignments.filter((a) => a.vehicleId === id && a.status === 'COMPLETED').map((a) => s.bookings.find((b) => b.id === a.bookingId));
  return (
    <Page title={v.plate} crumbs={[['Vehicles', 'vehicles']]} badge={<VehicleBadge v={v} />} actions={<Button onClick={() => go(`vehicleform-${id}`)}>Edit Vehicle</Button>}>
      {R.expiryState(s, v.roadtaxExpiry) !== 'valid' && <Notice tone="amber">Roadtax {R.expiryState(s, v.roadtaxExpiry) === 'expired' ? 'has expired' : 'expires soon'}. The vehicle cannot be assigned to trips after {date(v.roadtaxExpiry)}.</Notice>}
      <div className="split wide-left">
        <div>
          <Card title="Vehicle details"><Facts items={[['Brand', v.brand], ['Model', v.model], ['Category', R.categoryOf(s, v.category).name], ['Passenger capacity', v.pax], ['Luggage capacity', `${v.luggage} units`], ['Status', <VehicleBadge v={v} />]]} /></Card>
          <Card title="Upcoming schedule" flush><Table rows={upcoming.map((c) => ({ ...c, id: c.booking.id }))} onRow={(c) => go(`booking-${c.booking.id}`)} empty={{ title: 'Nothing scheduled' }} cols={[
            { h: 'Pickup', r: (c) => dateTime(c.booking.pickupAt) }, { h: 'Estimated end (mock)', r: (c) => dateTime(R.windowOf(s, c.booking)[1]) }, { h: 'Booking', r: (c) => <Link to={`booking-${c.booking.id}`}>{c.booking.ref}</Link> }, { h: 'Route', r: (c) => route(c.booking) }, { h: 'Type', r: (c) => <AssignmentBadge a={c} /> }]} /></Card>
          <Card title="Completed trips" flush><Table rows={past} onRow={(b) => go(`trip-${b.id}`)} cols={bookingCols(s)} empty={{ title: 'No completed trips' }} /></Card>
        </div>
        <div>
          <Card title="Associated driver">{d ? <Facts cols={1} items={[['Name', <Link to={`driver-${d.id}`}>{d.name}</Link>], ['Phone', d.phone], ['Account', <ActiveBadge active={d.active} />]]} /> : <Empty title="No driver" text="This vehicle cannot be assigned." action={<Button onClick={() => go(`vehicleform-${id}`)}>Link a driver</Button>} />}</Card>
          <Card title="Roadtax"><Facts cols={1} items={[['Expiry', <Expiry s={s} ts={v.roadtaxExpiry} />]]} /><DocPreview kind="Roadtax image" file={v.roadtaxFile} /></Card>
        </div>
      </div>
    </Page>
  );
}

export function VehicleForm({ id }) {
  const s = useData();
  const v = s.vehicles.find((x) => x.id === id);
  if (id && !id.startsWith("new") && !v) return <NotFound what="Vehicle" to="vehicles" />;
  return <VehicleFormBody key={id || 'new'} s={s} v={v} defaultDriver={id.startsWith("new-") ? id.slice(4) : ""} />;
}
function VehicleFormBody({ s, v, defaultDriver }) {
  const f = useForm(v ? { ...v, driverId: R.driverOfVehicle(s, v.id)?.id || '' } : { ...blankVehicle, driverId: defaultDriver });
  const drivers = s.drivers.filter((d) => !d.vehicleId || d.vehicleId === v?.id);
  return (
    <Page title={v ? `Edit ${v.plate}` : 'Create Vehicle'} crumbs={[['Vehicles', 'vehicles']]}>
      <Card title="Vehicle information"><VehicleFields s={s} v={f.v} set={f.set} errors={f.errors} /></Card>
      <Card title="Associated driver"><Field label="Driver" hint="A driver has one active vehicle. Drivers who already have one are not listed."><Select value={f.v.driverId} onChange={f.set('driverId')} options={[['', 'Select a driver'], ...drivers.map((d) => [d.id, `${d.name}${d.active ? '' : ' (inactive)'}`])]} /></Field></Card>
      <div className="form-actions"><Button variant="ghost" onClick={() => go(v ? `vehicle-${v.id}` : 'vehicles')}>Cancel</Button><Button onClick={async () => { const r = await act('saveVehicle', f.v, v ? 'Vehicle updated.' : 'Vehicle registered.'); if (f.apply(r)) go(`vehicle-${r.result.id}`); }}>{v ? 'Save changes' : 'Create Vehicle'}</Button></div>
    </Page>
  );
}

function EditCustomer({ c, onClose }) {
  const f = useForm({ id: c.id, name: c.name, phone: c.phone, company: c.company });
  const save = async () => { if (f.apply(await act('updateCustomerByAdmin', f.v, 'Account updated.'))) onClose(); };
  return (
    <Modal title="Edit account" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>Save changes</Button></>}>
      <Field label="Full name" error={f.errors.name}><input value={f.v.name} onChange={f.set('name')} /></Field>
      <Field label="Phone number" error={f.errors.phone}><input value={f.v.phone} onChange={f.set('phone')} /></Field>
      {f.v.company && [['name','Company name'],['regNo','Company registration number'],['address','Company address'],['contact','Contact person']].map(([key,label]) => <Field key={key} label={label}><input value={f.v.company[key] || ''} onChange={e => f.set('company')({ ...f.v.company, [key]: e.target.value })} /></Field>)}
      <p className="hint">Email and account type remain as registered.</p>
    </Modal>
  );
}
