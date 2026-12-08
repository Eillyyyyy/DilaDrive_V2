import React, { useEffect, useId, useRef, useState } from 'react';
import { LuInbox, LuSearch, LuTriangleAlert, LuUpload, LuFileText, LuX } from 'react-icons/lu';

export function Button({ variant = 'primary', icon: Icon, size, className = '', children, ...props }) {
  return <button type="button" className={['btn', variant, size, className].filter(Boolean).join(' ')} {...props}>{Icon && <Icon aria-hidden />}{children}</button>;
}
export function Field({ label, error, children }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children({
    id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? id + '-error' : undefined,
  })}{error && <p className="err" id={id + '-error'}>{error}</p>}</div>;
}
export const Input = ({ label, error, ...props }) => <Field label={label} error={error}>{(field) => <input {...field} {...props} />}</Field>;
export const Select = ({ label, options, error, ...props }) => <Field label={label} error={error}>{(field) => <select {...field} {...props}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>}</Field>;
export const Search = ({ label = 'Search', ...props }) => <label className="search"><LuSearch aria-hidden /><input type="search" aria-label={label} {...props} /></label>;

const tones = { ACTIVE: 'green', COMPLETED: 'green', VERIFIED: 'green', APPROVED: 'green', PENDING: 'amber', DRAFT: 'amber', ASSIGNED: 'blue', IN_PROGRESS: 'blue', ISSUED: 'blue', REJECTED: 'red' };
export const statusLabel = (value) => (value || '').toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
export const StatusBadge = ({ value }) => <span className={'badge ' + (tones[value] || 'grey')}>{statusLabel(value)}</span>;
export const Card = ({ title, action, flush, children }) => <section className="card">{title && <header><h2>{title}</h2>{action}</header>}<div className={flush ? 'flush' : 'body'}>{children}</div></section>;
export const Loading = ({ label = 'Loading' }) => <div className="skeletons" role="status" aria-label={label}><div className="sk short" /><div className="sk tall" /></div>;
export const Empty = ({ title, children }) => <div className="state"><LuInbox aria-hidden /><strong>{title}</strong>{children && <p>{children}</p>}</div>;
export const ErrorState = ({ error, retry }) => <div className="state" role="alert"><LuTriangleAlert aria-hidden /><strong>Unable to load data</strong><p>{error.message}</p>{retry && <Button variant="ghost" onClick={retry}>Try again</Button>}</div>;
export const Feedback = ({ children, error = false }) => <div className={'notice ' + (error ? 'red' : 'info')} role={error ? 'alert' : 'status'}>{children}</div>;
export function DataTable({ columns, items, empty = 'No records found' }) {
  if (!items.length) return <Empty title={empty} />;
  return <div className="table-wrap"><table><thead><tr>{columns.map(({ label }) => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{items.map((item) => <tr key={item.id}>{columns.map(({ label, render }) => <td key={label}>{render(item)}</td>)}</tr>)}</tbody></table></div>;
}
export function Pagination({ page, size, total, onPage, onSize }) {
  const pages = Math.max(1, Math.ceil(total / size));
  return <nav className="pagination" aria-label="Pagination"><span>{total} records</span>
    <Select label="Page size" value={size} onChange={(e) => onSize(Number(e.target.value))} options={[10,20,50,100].map(n => [n,n])} />
    <Button variant="ghost" size="small" disabled={page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
    <span>Page {page + 1} of {pages}</span>
    <Button variant="ghost" size="small" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)}>Next</Button>
  </nav>;
}

export function Modal({ title, children, footer, onClose, wide }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className={'modal ' + (wide ? 'wide' : '')} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => {
    if (e.target !== e.currentTarget) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose();
  }}><header><h2 id={id}>{title}</h2><button className="icon-btn" aria-label="Close" onClick={onClose}><LuX /></button></header>
    <div className="content">{children}</div>{footer && <footer>{footer}</footer>}</dialog>;
}
export const Confirm = ({ title, label, children, onClose, onConfirm }) => <Modal title={title} onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={onConfirm}>{label}</Button></>}>{children}</Modal>;

export function FileUpload({ label, accept, file, onSelect, error }) {
  return <Field label={label} error={error}>{(props) => <div className="docfield">
    <LuUpload aria-hidden /><input type="file" accept={accept} {...props} onChange={(e) => onSelect(e.target.files[0] || null)} />
    {file && <span>{file.name}</span>}
  </div>}</Field>;
}

export function DocumentPreview({ blob, name = 'document' }) {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    setPreview({ blob, url });
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  if (!blob || preview?.blob !== blob) return <Empty title="No document selected" />;
  const url = preview.url;
  return <div className="stack">
    {/^image\/(png|jpeg|webp|gif)$/.test(blob.type) && <img className="document-image" src={url} alt={name} />}
    <a className="link" href={url} download={name}><LuFileText aria-hidden /> Download {name}</a>
  </div>;
}
