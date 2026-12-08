import React from 'react';
import { createRoot } from 'react-dom/client';
import { MobileApp } from './app.jsx';
const q = new URLSearchParams(location.search);
const session = q.get('as') ? { role: q.get('as').startsWith('d') ? 'DRIVER' : 'CUSTOMER', id: q.get('as') } : null;
createRoot(document.getElementById('root')).render(<div className="m-frame"><MobileApp session={session} start={q.get('screen') || undefined} /></div>);
