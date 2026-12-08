import React, { useEffect, useId, useRef, useState } from 'react';
import { useSession } from '../auth/session';
import { useResource } from '../hooks/useResource';
import { Button, Card, DataTable, DocumentPreview, ErrorState, Feedback, Loading, Modal, Pagination, Search } from './ui';

export function useListing() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  useEffect(() => {
    const next = search.trim();
    if (next === query) return;
    const timer = setTimeout(() => { setQuery(next); setPage(0); }, 250);
    return () => clearTimeout(timer);
  }, [search, query]);
  return { search, setSearch, query, page, setPage, size, setSize, reset: () => {
    setSearch(''); setQuery(''); setPage(0);
  } };
}

export function ManagementList({ title, action, filters, listing, resource, columns, empty, searchLabel }) {
  return <Card title={title} action={action} flush>
    <div className="filters management-filters">
      <Search label={searchLabel || 'Search ' + title.toLowerCase()} placeholder={searchLabel || 'Search…'} value={listing.search} onChange={(e) => listing.setSearch(e.target.value)} />
      {filters}
    </div>
    {resource.loading ? <Loading /> : resource.error ? <ErrorState error={resource.error} retry={resource.reload} /> :
      <>
        <DataTable columns={columns} items={resource.data.items} empty={empty} />
        <Pagination {...resource.data} onPage={listing.setPage} onSize={(size) => { listing.setSize(size); listing.setPage(0); }} />
      </>}
  </Card>;
}

export function Facts({ items }) {
  return <dl className="facts">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>;
}

export function ImageField({ label, required, file, onChange }) {
  const id = useId();
  const [error, setError] = useState('');
  const selection = useRef(0);
  return <div className="field full">
    <label htmlFor={id}>{label}</label>
    <div className="docfield"><input id={id} type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" required={required}
      onChange={async (e) => {
        const input = e.currentTarget;
        const selected = input.files?.[0];
        const revision = ++selection.current;
        onChange(null);
        setError('');
        input.setCustomValidity(selected ? 'Checking image format…' : '');
        if (!selected) return;

        let type;
        try {
          const bytes = new Uint8Array(await selected.slice(0, 8).arrayBuffer());
          const png = [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
          const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
          if (png && /\.png$/i.test(selected.name)) type = 'image/png';
          if (jpeg && /\.jpe?g$/i.test(selected.name)) type = 'image/jpeg';
        } catch {
          // An unreadable file cannot be submitted.
        }
        if (revision !== selection.current) return;
        const invalid = type ? '' : 'Choose a readable JPEG or PNG. Renaming another format does not convert it.';
        input.setCustomValidity(invalid);
        setError(invalid);
        if (type) onChange(new File([selected], selected.name, { type, lastModified: selected.lastModified }));
      }} /></div>
    {error ? <p className="err" role="alert">{error}</p> : file ? <DocumentPreview blob={file} name={file.name} /> :
      <p className="hint">JPEG or PNG. The server checks image contents and upload limits.</p>}
  </div>;
}
export function ProtectedImage({ path, title, onClose }) {
  const { api } = useSession();
  const [state, setState] = useState({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api(path, { binary: true, signal: controller.signal }).then(
      (blob) => { if (!controller.signal.aborted) setState({ blob }); },
      (error) => { if (!controller.signal.aborted) setState({ error }); },
    );
    return () => controller.abort();
  }, [api, path, attempt]);
  return <Modal wide title={title} onClose={onClose}>
    {state.error ? <ErrorState error={state.error} retry={() => { setState({}); retry(attempt + 1); }} /> :
      state.blob ? <DocumentPreview blob={state.blob} name={title + (state.blob.type === 'image/png' ? '.png' : '.jpg')} /> : <Loading />}
  </Modal>;
}
export function multipart(name, metadata, files) {
  const form = new FormData();
  form.append(name, new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  for (const [key, file] of Object.entries(files)) if (file) form.append(key, file);
  return form;
}
export function ActionModal({ title, label, onClose, onSubmit, onSuccess, onConflict, wide = true, submitDisabled = false, children }) {
  const formId = useId();
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const close = () => { if (!sending.current) onClose(); };
  return <Modal wide={wide} title={title} onClose={close} footer={<>
    <Button variant="ghost" disabled={busy} onClick={close}>Cancel</Button>
    <Button type="submit" form={formId} disabled={busy || conflict || submitDisabled}>{busy ? 'Saving…' : label}</Button>
  </>}>
    <form id={formId} className="form-grid management-form" onSubmit={async (e) => {
      e.preventDefault();
      if (sending.current || conflict || submitDisabled) return;
      sending.current = true;
      setBusy(true);
      setError('');
      try { onSuccess(await onSubmit()); }
      catch (failure) {
        setError(failure.message);
        if (failure.status === 409 && onConflict) {
          setConflict(true);
          onConflict();
        }
      } finally { sending.current = false; setBusy(false); }
    }}>
      {children}
      {error && <div className="full"><Feedback error>{error}{conflict && ' Close this dialog to review the latest record.'}</Feedback></div>}
    </form>
  </Modal>;
}
export function RecordDetails({ path, title, onClose, children }) {
  const data = useResource(path);
  return <Modal wide title={title} onClose={onClose} footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
    {data.loading ? <Loading /> : data.error ? <ErrorState error={data.error} retry={data.reload} /> : children(data.data)}
  </Modal>;
}
