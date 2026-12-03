import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, 'db.json');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

async function readDb() {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    const initial = { customParts: [], orders: [] };
    await fs.writeFile(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
}

async function writeDb(data) {
  await fs.writeFile(DB_PATH, JSON.stringify(data, null, 2));
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'APEX//MOTION API', timestamp: new Date().toISOString() });
});

app.get('/api/parts', async (_req, res) => {
  const db = await readDb();
  res.json(db.customParts || []);
});

app.post('/api/parts', async (req, res) => {
  const db = await readDb();
  const part = {
    ...req.body,
    id: req.body.id || Date.now(),
    isCustom: true,
    createdAt: new Date().toISOString()
  };
  db.customParts.push(part);
  await writeDb(db);
  res.status(201).json(part);
});

app.delete('/api/parts', async (_req, res) => {
  const db = await readDb();
  db.customParts = [];
  await writeDb(db);
  res.json({ ok: true });
});

app.get('/api/orders', async (_req, res) => {
  const db = await readDb();
  res.json(db.orders || []);
});

app.post('/api/orders', async (req, res) => {
  const db = await readDb();
  const orderCode = 'APX-' + Math.floor(10000 + Math.random() * 90000);
  const order = {
    orderCode,
    ...req.body,
    createdAt: new Date().toISOString()
  };
  db.orders.push(order);
  await writeDb(db);
  res.status(201).json(order);
});

app.delete('/api/orders/:orderCode', async (req, res) => {
  const db = await readDb();
  db.orders = (db.orders || []).filter(o => o.orderCode !== req.params.orderCode);
  await writeDb(db);
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`[APEX//MOTION API] Running on http://localhost:${PORT}`);
});
