// ...existing code...
// (Déplace cette route après l'initialisation de app et des middlewares)


import express from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Initialisation de la base de données
const db = new Database('./database.sqlite');

// Table projects
db.prepare(`CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  department TEXT,
  projectManager TEXT,
  type TEXT,
  milestone TEXT,
  status TEXT,
  plannedStartDate TEXT,
  plannedEndDate TEXT,
  actualStartDate TEXT,
  actualEndDate TEXT,
  createdAt TEXT,
  updatedAt TEXT
)`).run();

// Table tasks
db.prepare(`CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId INTEGER,
  name TEXT,
  description TEXT,
  phase TEXT,
  progress INTEGER,
  dueDate TEXT,
  actualStartDate TEXT,
  actualEndDate TEXT,
  assignee TEXT,
  FOREIGN KEY(projectId) REFERENCES projects(id)
)`).run();

// Table evolutions
db.prepare(`CREATE TABLE IF NOT EXISTS evolutions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId INTEGER,
  description TEXT,
  impact TEXT,
  dateAdded TEXT,
  impactOnSchedule INTEGER,
  FOREIGN KEY(projectId) REFERENCES projects(id)
)`).run();

// Table risks
db.prepare(`CREATE TABLE IF NOT EXISTS risks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId INTEGER,
  description TEXT,
  severity TEXT,
  probability TEXT,
  mitigation TEXT,
  status TEXT,
  dateIdentified TEXT,
  FOREIGN KEY(projectId) REFERENCES projects(id)
)`).run();

// Table slippages (glissements)
db.prepare(`CREATE TABLE IF NOT EXISTS slippages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId INTEGER,
  previousEndDate TEXT,
  newEndDate TEXT,
  days INTEGER,
  reason TEXT,
  dateRecorded TEXT,
  FOREIGN KEY(projectId) REFERENCES projects(id)
)`).run();

// Table progress_history pour stocker l'avancement réel dans le temps
db.prepare(`CREATE TABLE IF NOT EXISTS progress_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  projectId INTEGER,
  date TEXT,
  progress INTEGER,
  note TEXT,
  FOREIGN KEY(projectId) REFERENCES projects(id)
)`).run();

// --- Projects CRUD ---
app.post('/projects', (req, res) => {
  const {
    name,
    description,
    department,
    projectManager,
    type,
    milestone,
    status,
    plannedStartDate,
    plannedEndDate,
    actualStartDate,
    actualEndDate
  } = req.body;
  const createdAt = new Date().toISOString();
  const updatedAt = createdAt;
  const stmt = db.prepare(`INSERT INTO projects (
    name, description, department, projectManager, type, milestone, status,
    plannedStartDate, plannedEndDate, actualStartDate, actualEndDate, createdAt, updatedAt
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const info = stmt.run(
    name,
    description,
    department,
    projectManager,
    type,
    milestone,
    status,
    plannedStartDate,
    plannedEndDate,
    actualStartDate,
    actualEndDate,
    createdAt,
    updatedAt
  );
  res.json({
    id: info.lastInsertRowid,
    name,
    description,
    department,
    projectManager,
    type,
    milestone,
    status,
    plannedStartDate,
    plannedEndDate,
    actualStartDate,
    actualEndDate,
    createdAt,
    updatedAt
  });
});

app.get('/projects', (req, res) => {
  const projects = db.prepare('SELECT * FROM projects').all();
  res.json(projects);
});

app.put('/projects/:id', (req, res) => {
  const id = req.params.id;
  const {
    name,
    description,
    department,
    projectManager,
    type,
    milestone,
    status,
    plannedStartDate,
    plannedEndDate,
    actualStartDate,
    actualEndDate
  } = req.body;
  const updatedAt = new Date().toISOString();
  const stmt = db.prepare(`UPDATE projects SET
    name = ?, description = ?, department = ?, projectManager = ?, type = ?, milestone = ?, status = ?,
    plannedStartDate = ?, plannedEndDate = ?, actualStartDate = ?, actualEndDate = ?, updatedAt = ?
    WHERE id = ?`);
  const info = stmt.run(
    name,
    description,
    department,
    projectManager,
    type,
    milestone,
    status,
    plannedStartDate,
    plannedEndDate,
    actualStartDate,
    actualEndDate,
    updatedAt,
    id
  );
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Projet non trouvé' });
  }
});

app.delete('/projects/:id', (req, res) => {
  const id = req.params.id;
  db.prepare('DELETE FROM tasks WHERE projectId = ?').run(id);
  db.prepare('DELETE FROM evolutions WHERE projectId = ?').run(id);
  db.prepare('DELETE FROM risks WHERE projectId = ?').run(id);
  db.prepare('DELETE FROM slippages WHERE projectId = ?').run(id);
  db.prepare('DELETE FROM progress_history WHERE projectId = ?').run(id);
  const info = db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Projet non trouvé' });
  }
});

// Project details including tasks, evolutions, risks, slippages and progress history
app.get('/projects/:id/details', (req, res) => {
  const id = req.params.id;
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!project) {
    return res.status(404).json({ error: 'Projet non trouvé' });
  }
  const tasks = db.prepare('SELECT * FROM tasks WHERE projectId = ?').all(id);
  const evolutions = db.prepare('SELECT * FROM evolutions WHERE projectId = ?').all(id);
  const risks = db.prepare('SELECT * FROM risks WHERE projectId = ?').all(id);
  const slippages = db.prepare('SELECT * FROM slippages WHERE projectId = ? ORDER BY dateRecorded ASC').all(id);
  const progressHistory = db.prepare('SELECT * FROM progress_history WHERE projectId = ? ORDER BY date ASC').all(id);
  res.json({
    ...project,
    tasks,
    evolutions,
    risks,
    slippages,
    progressHistory
  });
});

// --- Tasks CRUD ---
app.post('/tasks', (req, res) => {
  const { projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee } = req.body;
  const stmt = db.prepare('INSERT INTO tasks (projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const info = stmt.run(projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee);
  res.json({ id: info.lastInsertRowid, projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee });
});

app.get('/tasks', (req, res) => {
  const { projectId } = req.query;
  if (projectId) {
    const rows = db.prepare('SELECT * FROM tasks WHERE projectId = ?').all(projectId);
    res.json(rows);
  } else {
    const rows = db.prepare('SELECT * FROM tasks').all();
    res.json(rows);
  }
});

app.put('/tasks/:id', (req, res) => {
  const id = req.params.id;
  const { name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee } = req.body;
  const stmt = db.prepare('UPDATE tasks SET name = ?, description = ?, phase = ?, progress = ?, dueDate = ?, actualStartDate = ?, actualEndDate = ?, assignee = ? WHERE id = ?');
  const info = stmt.run(name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Tâche non trouvée' });
  }
});

app.delete('/tasks/:id', (req, res) => {
  const id = req.params.id;
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Tâche non trouvée' });
  }
});

// --- Progress history CRUD ---
app.get('/progress', (req, res) => {
  const { projectId } = req.query;
  if (projectId) {
    const rows = db.prepare('SELECT * FROM progress_history WHERE projectId = ? ORDER BY date ASC').all(projectId);
    res.json(rows);
  } else {
    const rows = db.prepare('SELECT * FROM progress_history ORDER BY date ASC').all();
    res.json(rows);
  }
});

app.post('/progress', (req, res) => {
  const { projectId, date, progress, note } = req.body;
  const stmt = db.prepare('INSERT INTO progress_history (projectId, date, progress, note) VALUES (?, ?, ?, ?)');
  const info = stmt.run(projectId, date, progress, note || null);
  res.json({ id: info.lastInsertRowid, projectId, date, progress, note });
});

app.put('/progress/:id', (req, res) => {
  const id = req.params.id;
  const { date, progress, note } = req.body;
  const stmt = db.prepare('UPDATE progress_history SET date = ?, progress = ?, note = ? WHERE id = ?');
  const info = stmt.run(date, progress, note || null, id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: "Point d'avancement non trouvé" });
  }
});

app.delete('/progress/:id', (req, res) => {
  const id = req.params.id;
  const info = db.prepare('DELETE FROM progress_history WHERE id = ?').run(id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: "Point d'avancement non trouvé" });
  }
});

// --- Slippages CRUD ---
app.post('/slippages', (req, res) => {
  const { projectId, previousEndDate, newEndDate, reason } = req.body;
  const days = Math.ceil((new Date(newEndDate) - new Date(previousEndDate)) / (1000 * 60 * 60 * 24));
  const dateRecorded = new Date().toISOString();
  const stmt = db.prepare('INSERT INTO slippages (projectId, previousEndDate, newEndDate, days, reason, dateRecorded) VALUES (?, ?, ?, ?, ?, ?)');
  const info = stmt.run(projectId, previousEndDate, newEndDate, days, reason, dateRecorded);
  res.json({ id: info.lastInsertRowid, projectId, previousEndDate, newEndDate, days, reason, dateRecorded });
});

app.get('/slippages', (req, res) => {
  const { projectId } = req.query;
  if (projectId) {
    const rows = db.prepare('SELECT * FROM slippages WHERE projectId = ? ORDER BY dateRecorded ASC').all(projectId);
    res.json(rows);
  } else {
    const rows = db.prepare('SELECT * FROM slippages ORDER BY dateRecorded ASC').all();
    res.json(rows);
  }
});

app.put('/slippages/:id', (req, res) => {
  const id = req.params.id;
  const { previousEndDate, newEndDate, reason } = req.body;
  const days = Math.ceil((new Date(newEndDate) - new Date(previousEndDate)) / (1000 * 60 * 60 * 24));
  const stmt = db.prepare('UPDATE slippages SET previousEndDate = ?, newEndDate = ?, days = ?, reason = ? WHERE id = ?');
  const info = stmt.run(previousEndDate, newEndDate, days, reason, id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Glissement non trouvé' });
  }
});

app.delete('/slippages/:id', (req, res) => {
  const id = req.params.id;
  const info = db.prepare('DELETE FROM slippages WHERE id = ?').run(id);
  if (info.changes > 0) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Glissement non trouvé' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`);
});
