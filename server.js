const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const app = express();
// Wichtig: Port vom Server übernehmen, sonst 3001 für lokal
const PORT = process.env.PORT || 3001;
const DATA_FILE = path.join(__dirname, 'data.json');

function readData() {
  try {
    const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!data.emails) data.emails = [];
    if (!data.drafts) data.drafts = [];
    return data;
  } catch (e) {
    return { emails: [], drafts: [] };
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function classify(text) {
  const lower = (text || '').toLowerCase();
  if (lower.includes('notfall') || lower.includes('dringend')) {
    return { category: 'Reklamation/Notfall', score: 85 };
  }
  if (lower.includes('rechnung') || lower.includes('mahnung')) {
    return { category: 'Rechnung/Beleg', score: 75 };
  }
  if (lower.includes('angebot')) {
    return { category: 'Angebot', score: 60 };
  }
  if (lower.includes('auftrag') || lower.includes('bestellung')) {
    return { category: 'Auftrag/Anfrage', score: 55 };
  }
  return { category: 'Sonstiges', score: 30 };
}

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/emails', (req, res) => {
  const db = readData();
  const sorted = [...db.emails].sort((a, b) => b.score - a.score);
  res.json(sorted);
});

app.post('/api/emails', (req, res) => {
  const { subject, from, body } = req.body;
  if (!subject || !from || !body) {
    return res.status(400).json({ error: 'subject, from und body erforderlich' });
  }
  const db = readData();
  const { category, score } = classify(subject + ' ' + body);
  const email = {
    id: Date.now().toString(),
    subject,
    from,
    body,
    category,
    score,
    received_at: new Date().toISOString(),
    status: 'neu'
  };
  db.emails.push(email);
  writeData(db);
  res.json(email);
});

app.get('/api/drafts/:emailId', (req, res) => {
  const db = readData();
  const draft = db.drafts.find(d => d.emailId === req.params.emailId);
  res.json(draft || null);
});

app.post('/api/drafts', (req, res) => {
  const { emailId, body } = req.body;
  if (!emailId || !body) {
    return res.status(400).json({ error: 'emailId und body erforderlich' });
  }
  const db = readData();
  const existing = db.drafts.find(d => d.emailId === emailId);
  if (existing) {
    existing.body = body;
    existing.updated_at = new Date().toISOString();
  } else {
    const draft = {
      id: Date.now().toString(),
      emailId,
      body,
      status: 'pending',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.drafts.push(draft);
  }
  writeData(db);
  res.json({ ok: true });
});

app.listen(PORT, () => console.log('Server läuft auf Port ' + PORT));
