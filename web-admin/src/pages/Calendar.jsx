import React, { useState } from 'react';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import { Button, Card, Empty, Modal, statusLabel } from '../components/ui';
import { BookingTotals, Resource, bookingStatuses } from '../components/Operations';
import { useResource } from '../hooks/useResource';
import { malaysiaDate } from '../utils/format';
import { BookingDialog } from './Bookings';

const parse = (value) => new Date(value + 'T00:00:00Z');
const key = (value) => value.toISOString().slice(0, 10);
const shifted = (date, days) => new Date(date.getTime() + days * 86400000);
const monthStart = (date, offset = 0) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
const weekStart = (date) => shifted(date, -date.getUTCDay());
const period = new Intl.DateTimeFormat('en-MY', { month:'long',year:'numeric',timeZone:'UTC' });
const dayLabel = new Intl.DateTimeFormat('en-MY', { dateStyle:'medium',timeZone:'UTC' });
const time = new Intl.DateTimeFormat('en-MY', { hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur' });
const weekday = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

export function Calendar({ feedback }) {
  const [mode, setMode] = useState('month');
  const today = malaysiaDate();
  const [cursor, setCursor] = useState(today);
  const [bookingId, setBookingId] = useState(null);
  const [selectedDay, setSelectedDay] = useState(null);
  const [revision, setRevision] = useState(0);
  const focus = parse(cursor);
  const month = monthStart(focus);
  const first = mode === 'month' ? weekStart(month) : weekStart(focus);
  const days = mode === 'month' ? Math.ceil((month.getUTCDay() + shifted(monthStart(focus, 1), -1).getUTCDate()) / 7) * 7 : 7;
  const last = shifted(first, days - 1);
  const data = useResource('/bookings', { from: key(first), to: key(last) }, { all: true, revision });
  const move = (dir) => setCursor(key(mode === 'month' ? monthStart(focus, dir) : shifted(focus, dir * 7)));

  return <>
    <BookingTotals revision={revision} />
    <Card flush>
      <div className="cal-bar">
        <div className="row">
          <Button icon={LuChevronLeft} aria-label="Previous period" variant="ghost" onClick={() => move(-1)} />
          <Button variant="ghost" onClick={() => setCursor(today)}>Today</Button>
          <Button icon={LuChevronRight} aria-label="Next period" variant="ghost" onClick={() => move(1)} />
        </div>
        <h2>{mode === 'month' ? period.format(focus) : dayLabel.format(first) + ' – ' + dayLabel.format(last)}</h2>
        <div className="row calendar-modes" aria-label="Calendar view">
          {['month','week'].map((value) => <Button key={value} variant={mode === value ? 'primary' : 'ghost'}
            aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'month' ? 'Month' : 'Week'}</Button>)}
        </div>
      </div>
      <ul className="legend calendar-legend">{bookingStatuses.map((s) => <li key={s}><i className={'fill-' + s} />{statusLabel(s)}</li>)}</ul>
      <Resource resource={data}>{(bookings) => {
        const groups = new Map();
        for (const booking of bookings) {
          const day = malaysiaDate(new Date(booking.pickupAt));
          if (!groups.has(day)) groups.set(day, []);
          groups.get(day).push(booking);
        }
        for (const items of groups.values()) items.sort((a, b) => Date.parse(a.pickupAt) - Date.parse(b.pickupAt));
        const event = (b) => <button type="button" key={b.id} className={'event ev-' + b.status} onClick={() => {
          setSelectedDay(null);
          setBookingId(b.id);
        }}><span><b>{time.format(new Date(b.pickupAt))}</b> {b.reference}</span>
          <small>{b.customer?.fullName || b.pickup?.address}</small><small>{statusLabel(b.status)}</small></button>;
        return <>
          {!bookings.length && <Empty title="No bookings for this period" />}
          <div className="cal-scroll" tabIndex={0} aria-label="Booking calendar grid"><div className={'calendar ' + mode} aria-label={mode + ' view'}>
            {weekday.map((name) => <div className="dow" key={name}>{name}</div>)}
            {Array.from({ length: days }, (_, i) => {
              const day = shifted(first, i), id = key(day), events = groups.get(id) || [];
              return <section key={id} className={'cell' + (id === today ? ' today' : '') + (mode === 'month' && day.getUTCMonth() !== focus.getUTCMonth() ? ' other' : '')}
                aria-label={dayLabel.format(day)}>
                <div className="cell-head"><time dateTime={id}>{day.getUTCDate()}</time>{events.length > 0 && <em>{events.length} {events.length === 1 ? 'booking' : 'bookings'}</em>}</div>
                {(mode === 'month' ? events.slice(0, 3) : events).map(event)}
                {mode === 'month' && events.length > 3 && <button type="button" className="more" onClick={() => setSelectedDay(id)}>+{events.length - 3} more</button>}
              </section>;
            })}
          </div></div>
          {selectedDay && <Modal title={dayLabel.format(parse(selectedDay))} onClose={() => setSelectedDay(null)}>
            {(groups.get(selectedDay) || []).map(event)}
          </Modal>}
        </>;
      }}</Resource>
    </Card>
    {bookingId && <BookingDialog id={bookingId} onClose={() => setBookingId(null)} onChange={() => setRevision((v) => v + 1)} feedback={feedback} />}
  </>;
}
