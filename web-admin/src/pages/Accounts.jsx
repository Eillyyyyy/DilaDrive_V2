import React, { useEffect, useState } from 'react';
import { LuPlus } from 'react-icons/lu';
import { useSession } from '../auth/session';
import { Button, Input, Modal, Select, statusLabel, StatusBadge } from '../components/ui';
import { ActionModal, Facts, ImageField, ManagementList, multipart, ProtectedImage, RecordDetails, useListing } from '../components/Management';
import { useResource } from '../hooks/useResource';
import { dateTime } from '../utils/format';
import { VehicleForm } from './Vehicles';

const endpoints = '/accounts';
const status = (value) => <StatusBadge value={value} />;
const supportedFields = [['companyName', 'Company name'], ['companyRegNo', 'Company registration number'], ['companyAddress', 'Company address'], ['contactPerson', 'Contact person']];

function usePageDetails(items, enabled) {
  const { api } = useSession();
  const [details, setDetails] = useState({ source: null, rows: {} });
  useEffect(() => {
    if (!enabled || !items?.length) return;
    const controller = new AbortController();
    (async () => {
      await Promise.all(Array.from({ length: Math.min(6, items.length) }, async (_, offset) => {
        for (let i = offset; i < items.length && !controller.signal.aborted; i += 6) {
          const { id } = items[i];
          const result = await api(endpoints + '/' + id, { signal: controller.signal }).catch(() => null);
          if (!controller.signal.aborted) setDetails((old) => ({
            source: items, rows: { ...(old.source === items ? old.rows : {}), [id]: result },
          }));
        }
      }));
    })();
    return () => controller.abort();
  }, [api, items, enabled]);
  return (id, select) => details.source !== items || !Object.hasOwn(details.rows, id) ? 'Loading…' :
    details.rows[id] ? select(details.rows[id]) : 'Unavailable';
}

export function Accounts({ role, feedback, recordId, onDeepClose }) {
  const { profile } = useSession();
  const customer = role === 'CUSTOMER', driver = role === 'DRIVER';
  const title = customer ? 'Customers' : driver ? 'Drivers' : 'Admin accounts';
  const noun = customer ? 'Customer' : driver ? 'Driver' : 'Admin';
  const listing = useListing();
  const [filter, setFilter] = useState('');
  const [view, setView] = useState(recordId || null);
  const [action, setAction] = useState(null);
  const [created, setCreated] = useState(null);
  const resource = useResource(endpoints, {
    role, search: listing.query, page: listing.page, size: listing.size,
    [customer ? 'verificationStatus' : 'status']: filter,
  });
  const detail = usePageDetails(resource.data?.items, customer || driver);
  const columns = [
    { label: 'Name', render: (row) => <button className="link" onClick={() => setView(row.id)}>{row.fullName}</button> },
    { label: 'Email', render: (row) => row.email },
    { label: 'Phone', render: (row) => row.phone || '—' },
    ...(customer ? [
      { label: 'Type', render: (row) => detail(row.id, ({ customer }) => statusLabel(customer?.type)) },
      { label: 'Verification', render: (row) => detail(row.id, ({ customer }) => status(customer?.verificationStatus)) },
    ] : [
      { label: 'Account status', render: (row) => status(row.status) },
      ...(driver ? [{ label: 'Licence expiry', render: (row) => detail(row.id, ({ driver }) => driver?.licenceExpiryDate || '—') }] : []),
    ]),
    { label: 'Registered', render: (row) => dateTime(row.createdAt) },
    { label: 'Actions', render: (row) => <Button size="small" variant="ghost" aria-label={'View ' + row.fullName} onClick={() => setView(row.id)}>View</Button> },
  ];
  const save = (message) => {
    resource.reload();
    feedback(message);
  };

  return <>
    <ManagementList title={title} listing={listing} resource={resource} columns={columns} empty={'No ' + title.toLowerCase() + ' found'}
      action={!customer && (driver || profile.role === 'SUPER_ADMIN') && <Button icon={LuPlus} onClick={() => setAction({ type: 'create' })}>Create {noun} Account</Button>}
      filters={<><Select label={customer ? 'Verification status' : 'Account status'} value={filter}
        options={([['', 'All statuses'], ...(customer ? ['PENDING','VERIFIED','REJECTED'] : ['ACTIVE','INACTIVE']).map(v => [v,statusLabel(v)])])}
        onChange={(e) => { setFilter(e.target.value); listing.setPage(0); }} />
        <Button variant="ghost" onClick={() => { listing.reset(); setFilter(''); }}>Reset filters</Button></>} />
    {view && !action && <RecordDetails path={endpoints + '/' + view} title={noun + ' details'} onClose={() => {
      setView(null);
      if (view === recordId) onDeepClose?.();
    }}>
      {(data) => {
        if (data.account.role !== role) return <p>This account does not belong to this section.</p>;
        const pending = data.customer?.verificationStatus === 'PENDING';
        return <>
          <AccountFacts data={data} />
          {driver && <div className="row">
            <Button variant="ghost" onClick={() => setAction({ type: 'image', label: 'IC image', code: 'IC' })}>Preview IC image</Button>
            <Button variant="ghost" onClick={() => setAction({ type: 'image', label: 'Licence image', code: 'LICENCE' })}>Preview licence image</Button>
          </div>}
          <div className="row">
            <Button variant="ghost" onClick={() => setAction({ type: 'edit', data })}>Update {noun}</Button>
            {pending && <><Button variant="danger-outline" onClick={() => setAction({ type: 'reject' })}>Reject account</Button>
              <Button onClick={() => setAction({ type: 'verify' })}>Verify account</Button></>}
          </div>
        </>;
      }}
    </RecordDetails>}
    {action?.type === 'image' && <ProtectedImage path={endpoints + '/' + view + '/documents/' + action.code} title={action.label} onClose={() => setAction(null)} />}
    {['create','edit'].includes(action?.type) && (role !== 'ADMIN' || profile.role === 'SUPER_ADMIN') &&
      <AccountForm role={role} data={action.data} onClose={() => setAction(null)} onSaved={(result) => {
        save(action.data ? noun + ' account updated.' : noun + ' account created.');
        if (driver && !action.data) setCreated(result);
        setAction(null);
      }} />}
    {['verify','reject'].includes(action?.type) && <Verification id={view} reject={action.type === 'reject'}
      onClose={() => setAction(null)}
      onSaved={() => { save(action.type === 'reject' ? 'Customer rejected.' : 'Customer verified.'); setAction(null); }}
      onConflict={resource.reload} />}
    {created && !action && <Modal title="Driver account created" onClose={() => setCreated(null)} footer={<>
      <Button variant="ghost" onClick={() => setCreated(null)}>Done</Button>
      <Button onClick={() => setAction({ type: 'registerVehicle' })}>Register Vehicle</Button>
    </>}><p>{created.fullName} can be linked to a vehicle now or later.</p></Modal>}
    {created && action?.type === 'registerVehicle' && <VehicleForm initialDriver={created}
      onClose={() => setAction(null)} onSaved={() => { feedback('Vehicle created and linked.'); setCreated(null); setAction(null); }} />}
  </>;
}

function AccountFacts({ data: { account, customer, driver } }) {
  return <Facts items={[
    ['Full name', account.fullName], ['Email', account.email], ['Phone', account.phone], ['Role', statusLabel(account.role)],
    ['Account status', status(account.status)], ['Registered', dateTime(account.createdAt)],
    ...(customer ? [['Customer type', statusLabel(customer.type)], ['Verification', status(customer.verificationStatus)],
      ...(customer.type === 'CORPORATE' ? supportedFields.map(([key, label]) => [label, customer[key]]) : []),
      ...(customer.verificationStatus === 'REJECTED' ? [['Rejection reason', customer.rejectionReason]] : [])] : []),
    ...(driver ? [['Licence number', driver.licenceNumber], ['Licence expiry', driver.licenceExpiryDate]] : []),
  ]} />;
}

function AccountForm({ role, data, onSaved, onClose }) {
  const { api, profile } = useSession();
  const driver = role === 'DRIVER';
  const corporate = data?.customer?.type === 'CORPORATE';
  const [values, setValues] = useState({ ...data?.account, ...data?.driver, ...data?.customer });
  const [ic, setIc] = useState(null);
  const [licence, setLicence] = useState(null);
  const set = (key) => (e) => setValues((old) => ({ ...old, [key]: e.target.value }));
  const input = (key, label, props = {}) => <Input key={key} label={label} value={values[key] || ''} onChange={set(key)} {...props} />;
  const password = values.password || '';
  const passwordError = password && (password.length < 12 || new TextEncoder().encode(password).length > 72)
    ? 'Use at least 12 characters and no more than 72 UTF-8 bytes.' : '';
  const mismatch = values.confirm && values.confirm !== password ? 'Passwords must match.' : '';

  async function submit() {
    const fullName = values.fullName?.trim();
    if (!fullName) throw Error('Enter a full name.');
    const contact = { fullName, phone: values.phone?.trim() || '' };
    const licenceDetails = { licenceNumber: values.licenceNumber?.trim(), licenceExpiryDate: values.licenceExpiryDate };
    if (driver && !licenceDetails.licenceNumber) throw Error('Enter the licence number.');
    if (role === 'ADMIN' && profile.role !== 'SUPER_ADMIN') throw Error('Super Admin access required.');
    if (!data) {
      if (passwordError || mismatch || password.includes('\0')) throw Error(passwordError || mismatch || 'Enter a valid password.');
      if (driver && (!ic || !licence || !values.icNumber?.trim())) throw Error('Provide an IC number and both images.');
      const account = { identity: { ...contact, email: values.email.trim(), password }, role };
      if (driver) account.driver = { ...licenceDetails, icNumber: values.icNumber.trim() };
      return api(endpoints, { method: 'POST', body: driver ? multipart('account', account, { icImage: ic, licenceImage: licence }) : account });
    }
    const update = { ...contact };
    if (corporate) {
      update.customer = Object.fromEntries(supportedFields.map(([key]) => [key, values[key]?.trim() || '']));
      if (!update.customer.companyName || !update.customer.companyAddress || !update.customer.contactPerson) {
        throw Error('Provide the company name, address and contact person.');
      }
    }
    if (driver) update.driver = licenceDetails;
    return api(endpoints + '/' + data.account.id, { method: 'PATCH', body: licence ? multipart('account', update, { licenceImage: licence }) : update });
  }

  const name = statusLabel(role);
  return <ActionModal title={(data ? 'Update ' : 'Create ') + name + ' Account'} label={data ? 'Save changes' : 'Create Account'}
    onClose={onClose} onSubmit={submit} onSuccess={onSaved}>
    {input('fullName', 'Full name', { required: true })}
    {input('email', 'Email address', { type: 'email', required: true, maxLength: 255, readOnly: Boolean(data) })}
    {input('phone', 'Phone number', { type: 'tel', maxLength: 30 })}
    {data && <Input label="Account status" value={statusLabel(data.account.status)} readOnly />}
    {data && <Input label="Role" value={statusLabel(data.account.role)} readOnly />}
    {data?.customer && <><Input label="Customer type" value={statusLabel(data.customer.type)} readOnly />
      <Input label="Verification status" value={statusLabel(data.customer.verificationStatus)} readOnly /></>}
    {!data && <>
      {input('password', 'Password', { type: 'password', required: true, minLength: 12, maxLength: 72, error: passwordError, autoComplete: 'new-password' })}
      {input('confirm', 'Confirm password', { type: 'password', required: true, error: mismatch, autoComplete: 'new-password' })}
    </>}
    {corporate && supportedFields.map(([key, label]) => input(key, label, { required: key !== 'companyRegNo' }))}
    {driver && <>
      {!data && input('icNumber', 'IC number', { required: true, maxLength: 30 })}
      {input('licenceNumber', 'Licence number', { required: true })}
      {input('licenceExpiryDate', 'Licence expiry date', { required: true, type: 'date' })}
      {!data && <ImageField label="IC image" required file={ic} onChange={setIc} />}
      <ImageField label={data ? 'Replacement licence image' : 'Licence image'} required={!data} file={licence} onChange={setLicence} />
    </>}
  </ActionModal>;
}

function Verification({ id, reject, onSaved, onClose, onConflict }) {
  const { api } = useSession();
  const [reason, setReason] = useState('');
  return <ActionModal title={reject ? 'Reject customer account?' : 'Verify customer account?'}
    label={reject ? 'Reject account' : 'Verify account'} wide={false} onClose={onClose} onSuccess={onSaved}
    onConflict={onConflict} onSubmit={() => {
      if (reject && !reason.trim()) throw Error('Enter a rejection reason.');
      return api(endpoints + '/' + id + '/verification', { method: 'POST', body: reject ? { decision: 'REJECTED', reason: reason.trim() } : { decision: 'VERIFIED' } });
    }}>
    {reject ? <label className="field full">Rejection reason<textarea required rows={4} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      : <p className="full">Confirm that this pending customer account has been reviewed and can be verified.</p>}
  </ActionModal>;
}
