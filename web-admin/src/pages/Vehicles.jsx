import React, { useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { useSession } from '../auth/session';
import { Button, ErrorState, Input, Loading, Select, StatusBadge, statusLabel } from '../components/ui';
import { ActionModal, Facts, ImageField, ManagementList, multipart, ProtectedImage, RecordDetails, useListing } from '../components/Management';
import { useResource } from '../hooks/useResource';
import { malaysiaDate } from '../utils/format';

const url = '/vehicles';
const statusOptions = ['ACTIVE', 'INACTIVE', 'MAINTENANCE'].map((status) => [status, statusLabel(status)]);
const categoryOptions = (categories) => categories.map((category) => [category.id, category.name]);

export function Vehicles({ feedback, recordId, onDeepClose }) {
  const listing = useListing();
  const categories = useResource('/vehicle-categories');
  const [filter, setFilter] = useState({});
  const [record, setRecord] = useState(recordId || null);
  const [screen, setScreen] = useState(recordId ? 'detail' : null);
  const list = useResource(url, { ...filter, search: listing.query, page: listing.page, size: listing.size });
  const set = (field) => (e) => { setFilter({ ...filter, [field]: e.target.value }); listing.setPage(0); };
  const open = (id) => { setRecord(id); setScreen('detail'); };
  const columns = [
    { label: 'Registration', render: (row) => <button className="link" onClick={() => open(row.id)}>{row.registrationNumber}</button> },
    { label: 'Vehicle', render: (row) => row.brand + ' ' + row.model },
    { label: 'Category', render: (row) => row.category.name },
    { label: 'Driver', render: (row) => row.driver?.fullName || '—' },
    { label: 'Capacity', render: (row) => row.passengerCapacity + ' seats · ' + row.luggageCapacity + ' points' },
    { label: 'Roadtax expiry', render: (row) => <>{row.roadtaxExpiryDate}<small>{row.roadtaxExpiryDate < malaysiaDate() ? 'Expired' : 'Valid'}</small></> },
    { label: 'Status', render: (row) => <StatusBadge value={row.status} /> },
    { label: 'Actions', render: (row) => <Button size="small" variant="ghost" aria-label={'View ' + row.registrationNumber} onClick={() => open(row.id)}>View</Button> },
  ];
  return <>
    {categories.error && <ErrorState error={categories.error} retry={categories.reload} />}
    <ManagementList title="Vehicles" listing={listing} resource={list} columns={columns} empty="No vehicles found"
      action={<Button icon={LuPlus} onClick={() => setScreen('create')}>Create Vehicle</Button>}
      filters={<>
        <Select label="Category" options={[['','All categories'], ...categoryOptions(categories.data || [])]} value={filter.categoryId || ''} onChange={set('categoryId')} />
        <Select label="Status" options={[['','All statuses'], ...statusOptions]} value={filter.status || ''} onChange={set('status')} />
        <Select label="Roadtax validity" options={[['','All roadtax'], ['true','Valid'], ['false','Expired']]} value={filter.roadtaxValid || ''} onChange={set('roadtaxValid')} />
        <Button variant="ghost" onClick={() => { setFilter({}); listing.reset(); }}>Reset filters</Button>
      </>} />
    {screen === 'detail' && <RecordDetails path={url + '/' + record} title="Vehicle details" onClose={() => {
      setScreen(null);
      if (record === recordId) onDeepClose?.();
    }}>
      {(vehicle) => <>
        <Facts items={[
          ['Registration', vehicle.registrationNumber], ['Brand', vehicle.brand], ['Model', vehicle.model], ['Category', vehicle.category.name],
          ['Assigned Driver', vehicle.driver?.fullName], ['Passenger capacity', vehicle.passengerCapacity],
          ['Luggage capacity', vehicle.luggageCapacity + ' points'], ['Roadtax expiry', vehicle.roadtaxExpiryDate],
          ['Status', <StatusBadge value={vehicle.status} />],
        ]} />
        <div className="row">
          <Button variant="ghost" onClick={() => setScreen('roadtax')}>Preview roadtax image</Button>
          <Button onClick={() => setScreen(vehicle)}>Update Vehicle</Button>
        </div>
      </>}
    </RecordDetails>}
    {screen === 'roadtax' && <ProtectedImage path={url + '/' + record + '/documents/roadtax'} title="Roadtax image" onClose={() => setScreen('detail')} />}
    {(screen === 'create' || screen?.id) && <VehicleForm data={screen?.id ? screen : null}
      onClose={() => setScreen(screen === 'create' ? null : 'detail')}
      onSaved={() => { feedback(screen === 'create' ? 'Vehicle created.' : 'Vehicle updated.'); list.reload(); setScreen(screen === 'create' ? null : 'detail'); }} />}
  </>;
}

export function VehicleForm({ data, initialDriver, onClose, onSaved }) {
  const { api } = useSession();
  const categories = useResource('/vehicle-categories');
  const [driver, setDriver] = useState(initialDriver || data?.driver || null);
  const [roadtax, setRoadtax] = useState(null);
  const [values, setValues] = useState({ ...data, categoryId: data?.category?.id || '', status: data?.status || 'ACTIVE' });
  const set = (key) => (e) => setValues((old) => ({ ...old, [key]: e.target.value }));
  const input = (key, label, props = {}) => <Input label={label} value={values[key] ?? ''} onChange={set(key)} required {...props} />;
  const category = categories.data?.find((entry) => entry.id === values.categoryId);
  const maximum = category?.maxPassengers;
  const oversized = maximum && Number(values.passengerCapacity) > maximum;

  async function submit() {
    const registrationNumber = values.registrationNumber?.trim(), brand = values.brand?.trim(), model = values.model?.trim();
    if (!registrationNumber || !brand || !model) throw Error('Provide registration number, brand and model.');
    if (!driver?.id && (!data || values.status === 'ACTIVE')) throw Error('Select an existing Driver.');
    if (!category) throw Error('Select a vehicle category.');
    const passengerCapacity = Number(values.passengerCapacity), luggageCapacity = Number(values.luggageCapacity);
    if (!Number.isInteger(passengerCapacity) || passengerCapacity < 1 || oversized) throw Error('Passenger capacity must be within the category maximum.');
    if (!Number.isInteger(luggageCapacity) || luggageCapacity < 0 || luggageCapacity > 2147483647) throw Error('Enter a nonnegative whole number of luggage points.');
    if (!data && !roadtax) throw Error('Select a roadtax image.');
    const body = { driverId: driver?.id, categoryId: category.id, registrationNumber, brand, model, passengerCapacity,
      luggageCapacity, roadtaxExpiryDate: values.roadtaxExpiryDate, status: values.status };
    return api(data ? url + '/' + data.id : url, { method: data ? 'PATCH' : 'POST',
      body: roadtax ? multipart('vehicle', body, { roadtaxImage: roadtax }) : body });
  }

  return <ActionModal title={data ? 'Update Vehicle' : 'Create Vehicle'} label={data ? 'Save changes' : 'Create Vehicle'}
    onClose={onClose} onSubmit={submit} onSuccess={onSaved}>
    <DriverSelection selected={driver} onSelect={setDriver} activeOnly={values.status === 'ACTIVE'} />
    {categories.loading ? <div className="full"><Loading label="Loading categories" /></div> :
      categories.error ? <ErrorState error={categories.error} retry={categories.reload} /> :
      <Select label="Vehicle category" required value={values.categoryId} options={[['','Select a category'], ...categoryOptions(categories.data)]} onChange={set('categoryId')} />}
    {input('registrationNumber', 'Registration number')}
    {input('brand', 'Brand')}{input('model', 'Model')}
    {input('passengerCapacity', 'Passenger capacity', { type: 'number', min: 1, max: maximum, step: 1,
      error: oversized ? 'Maximum ' + maximum + ' passengers for this category.' : '' })}
    {input('luggageCapacity', 'Luggage capacity (points)', { type: 'number', min: 0, max: 2147483647, step: 1 })}
    <p className="hint full">Small bag 1 point · medium 2 points · large 3 points.</p>
    {input('roadtaxExpiryDate', 'Roadtax expiry date', { type: 'date' })}
    <Select label="Vehicle status" value={values.status} options={statusOptions} onChange={set('status')} />
    <ImageField label={data ? 'Replacement roadtax image' : 'Roadtax image'} required={!data} file={roadtax} onChange={setRoadtax} />
  </ActionModal>;
}

function DriverSelection({ selected, onSelect, activeOnly }) {
  const listing = useListing();
  const drivers = useResource('/accounts', { role: 'DRIVER', status: activeOnly ? 'ACTIVE' : '', search: listing.query, page: listing.page, size: 20 });
  const options = drivers.data?.items || [];
  return <div className="full management-picker">
    <Input label="Search existing Drivers" value={listing.search} onChange={(e) => listing.setSearch(e.target.value)} />
    <Select label="Assigned Driver" value={selected?.id || ''} options={[
      ['', 'Select a Driver'], ...(selected && !options.some((option) => option.id === selected.id) ? [[selected.id, selected.fullName]] : []),
      ...options.map((option) => [option.id, option.fullName + (option.email ? ' · ' + option.email : '')]),
    ]} onChange={(e) => { if (e.target.value) onSelect(options.find((o) => o.id === e.target.value) || selected); }} />
    <div className="row">
      <Button variant="ghost" size="small" disabled={listing.page === 0} onClick={() => listing.setPage(listing.page - 1)}>Previous drivers</Button>
      <Button variant="ghost" size="small" disabled={!drivers.data || (listing.page + 1) * 20 >= drivers.data.total}
        onClick={() => listing.setPage(listing.page + 1)}>Next drivers</Button>
      {drivers.loading && <small role="status">Loading drivers…</small>}
      {drivers.data?.total === 0 && <small>No matching drivers</small>}
    </div>
    {drivers.error && <ErrorState error={drivers.error} retry={drivers.reload} />}
  </div>;
}
