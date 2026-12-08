// Generates docs/UseCase_Diagram.drawio and docs/UseCase_Diagram.svg
// Run: node scripts/usecase-diagram.js
const fs = require('fs');
const path = require('path');

const L1 = 400, L2 = 650, M = 900, R2 = 1150, R1 = 1400;
const W = 210, H = 56;
const BOX = { x: 270, y: 40, w: 1260, h: 1800 };

// [id, label, x, y]
const useCases = [
  // Authentication & Account
  ['register', 'Register Account (C)', L1, 100],
  ['login', 'Login', L1, 190],
  ['logout', 'Logout', L1, 270],
  ['mAcc', 'Manage Account', L2, 340],
  ['vAcc', 'View Account (R)', L2, 200],
  ['uAcc', 'Update Account Profile (U)', M, 190],
  ['cStaff', 'Create Driver / Admin Account (C)', M, 270],
  ['upIC', 'Upload IC & Licence', R2, 270],
  ['verAcc', 'Verify Customer Account', R1, 150],
  // Vehicle & Pricing
  ['mVeh', 'Manage Vehicle', R1, 420],
  ['addVeh', 'Add Vehicle (C)', R2, 370],
  ['upRT', 'Upload Road Tax Document', M, 370],
  ['vVeh', 'View Vehicle (R)', R2, 440],
  ['uVeh', 'Update Vehicle (U)', R2, 510],
  ['deVeh', 'Deactivate Vehicle (D)', M, 510],
  ['mPri', 'Manage Pricing', R1, 610],
  ['vPri', 'View Category Pricing (R)', R2, 590],
  ['uPri', 'Update Category Pricing (U)', R2, 660],
  // Booking & Assignment
  ['mBook', 'Manage Booking', L2, 860],
  ['cBook', 'Create Booking (C)', M, 760],
  ['vBook', 'View Booking (R)', M, 830],
  ['uBook', 'Update Booking (U)', M, 900],
  ['xBook', 'Cancel Booking (D)', M, 970],
  ['fare', 'Calculate Fare Estimate', R2, 760],
  ['verify', 'Verify Booking', R1, 860],
  ['assign', 'Assign Driver & Vehicle', R2, 880],
  ['reassign', 'Reassign Driver / Vehicle', R1, 970],
  ['avail', 'Check Resource Availability', R2, 970],
  // Quotation
  ['mQuo', 'Manage Quotation', R1, 1130],
  ['cQuo', 'Create Quotation (C)', R2, 1070],
  ['uQuo', 'Update Draft Quotation (U)', R2, 1160],
  ['issQ', 'Issue Quotation', R2, 1240],
  ['vQuo', 'View Quotation (R)', M, 1115],
  ['respQ', 'Respond to Quotation', L2, 1115],
  // Trip
  ['mTrip', 'Manage Trip', L2, 1400],
  ['vTrip', 'View Trip (R)', M, 1340],
  ['uTrip', 'Update Trip Status (U)', M, 1420],
  ['proof', 'Upload Proof of Service', M, 1500],
  ['confirmCh', 'Confirm Trip Charges', R1, 1380],
  ['previewCh', 'Preview Trip Charges', R2, 1380],
  // Documents & Notification
  ['genInv', 'Generate Invoice', R1, 1580],
  ['genRec', 'Generate Receipt', R1, 1660],
  ['upPO', 'Upload Purchase Order', R1, 1740],
  ['vDoc', 'View Business Document', R2, 1790],
  ['dlPdf', 'Download PDF', M, 1790],
  ['sendN', 'Send Notification', L1, 1600],
  ['vNotif', 'View Notification', L1, 420],
  ['readN', 'Mark Notification as Read', L2, 440],
];

// [id, label, x, y(center of figure)]
const actors = [
  ['guest', 'Guest', 170, 110],
  ['user', 'Registered User', 70, 300],
  ['customer', 'Customer', 170, 1000],
  ['driver', 'Driver', 170, 1400],
  ['firebase', 'Firebase (FCM)', 170, 1610],
  ['admin', 'Admin', 1640, 760],
  ['super', 'Super Admin', 1760, 1060],
  ['geo', 'Geoapify Maps API', 1760, 600],
];

const sections = [
  ['Authentication & Account', 60],
  ['Vehicle & Pricing', 330],
  ['Booking & Assignment', 710],
  ['Quotation', 1030],
  ['Trip', 1300],
  ['Documents & Notification', 1545],
];

// [from, to, kind]  kind: assoc | include | extend | gen
const edges = [
  ['guest', 'register', 'assoc'],
  ['user', 'login', 'assoc'],
  ['user', 'logout', 'assoc'],
  ['user', 'mAcc', 'assoc'],
  ['user', 'vNotif', 'assoc'],
  ['customer', 'user', 'gen'],
  ['driver', 'user', 'gen'],
  ['admin', 'user', 'gen'],
  ['super', 'admin', 'gen'],
  ['customer', 'mBook', 'assoc'],
  ['customer', 'respQ', 'assoc'],
  ['customer', 'vTrip', 'assoc'],
  ['customer', 'vDoc', 'assoc'],
  ['driver', 'mTrip', 'assoc'],
  ['admin', 'verAcc', 'assoc'],
  ['admin', 'mVeh', 'assoc'],
  ['admin', 'mPri', 'assoc'],
  ['admin', 'vBook', 'assoc'],
  ['admin', 'verify', 'assoc'],
  ['admin', 'reassign', 'assoc'],
  ['admin', 'mQuo', 'assoc'],
  ['admin', 'confirmCh', 'assoc'],
  ['admin', 'genInv', 'assoc'],
  ['admin', 'genRec', 'assoc'],
  ['admin', 'upPO', 'assoc'],
  ['admin', 'vDoc', 'assoc'],
  ['geo', 'fare', 'assoc'],
  ['firebase', 'sendN', 'assoc'],
  // CRUD extends to the "Manage" base use case
  ['vAcc', 'mAcc', 'extend'],
  ['uAcc', 'mAcc', 'extend'],
  ['cStaff', 'mAcc', 'extend'],
  ['addVeh', 'mVeh', 'extend'],
  ['vVeh', 'mVeh', 'extend'],
  ['uVeh', 'mVeh', 'extend'],
  ['deVeh', 'uVeh', 'extend'],
  ['vPri', 'mPri', 'extend'],
  ['uPri', 'mPri', 'extend'],
  ['cBook', 'mBook', 'extend'],
  ['vBook', 'mBook', 'extend'],
  ['uBook', 'mBook', 'extend'],
  ['xBook', 'mBook', 'extend'],
  ['cQuo', 'mQuo', 'extend'],
  ['uQuo', 'mQuo', 'extend'],
  ['issQ', 'mQuo', 'extend'],
  ['vQuo', 'mQuo', 'extend'],
  ['vTrip', 'mTrip', 'extend'],
  ['uTrip', 'mTrip', 'extend'],
  ['proof', 'uTrip', 'extend'],
  ['dlPdf', 'vDoc', 'extend'],
  ['readN', 'vNotif', 'extend'],
  // mandatory sub-behaviour
  ['cStaff', 'upIC', 'include'],
  ['addVeh', 'upRT', 'include'],
  ['cBook', 'fare', 'include'],
  ['uBook', 'fare', 'include'],
  ['verify', 'assign', 'include'],
  ['assign', 'avail', 'include'],
  ['reassign', 'avail', 'include'],
  ['respQ', 'vQuo', 'include'],
  ['confirmCh', 'previewCh', 'include'],
  ['uTrip', 'sendN', 'include'],
  ['genInv', 'sendN', 'include'],
  ['genRec', 'sendN', 'include'],
];

const notes = [
  [BOX.x + 20, BOX.y + BOX.h - 10 - 92, 330, 92,
    'Every use case except Register Account <<include>> Login.\n' +
    'Send Notification is also included by Verify Booking,\n' +
    'Issue Quotation and Confirm Trip Charges.\n' +
    'Super Admin alone creates Admin accounts.\n' +
    'No hard deletes: D = Cancel (booking) / Deactivate (vehicle).'],
];

// ---------- geometry ----------
const ucMap = Object.fromEntries(useCases.map(([id, , x, y]) => [id, { x, y, uc: true }]));
const acMap = Object.fromEntries(actors.map(([id, , x, y]) => [id, { x, y, uc: false }]));
const node = id => ucMap[id] || acMap[id];

function clip(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (from.uc) {
    const t = 1 / Math.sqrt((dx / (W / 2)) ** 2 + (dy / (H / 2)) ** 2);
    return { x: from.x + dx * t, y: from.y + dy * t };
  }
  const hw = 22, hh = 36; // actor figure half extents
  const t = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return { x: from.x + dx * t, y: from.y + dy * t };
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- SVG preview ----------
function svg() {
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="1860" height="1880" viewBox="0 0 1860 1880" font-family="Arial, sans-serif">`);
  out.push(`<defs>
<marker id="open" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="10" markerHeight="10" orient="auto"><path d="M0,0 L10,5 L0,10" fill="none" stroke="#333"/></marker>
<marker id="tri" viewBox="0 0 12 12" refX="12" refY="6" markerWidth="14" markerHeight="14" orient="auto"><path d="M0,0 L12,6 L0,12 Z" fill="#fff" stroke="#333"/></marker></defs>`);
  out.push(`<rect width="1860" height="1880" fill="#fff"/>`);
  out.push(`<rect x="${BOX.x}" y="${BOX.y}" width="${BOX.w}" height="${BOX.h}" fill="none" stroke="#333" stroke-width="1.5"/>`);
  out.push(`<text x="${BOX.x + BOX.w / 2}" y="${BOX.y - 12}" text-anchor="middle" font-size="18" font-weight="bold">DilaDrive V2 System</text>`);
  for (const [t, y] of sections) {
    out.push(`<text x="${BOX.x + BOX.w - 10}" y="${y}" text-anchor="end" font-size="13" fill="#888" font-style="italic">${esc(t)}</text>`);
  }
  for (const [a, b, kind] of edges) {
    const A = node(a), B = node(b);
    if (kind === 'gen' && a === 'admin') {
      // route around the top of the system boundary
      const pts = [[A.x, A.y - 40], [A.x, 15], [B.x, 15], [B.x, B.y - 40]];
      out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#333" marker-end="url(#tri)"/>`);
      continue;
    }
    const p = clip(A, B), q = clip(B, A);
    const dash = kind === 'include' || kind === 'extend' ? ' stroke-dasharray="6,4"' : '';
    const mk = kind === 'assoc' ? '' : kind === 'gen' ? ' marker-end="url(#tri)"' : ' marker-end="url(#open)"';
    out.push(`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" stroke="#333"${dash}${mk}/>`);
    if (kind === 'include' || kind === 'extend') {
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      out.push(`<text x="${mx}" y="${my - 3}" text-anchor="middle" font-size="10" fill="#555" paint-order="stroke" stroke="#fff" stroke-width="3">«${kind}»</text>`);
    }
  }
  for (const [id, label, x, y] of useCases) {
    out.push(`<ellipse cx="${x}" cy="${y}" rx="${W / 2}" ry="${H / 2}" fill="#dae8fc" stroke="#6c8ebf"/>`);
    const words = label.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) { if ((cur + ' ' + w).trim().length > 22) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
    lines.push(cur);
    lines.forEach((l, i) => out.push(`<text x="${x}" y="${y + 4 + (i - (lines.length - 1) / 2) * 14}" text-anchor="middle" font-size="12">${esc(l)}</text>`));
  }
  for (const [id, label, x, y] of actors) {
    out.push(`<g stroke="#333" fill="none" stroke-width="1.5"><circle cx="${x}" cy="${y - 24}" r="9" fill="#fff"/><line x1="${x}" y1="${y - 15}" x2="${x}" y2="${y + 10}"/><line x1="${x - 15}" y1="${y - 6}" x2="${x + 15}" y2="${y - 6}"/><line x1="${x}" y1="${y + 10}" x2="${x - 12}" y2="${y + 30}"/><line x1="${x}" y1="${y + 10}" x2="${x + 12}" y2="${y + 30}"/></g>`);
    out.push(`<text x="${x}" y="${y + 46}" text-anchor="middle" font-size="13" font-weight="bold">${esc(label)}</text>`);
  }
  for (const [x, y, w, h, t] of notes) {
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff2cc" stroke="#d6b656"/>`);
    t.split('\n').forEach((l, i) => out.push(`<text x="${x + 8}" y="${y + 18 + i * 16}" font-size="11">${esc(l)}</text>`));
  }
  out.push('</svg>');
  return out.join('\n');
}

// ---------- draw.io ----------
function drawio() {
  const cells = [];
  let n = 0;
  cells.push(`<mxCell id="boundary" value="DilaDrive V2 System" style="rounded=0;whiteSpace=wrap;html=1;fillColor=none;verticalAlign=top;fontStyle=1;fontSize=18;" vertex="1" parent="1"><mxGeometry x="${BOX.x}" y="${BOX.y}" width="${BOX.w}" height="${BOX.h}" as="geometry"/></mxCell>`);
  for (const [t, y] of sections) {
    cells.push(`<mxCell id="sec${n++}" value="${esc(t)}" style="text;html=1;align=right;fontStyle=2;fontColor=#888888;fontSize=13;" vertex="1" parent="1"><mxGeometry x="${BOX.x + BOX.w - 260}" y="${y - 15}" width="250" height="20" as="geometry"/></mxCell>`);
  }
  for (const [id, label, x, y] of useCases) {
    cells.push(`<mxCell id="${id}" value="${esc(label)}" style="ellipse;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;fontSize=12;" vertex="1" parent="1"><mxGeometry x="${x - W / 2}" y="${y - H / 2}" width="${W}" height="${H}" as="geometry"/></mxCell>`);
  }
  for (const [id, label, x, y] of actors) {
    cells.push(`<mxCell id="${id}" value="${esc(label)}" style="shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;fontStyle=1;" vertex="1" parent="1"><mxGeometry x="${x - 15}" y="${y - 33}" width="30" height="63" as="geometry"/></mxCell>`);
  }
  for (const [x, y, w, h, t] of notes) {
    cells.push(`<mxCell id="note${n++}" value="${esc(t.replace(/\n/g, '<br>'))}" style="shape=note;whiteSpace=wrap;html=1;size=14;fillColor=#fff2cc;strokeColor=#d6b656;align=left;spacingLeft=6;fontSize=11;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`);
  }
  const style = {
    assoc: 'endArrow=none;html=1;',
    gen: 'endArrow=block;endFill=0;endSize=12;html=1;',
    include: 'endArrow=open;dashed=1;html=1;fontSize=10;',
    extend: 'endArrow=open;dashed=1;html=1;fontSize=10;',
  };
  for (const [a, b, kind] of edges) {
    const label = kind === 'include' ? '&lt;&lt;include&gt;&gt;' : kind === 'extend' ? '&lt;&lt;extend&gt;&gt;' : '';
    let geo = '<mxGeometry relative="1" as="geometry"/>';
    if (kind === 'gen' && a === 'admin') {
      const A = node(a), B = node(b);
      geo = `<mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="${A.x}" y="15"/><mxPoint x="${B.x}" y="15"/></Array></mxGeometry>`;
    }
    cells.push(`<mxCell id="e${n++}" value="${label}" style="${style[kind]}" edge="1" parent="1" source="${a}" target="${b}">${geo}</mxCell>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net"><diagram name="Use Case Diagram"><mxGraphModel grid="1" page="1" pageWidth="1860" pageHeight="1880"><root><mxCell id="0"/><mxCell id="1" parent="0"/>
${cells.join('\n')}
</root></mxGraphModel></diagram></mxfile>
`;
}

const docs = path.join(__dirname, '..', 'docs');
fs.writeFileSync(path.join(docs, 'UseCase_Diagram.svg'), svg());
fs.writeFileSync(path.join(docs, 'UseCase_Diagram.drawio'), drawio());
console.log('Wrote docs/UseCase_Diagram.svg and docs/UseCase_Diagram.drawio');
