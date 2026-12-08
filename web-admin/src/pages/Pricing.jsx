import React, { useState } from 'react';
import { useSession } from '../auth/session';
import { Button, Card, DataTable, ErrorState, Feedback, Input, Loading } from '../components/ui';
import { ActionModal, Facts } from '../components/Management';
import { useResource } from '../hooks/useResource';

const endpoint = '/vehicle-categories';
const currency = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' });
const money = (rate) => rate == null ? '—' : currency.format(rate);
const valid = (rate) => /^\d{1,10}(?:\.\d{1,2})?$/.test(rate) && Number(rate) >= 0.01;

export function Pricing({ feedback }) {
  const resource = useResource(endpoint);
  const [selected, setSelected] = useState(null);
  const columns = [
    { label: 'Vehicle category', render: (entry) => <strong>{entry.name}</strong> },
    { label: 'Max passengers', render: (entry) => entry.maxPassengers },
    { label: 'Rate per km', render: (entry) => money(entry.ratePerKm) },
    { label: 'Extra hourly rate', render: (entry) => money(entry.extraHourRate) },
    { label: 'Extra minute rate', render: (entry) => money(entry.extraMinuteRate) },
    { label: 'Status', render: (entry) => entry.ratePerKm == null ? <span className="badge amber">Unconfigured</span> : <span className="badge green">Configured</span> },
    { label: 'Actions', render: (entry) => <Button variant="ghost" size="small" onClick={() => setSelected(entry)}>{entry.ratePerKm == null ? 'Configure Rate' : 'Edit Rate'}</Button> },
  ];
  return <>
    <Card title="Rate per kilometre" flush>{resource.loading ? <Loading /> : resource.error ?
      <ErrorState error={resource.error} retry={resource.reload} /> :
      <DataTable columns={columns} items={resource.data} empty="No vehicle categories found" />}</Card>
    <Feedback>Estimated fare uses road distance and the category rate with no minimum fare. Extra time is prorated by minute. Actual toll and parking are confirmed after the trip. Existing booking fare snapshots stay fixed.</Feedback>
    {selected && <EditRate category={selected} onClose={() => setSelected(null)} onSaved={(saved) => {
      resource.replace(resource.data.map((category) => category.id === saved.id ? saved : category));
      feedback('Category rate updated.');
      setSelected(null);
    }} />}
  </>;
}

function EditRate({ category, onSaved, onClose }) {
  const { api } = useSession();
  const [rate, setRate] = useState(String(category.ratePerKm ?? ''));
  const [review, setReview] = useState(false);
  const error = rate && !valid(rate) ? 'Enter at least RM0.01 with up to ten integer and two decimal digits.' : '';
  return review ? <ActionModal key="review" title="Confirm category rate" label="Confirm update" wide={false}
    onClose={() => setReview(false)} onSuccess={onSaved}
    onSubmit={() => api(endpoint + '/' + category.id + '/pricing', { method: 'PUT', body: { ratePerKm: Number(rate) } })}>
    <div className="full"><Facts items={[[category.name, money(Number(rate)) + ' per km']]} /></div>
  </ActionModal> : <ActionModal key="edit" title={category.ratePerKm == null ? 'Configure category rate' : 'Edit category rate'}
    label="Review rate" wide={false} onClose={onClose} onSuccess={() => setReview(true)} onSubmit={() => {
      if (!valid(rate)) throw Error('Enter a valid rate of at least RM0.01.');
    }}>
    <div className="full"><Input label={category.name + ' (RM per km)'} inputMode="decimal" required value={rate}
      error={error} onChange={(e) => setRate(e.target.value)} /></div>
  </ActionModal>;
}
