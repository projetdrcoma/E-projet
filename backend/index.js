// ...existing code...
// (Déplace cette route après l'initialisation de app et des middlewares)


import express from 'express';
import cors from 'cors';
import Database from 'better-sqlite3';
import multer from 'multer';
import XLSX from 'xlsx';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// multer for handling file uploads (memory storage)
const upload = multer({ storage: multer.memoryStorage() });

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

// Ensure tasks has autoComputeProgress column (safe add)
try {
  db.prepare('ALTER TABLE tasks ADD COLUMN autoComputeProgress INTEGER DEFAULT 1').run();
} catch (e) {
  // ignore if column exists
}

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

// Helper: upsert project progress for a given date (keep only the latest entry per day)
function upsertProjectProgress(projectId, date, progress, note) {
  try {
    // delete existing for same project + date
    db.prepare('DELETE FROM progress_history WHERE projectId = ? AND date = ?').run(projectId, date);
    db.prepare('INSERT INTO progress_history (projectId, date, progress, note) VALUES (?, ?, ?, ?)').run(projectId, date, progress, note || null);
  } catch (e) {
    console.warn('Failed to upsert project progress', e);
  }
}

// Helper: compute days impact between dueDate and endDate (both ISO strings)
function computeDaysImpactBetween(dueDateStr, endDateStr) {
  if (!dueDateStr || !endDateStr) return 0;
  const dDue = new Date(dueDateStr);
  const dEnd = new Date(endDateStr);
  if (isNaN(dDue.getTime()) || isNaN(dEnd.getTime())) return 0;
  const msPerDay = 1000 * 60 * 60 * 24;
  const diff = Math.ceil((dEnd.getTime() - dDue.getTime()) / msPerDay);
  return Math.max(0, diff);
}

// Helper: compute daysImpact for a task record (use actualEndDate or today if progress==100)
function computeDaysImpactForTask(task) {
  if (!task) return 0;
  const due = task.dueDate;
  let end = task.actualEndDate;
  if (!end && (task.progress == 100 || task.progress === 100)) {
    end = new Date().toISOString();
  }
  return computeDaysImpactBetween(due, end);
}

// Table subtasks
db.prepare(`CREATE TABLE IF NOT EXISTS subtasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taskId INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  isDone INTEGER NOT NULL DEFAULT 0,
  weight REAL DEFAULT 1.0,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT,
  FOREIGN KEY(taskId) REFERENCES tasks(id) ON DELETE CASCADE
)`).run();

// Table task_reminders (historique des relances)
db.prepare(`CREATE TABLE IF NOT EXISTS task_reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taskId INTEGER NOT NULL,
  reminderDate TEXT NOT NULL,
  note TEXT,
  createdBy TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(taskId) REFERENCES tasks(id) ON DELETE CASCADE
)`).run();

// --- Delay reasons (Phase 1) ---
db.prepare(`CREATE TABLE IF NOT EXISTS delay_reasons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  label TEXT NOT NULL
)`).run();

// Table to link a task to a single delay reason (Phase 1: one motif par tache)
db.prepare(`CREATE TABLE IF NOT EXISTS task_delays (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taskId INTEGER NOT NULL UNIQUE,
  reasonId INTEGER NOT NULL,
  daysImpact INTEGER DEFAULT 0,
  note TEXT,
  dateRecorded TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(taskId) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY(reasonId) REFERENCES delay_reasons(id)
)`).run();

// Seed some common reasons if table empty
try {
  const cnt = db.prepare('SELECT COUNT(1) as c FROM delay_reasons').get();
  if (!cnt || cnt.c === 0) {
    const seed = [
      ['RES', 'Ressources insuffisantes'],
      ['EXT', 'Dépendances externes'],
      ['PRIO', 'Changement de priorités'],
      ['TECH', 'Problème technique'],
      ['SPEC', "Spécification/conception incomplète"],
      ['SCOPE', 'Changement de périmètre']
    ];
    const insert = db.prepare('INSERT INTO delay_reasons (code, label) VALUES (?, ?)');
    seed.forEach(s => {
      try { insert.run(s[0], s[1]); } catch (e) { /* ignore duplicates */ }
    });
  }
} catch (e) {
  console.warn('Failed to seed delay_reasons', e);
}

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
  // Enrich each project with currentProgress (from progress_history or computed), timeConsumed % and overdueCount
  const enriched = projects.map(p => {
    // current progress: prefer latest entry in progress_history
    let currentProgress = 0;
    try {
      const ph = db.prepare('SELECT progress FROM progress_history WHERE projectId = ? ORDER BY date DESC LIMIT 1').get(p.id);
      if (ph && ph.progress != null) currentProgress = Number(ph.progress);
      else {
        const tasks = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(p.id);
        if (tasks && tasks.length > 0) {
          const sum = tasks.reduce((s, t) => s + (t.progress || 0), 0);
          currentProgress = Math.round(sum / tasks.length);
        }
      }
    } catch (e) {
      console.warn('Failed to compute currentProgress for project', p.id, e);
    }

    // time consumed: based on plannedStartDate/plannedEndDate (percentage)
    let timeConsumed = 0;
    try {
      if (p.plannedStartDate && p.plannedEndDate) {
        const now = new Date();
        const start = new Date(p.plannedStartDate);
        const end = new Date(p.plannedEndDate);
        if (now < start) timeConsumed = 0;
        else if (now > end) timeConsumed = 100;
        else {
          const total = end.getTime() - start.getTime();
          const elapsed = now.getTime() - start.getTime();
          timeConsumed = Math.round((elapsed / total) * 100);
        }
      }
    } catch (e) {
      console.warn('Failed to compute timeConsumed for project', p.id, e);
    }

    // overdue tasks count: either incomplete past due or completed after due
    let overdueCount = 0;
    try {
      const row = db.prepare(`SELECT COUNT(1) as c FROM tasks WHERE projectId = ? AND ((COALESCE(progress,0) < 100 AND julianday(dueDate) < julianday('now')) OR (COALESCE(progress,0) >= 100 AND actualEndDate IS NOT NULL AND julianday(actualEndDate) > julianday(dueDate)))`).get(p.id);
      overdueCount = row ? row.c : 0;
    } catch (e) {
      console.warn('Failed to compute overdueCount for project', p.id, e);
    }

    return { ...p, currentProgress, timeConsumed, overdueCount };
  });

  res.json(enriched);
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

// Lightweight summary endpoint used by the Project Summary page
app.get('/projects/:id/summary', (req, res) => {
  const id = Number(req.params.id);
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!project) return res.status(404).json({ error: 'Projet non trouvé' });

  const from = req.query.from ? String(req.query.from) : null;
  const to = req.query.to ? String(req.query.to) : null;
  const assignee = req.query.assignee ? String(req.query.assignee) : null;
  const phase = req.query.phase ? String(req.query.phase) : null;

  // fetch tasks and progress history
  let tasks = db.prepare('SELECT * FROM tasks WHERE projectId = ?').all(id);
  const progressHistory = db.prepare('SELECT * FROM progress_history WHERE projectId = ? ORDER BY date ASC').all(id);

  const slippages = db.prepare('SELECT * FROM slippages WHERE projectId = ? ORDER BY dateRecorded ASC').all(id);

  // helper to apply date range filter (inclusive)
  const inRange = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return false;
    if (from) {
      const f = new Date(String(from)); if (d < f) return false;
    }
    if (to) {
      const t = new Date(String(to)); if (d > t) return false;
    }
    return true;
  };

  // optional filters
  if (assignee) tasks = tasks.filter(t => (t.assignee || '') === assignee);
  if (phase) tasks = tasks.filter(t => (t.phase || '') === phase);

  const realized = tasks.filter(t => t.actualEndDate && inRange(t.actualEndDate));
  // inProgress should be tasks that have started (progress > 0) but not finished (<100)
  const inProgress = tasks.filter(t => (Number(t.progress || 0) > 0 && Number(t.progress || 0) < 100) && t.dueDate && inRange(t.dueDate));
  // upcoming are tasks not started yet (progress === 0)
  const upcoming = tasks.filter(t => (Number(t.progress || 0) === 0) && ((t.actualStartDate && inRange(t.actualStartDate)) || (project.plannedStartDate && inRange(project.plannedStartDate))));

  // prepare chartData using existing progressHistory; include slippages so summary has glissement info
  res.json({ project, chartData: progressHistory, realized, inProgress, upcoming, slippages });
});

// Server-side PDF export using Puppeteer (optional - requires puppeteer installed)
app.post('/projects/:id/summary/pdf', async (req, res) => {
  const id = Number(req.params.id);
  const { from, to, assignee, phase, html } = req.body || {};
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
  if (!project) return res.status(404).json({ error: 'Projet non trouvé' });

  // If client provided an HTML snapshot, prefer using it for faithful rendering.
  let contentHtml = html;
  if (!contentHtml) {
    // build minimal HTML from data - consumer can provide better snapshot
    const tasks = db.prepare('SELECT * FROM tasks WHERE projectId = ?').all(id);
    contentHtml = `<html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif}</style></head><body>`;
    contentHtml += `<h1>${project.name}</h1>`;
    contentHtml += `<h3>Résumé rapide</h3>`;
    contentHtml += `<h4>Réalisés</h4><ul>${tasks.filter(t=>t.actualEndDate).map(t=>`<li>${t.name} - ${t.actualEndDate}</li>`).join('')}</ul>`;
    contentHtml += `</body></html>`;
  }

  try {
    // dynamic import to avoid hard dependency if not installed
    const puppeteer = await import('puppeteer');
    const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();
    await page.setContent(contentHtml, { waitUntil: 'networkidle0' });
    const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
    await browser.close();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="project_${id}_summary.pdf"`);
    res.send(pdfBuffer);
  } catch (e) {
    console.error('PDF generation failed', e);
    res.status(500).json({ error: 'PDF generation failed, ensure puppeteer is installed on the server' });
  }
});

// Serve XLSX template for bulk task import
app.get('/db/template', (req, res) => {
  const { projectId } = req.query;
  // Create a workbook with headers: name,description,phase,progress,dueDate,assignee,actualStartDate,actualEndDate
  const wsData = [
    ['projectId', 'name', 'description', 'phase', 'progress', 'dueDate', 'assignee', 'actualStartDate', 'actualEndDate'],
  ];
  if (projectId) wsData.push([projectId]);
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  XLSX.utils.book_append_sheet(wb, ws, 'tasks');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', `attachment; filename=tasks_template_${projectId || 'all'}.xlsx`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// Import XLSX: accept a single file field named 'file'
app.post('/db/import', upload.single('file'), (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File is required' });
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const sheetName = workbook.SheetNames[0];
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
    const created = [];
    // helpers to parse progress and dates from Excel
    function parseProgress(v) {
      if (v == null || v === '') return 0;
      if (typeof v === 'number') {
        // Excel may store percent as 1 === 100%
        if (v <= 1) return Math.round(v * 100);
        return Math.round(v);
      }
      if (typeof v === 'string') {
        const s = v.trim();
        if (s.endsWith('%')) {
          const num = parseFloat(s.replace('%','').replace(',', '.'));
          return isNaN(num) ? 0 : Math.round(num);
        }
        const num = parseFloat(s.replace(',', '.'));
        if (!isNaN(num)) {
          if (num <= 1) return Math.round(num * 100);
          return Math.round(num);
        }
        return 0;
      }
      return 0;
    }

    function parseExcelDateCell(v) {
      if (v == null || v === '') return null;
      // If cell is a Date object
      if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString();
      // If it's a number (Excel date serial)
      if (typeof v === 'number') {
        try {
          const dc = XLSX.SSF.parse_date_code(v);
          if (!dc) return null;
          // build JS Date (local time)
          const dt = new Date(dc.y, dc.m - 1, dc.d, dc.H, dc.M, Math.floor(dc.S || 0));
          if (!isNaN(dt.getTime())) return dt.toISOString();
        } catch (e) {
          return null;
        }
      }
      // If it's a string, try to parse common formats
      if (typeof v === 'string') {
        const s = v.trim();
        // try ISO-like first
        const tryIso = new Date(s);
        if (!isNaN(tryIso.getTime())) return tryIso.toISOString();
        // try replace common separators
        const s2 = s.replace(/\./g,'-').replace(/\//g,'-');
        const try2 = new Date(s2);
        if (!isNaN(try2.getTime())) return try2.toISOString();
        // try dd-mm-yyyy or dd-mm-yy
        const parts = s2.split('-');
        if (parts.length === 3) {
          // detect year position
          let day, month, year;
          if (parts[0].length === 4) { year = parts[0]; month = parts[1]; day = parts[2]; }
          else { day = parts[0]; month = parts[1]; year = parts[2]; }
          const constructed = new Date(`${year.padStart(4,'20')}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`);
          if (!isNaN(constructed.getTime())) return constructed.toISOString();
        }
        return null;
      }
      return null;
    }

    rows.forEach((r) => {
      // expect column names: projectId, name, description, phase, progress, dueDate, assignee, actualStartDate, actualEndDate
      const projectId = r.projectId || r.projectid || r.ProjectId;
      const name = r.name || r.Name;
      if (!projectId || !name) return; // skip invalid rows
      const description = r.description || '';
      const phase = r.phase || 'Conception';
      const progress = parseProgress(r.progress);
      const dueDate = parseExcelDateCell(r.dueDate || r.duedate || r.DueDate || '');
      const assignee = r.assignee || r.Assignee || '';
      const actualStartDate = parseExcelDateCell(r.actualStartDate || r.actualstartdate || r.ActualStartDate || '');
      const actualEndDate = parseExcelDateCell(r.actualEndDate || r.actualenddate || r.ActualEndDate || '');
      const stmt = db.prepare('INSERT INTO tasks (projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const info = stmt.run(projectId, name, description, phase, progress, dueDate || null, actualStartDate || null, actualEndDate || null, assignee || null, 1);
      created.push({ id: info.lastInsertRowid, projectId, name });
      // After inserting each task, we won't upsert project progress here to avoid heavy writes; we'll upsert once per project below
    });
    // compute project progress per involved project and upsert
    const projectIds = Array.from(new Set(created.map(c => c.projectId)));
    projectIds.forEach(pid => {
      try {
        const tasksForProject = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(pid);
        if (tasksForProject && tasksForProject.length > 0) {
          const sum = tasksForProject.reduce((s, t) => s + (t.progress || 0), 0);
          const projectProgress = Math.round(sum / tasksForProject.length);
          const today = new Date().toISOString().split('T')[0];
          upsertProjectProgress(pid, today, projectProgress, `Import XLSX`);
        }
      } catch (e) { /* ignore per-project errors */ }
    });
    res.json({ success: true, inserted: created.length, created });
  } catch (e) {
    console.error('Import failed', e);
    res.status(500).json({ error: 'Failed to import XLSX' });
  }
});

// Bulk delete tasks: either by projectId or all tasks if all=true
app.delete('/db/clear', (req, res) => {
  const { projectId, all } = req.query;
  try {
    if (all === 'true') {
      const info = db.prepare('DELETE FROM tasks').run();
      return res.json({ deleted: info.changes });
    }
    if (!projectId) return res.status(400).json({ error: 'projectId or all=true required' });
    const info = db.prepare('DELETE FROM tasks WHERE projectId = ?').run(projectId);
    return res.json({ deleted: info.changes });
  } catch (e) {
    console.warn('Failed to clear tasks', e);
    res.status(500).json({ error: 'Failed to clear tasks' });
  }
});

// --- Tasks CRUD ---
app.post('/tasks', (req, res) => {
  const { projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress } = req.body;
  // if progress indicates started/completed but no dates provided, set them automatically
  const nowIso = new Date().toISOString();
  let actualStart = actualStartDate || null;
  let actualEnd = actualEndDate || null;
  const p = Number(progress) || 0;
  if (!actualStart && p > 0) actualStart = nowIso;
  if (!actualEnd && p === 100) actualEnd = nowIso;
  const stmt = db.prepare('INSERT INTO tasks (projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const info = stmt.run(projectId, name, description, phase, progress, dueDate, actualStart, actualEnd, assignee, autoComputeProgress == null ? 1 : (autoComputeProgress ? 1 : 0));
  const created = { id: info.lastInsertRowid, projectId, name, description, phase, progress, dueDate, actualStartDate: actualStart, actualEndDate: actualEnd, assignee, autoComputeProgress: autoComputeProgress == null ? 1 : (autoComputeProgress ? 1 : 0) };
  // compute and record project-level progress after creating the task
  try {
    if (projectId) {
      const tasksForProject = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(projectId);
      if (tasksForProject && tasksForProject.length > 0) {
        const sum = tasksForProject.reduce((s, t) => s + (t.progress || 0), 0);
        const projectProgress = Math.round(sum / tasksForProject.length);
        const today = new Date().toISOString().split('T')[0];
        upsertProjectProgress(projectId, today, projectProgress, `Création task ${info.lastInsertRowid}`);
      }
    }
  } catch (e) {
    console.warn('Failed to insert project progress point after task create', e);
  }
  res.json(created);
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

// Get single task by id
app.get('/tasks/:id', (req, res) => {
  const id = req.params.id;
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (task) res.json(task);
  else res.status(404).json({ error: 'Tâche non trouvée' });
});

app.put('/tasks/:id', (req, res) => {
  const id = req.params.id;
  const { name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress } = req.body;
  // fetch existing task to detect progress changes and preserve dates
  const before = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  const nowIso = new Date().toISOString();
  const p = Number(progress);
  // determine what to store for actualStartDate/actualEndDate: prefer provided values, else auto-set on transition
  let startToSave = actualStartDate != null ? actualStartDate : (before && before.actualStartDate ? before.actualStartDate : null);
  let endToSave = actualEndDate != null ? actualEndDate : (before && before.actualEndDate ? before.actualEndDate : null);
  if ((!startToSave || startToSave === '') && before && Number(before.progress || 0) === 0 && p > 0) startToSave = nowIso;
  if ((!endToSave || endToSave === '') && before && Number(before.progress || 0) < 100 && p === 100) endToSave = nowIso;
  const stmt = db.prepare('UPDATE tasks SET name = ?, description = ?, phase = ?, progress = ?, dueDate = ?, actualStartDate = ?, actualEndDate = ?, assignee = ?, autoComputeProgress = COALESCE(?, autoComputeProgress) WHERE id = ?');
  const info = stmt.run(name, description, phase, progress, dueDate, startToSave, endToSave, assignee, autoComputeProgress == null ? null : (autoComputeProgress ? 1 : 0), id);
  if (info.changes > 0) {
    // if progress changed, record a project-level progress point
    try {
      const updated = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      if (updated && updated.projectId) {
        // compute current project average and insert a point so the project's evolution reflects this change
        const tasksForProject = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(updated.projectId);
          if (tasksForProject && tasksForProject.length > 0) {
            const sum = tasksForProject.reduce((s, t) => s + (t.progress || 0), 0);
            const projectProgress = Math.round(sum / tasksForProject.length);
            const today = new Date().toISOString().split('T')[0];
            upsertProjectProgress(updated.projectId, today, projectProgress, `Mise à jour depuis task ${id}`);
          }
      }
    } catch (e) {
      console.warn('Failed to insert progress_history on task update', e);
    }
    // If the task is now completed (100%), and a task_delays row exists, recalc daysImpact
    try {
      const updatedTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      const existingDelay = db.prepare('SELECT * FROM task_delays WHERE taskId = ?').get(id);
      if (updatedTask && existingDelay) {
        const days = computeDaysImpactForTask(updatedTask);
        db.prepare('UPDATE task_delays SET daysImpact = ?, dateRecorded = ? WHERE taskId = ?').run(days, new Date().toISOString(), id);
      }
    } catch (e) {
      console.warn('Failed to recalc task_delays after task completion', e);
    }
  const updatedTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  res.json({ success: true, task: updatedTask });
  } else {
    res.status(404).json({ error: 'Tâche non trouvée' });
  }
});

app.delete('/tasks/:id', (req, res) => {
  const id = req.params.id;
  // fetch the task to know its projectId
  const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (info.changes > 0) {
    try {
      if (task && task.projectId) {
        const tasksForProject = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(task.projectId);
        if (tasksForProject && tasksForProject.length > 0) {
            const sum = tasksForProject.reduce((s, t) => s + (t.progress || 0), 0);
            const projectProgress = Math.round(sum / tasksForProject.length);
            const today = new Date().toISOString().split('T')[0];
            upsertProjectProgress(task.projectId, today, projectProgress, `Recalcul projet suite suppression task ${id}`);
        }
      }
    } catch (e) {
      console.warn('Error recalculating project progress after task delete', e);
    }
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Tâche non trouvée' });
  }
});

// --- Subtasks CRUD ---
app.get('/tasks/:id/subtasks', (req, res) => {
  const id = req.params.id;
  const rows = db.prepare('SELECT * FROM subtasks WHERE taskId = ? ORDER BY id ASC').all(id);
  res.json(rows);
});

app.post('/tasks/:id/subtasks', (req, res) => {
  const taskId = req.params.id;
  const { title, description, weight } = req.body;
  const stmt = db.prepare('INSERT INTO subtasks (taskId, title, description, weight) VALUES (?, ?, ?, ?)');
  const info = stmt.run(taskId, title, description || null, weight || 1.0);
  res.json({ id: info.lastInsertRowid, taskId, title, description, weight: weight || 1.0 });
});

// toggle or update subtask
app.patch('/subtasks/:id', (req, res) => {
  const id = req.params.id;
  const { title, description, isDone, weight } = req.body;
  const existing = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Sous-tâche non trouvée' });
  const stmt = db.prepare('UPDATE subtasks SET title = COALESCE(?, title), description = COALESCE(?, description), isDone = COALESCE(?, isDone), weight = COALESCE(?, weight), updatedAt = ? WHERE id = ?');
  const updatedAt = new Date().toISOString();
  stmt.run(title, description, isDone, weight, updatedAt, id);

  // Recalculate parent task progress: simple percent of completed subtasks
  const subtasks = db.prepare('SELECT * FROM subtasks WHERE taskId = ?').all(existing.taskId);
  let newProgress = null;
  if (subtasks.length > 0) {
    // weighted calculation
    const totalWeight = subtasks.reduce((s, it) => s + (it.weight || 1), 0);
    const weightedDone = subtasks.reduce((s, it) => s + ((it.isDone ? 1 : 0) * (it.weight || 1)), 0);
    newProgress = Math.round((weightedDone / totalWeight) * 100);
    // Only update task.progress if autoComputeProgress is enabled
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(existing.taskId);
    if (task && (task.autoComputeProgress == null || task.autoComputeProgress === 1)) {
      // possibly set actualStartDate / actualEndDate on transition
      const nowIso = new Date().toISOString();
      let startToSave = task.actualStartDate || null;
      let endToSave = task.actualEndDate || null;
      if (!startToSave && newProgress > 0) startToSave = nowIso;
      if (!endToSave && newProgress === 100) endToSave = nowIso;
      db.prepare('UPDATE tasks SET progress = ?, actualStartDate = COALESCE(?, actualStartDate), actualEndDate = COALESCE(?, actualEndDate) WHERE id = ?').run(newProgress, startToSave, endToSave, existing.taskId);
      // if task just reached 100%, and a delay row exists, recalc daysImpact
      try {
        if (newProgress === 100) {
          const updatedTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(existing.taskId);
          const existingDelay = db.prepare('SELECT * FROM task_delays WHERE taskId = ?').get(existing.taskId);
          if (updatedTask && existingDelay) {
            const days = computeDaysImpactForTask(updatedTask);
            db.prepare('UPDATE task_delays SET daysImpact = ?, dateRecorded = ? WHERE taskId = ?').run(days, new Date().toISOString(), existing.taskId);
          }
        }
      } catch (e) {
        console.warn('Failed to update task_delays after subtask completion', e);
      }
      if (task && task.projectId) {
        // compute project-level progress as average of its tasks
        const tasksForProject = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(task.projectId);
        if (tasksForProject && tasksForProject.length > 0) {
          const sum = tasksForProject.reduce((s, t) => s + (t.progress || 0), 0);
          const projectProgress = Math.round(sum / tasksForProject.length);
          const today = new Date().toISOString().split('T')[0];
          upsertProjectProgress(task.projectId, today, projectProgress, `Recalcul projet depuis sous-tâches de task ${existing.taskId}`);
        }
      }
    }
  }

  res.json({ success: true, newProgress });
  // also return updated parent task for convenience
  try {
    const parentTask = db.prepare('SELECT * FROM tasks WHERE id = ?').get(existing.taskId);
    if (parentTask) {
      res.json({ success: true, newProgress, task: parentTask });
    }
  } catch (e) {
    // ignore
  }
});

app.delete('/subtasks/:id', (req, res) => {
  const id = req.params.id;
  // find parent task before deletion
  const sub = db.prepare('SELECT * FROM subtasks WHERE id = ?').get(id);
  const info = db.prepare('DELETE FROM subtasks WHERE id = ?').run(id);
  if (info.changes > 0) {
    // if we had a parent task, recalc its progress and project-level history
    try {
      if (sub && sub.taskId) {
        const subtasks = db.prepare('SELECT * FROM subtasks WHERE taskId = ?').all(sub.taskId);
        let newProgress = 0;
        if (subtasks.length > 0) {
          const totalWeight = subtasks.reduce((s, it) => s + (it.weight || 1), 0);
          const weightedDone = subtasks.reduce((s, it) => s + ((it.isDone ? 1 : 0) * (it.weight || 1)), 0);
          newProgress = Math.round((weightedDone / totalWeight) * 100);
        }
        db.prepare('UPDATE tasks SET progress = ? WHERE id = ?').run(newProgress, sub.taskId);
        const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(sub.taskId);
        if (task && task.projectId) {
          const tasksForProject = db.prepare('SELECT COALESCE(progress,0) as progress FROM tasks WHERE projectId = ?').all(task.projectId);
          if (tasksForProject && tasksForProject.length > 0) {
            const sum = tasksForProject.reduce((s, t) => s + (t.progress || 0), 0);
            const projectProgress = Math.round(sum / tasksForProject.length);
            const today = new Date().toISOString().split('T')[0];
            upsertProjectProgress(task.projectId, today, projectProgress, `Recalcul projet suite suppression sous-tâche ${id}`);
          }
        }
      }
    } catch (e) {
      console.warn('Error recalculating after subtask delete', e);
    }
    res.json({ success: true });
  } else res.status(404).json({ error: 'Sous-tâche non trouvée' });
});

// --- Task reminders (historique des relances) ---
app.get('/tasks/:id/reminders', (req, res) => {
  const id = req.params.id;
  const rows = db.prepare('SELECT * FROM task_reminders WHERE taskId = ? ORDER BY createdAt DESC').all(id);
  res.json(rows);
});

app.post('/tasks/:id/reminders', (req, res) => {
  const taskId = req.params.id;
  const { reminderDate, note, createdBy } = req.body;
  const stmt = db.prepare('INSERT INTO task_reminders (taskId, reminderDate, note, createdBy) VALUES (?, ?, ?, ?)');
  const info = stmt.run(taskId, reminderDate, note || null, createdBy || null);
  res.json({ id: info.lastInsertRowid, taskId, reminderDate, note, createdBy });
});

app.delete('/tasks/:id/reminders/:rid', (req, res) => {
  const rid = req.params.rid;
  const info = db.prepare('DELETE FROM task_reminders WHERE id = ?').run(rid);
  if (info.changes > 0) res.json({ success: true });
  else res.status(404).json({ error: 'Relance non trouvée' });
});

// --- Progress history CRUD ---

// --- Delay reasons endpoints (read-only list)
app.get('/delay_reasons', (req, res) => {
  const rows = db.prepare('SELECT * FROM delay_reasons ORDER BY id ASC').all();
  res.json(rows);
});

// --- Task delays endpoints (one reason per task in Phase 1)
app.get('/tasks/:id/delay', (req, res) => {
  const taskId = req.params.id;
  const row = db.prepare('SELECT td.*, dr.code as reasonCode, dr.label as reasonLabel FROM task_delays td JOIN delay_reasons dr ON td.reasonId = dr.id WHERE td.taskId = ?').get(taskId);
  if (row) res.json(row);
  else res.status(404).json({ error: 'Aucun motif de retard pour cette t\u00e2che' });
});

app.post('/tasks/:id/delay', (req, res) => {
  const taskId = req.params.id;
  const { reasonId, daysImpact, note } = req.body;
  // if daysImpact not provided or zero, try to compute from task dates
  let finalDaysImpact = daysImpact || 0;
  if (!finalDaysImpact) {
    const task = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
    finalDaysImpact = computeDaysImpactForTask(task);
  }
  // upsert: if exists, update, else insert
  const existing = db.prepare('SELECT * FROM task_delays WHERE taskId = ?').get(taskId);
  if (existing) {
    const stmt = db.prepare('UPDATE task_delays SET reasonId = ?, daysImpact = ?, note = ?, dateRecorded = ? WHERE taskId = ?');
    const now = new Date().toISOString();
    stmt.run(reasonId, finalDaysImpact, note || null, now, taskId);
    const updated = db.prepare('SELECT td.*, dr.code as reasonCode, dr.label as reasonLabel FROM task_delays td JOIN delay_reasons dr ON td.reasonId = dr.id WHERE td.taskId = ?').get(taskId);
    res.json(updated);
  } else {
    const stmt = db.prepare('INSERT INTO task_delays (taskId, reasonId, daysImpact, note) VALUES (?, ?, ?, ?)');
    const info = stmt.run(taskId, reasonId, finalDaysImpact, note || null);
    const created = db.prepare('SELECT td.*, dr.code as reasonCode, dr.label as reasonLabel FROM task_delays td JOIN delay_reasons dr ON td.reasonId = dr.id WHERE td.id = ?').get(info.lastInsertRowid);
    res.json(created);
  }
});

app.delete('/tasks/:id/delay', (req, res) => {
  const taskId = req.params.id;
  const info = db.prepare('DELETE FROM task_delays WHERE taskId = ?').run(taskId);
  if (info.changes > 0) res.json({ success: true });
  else res.status(404).json({ error: 'Aucun motif de retard pour cette t\u00e2che' });
});

// Aggregated delay stats per project: counts by reason and total days
app.get('/projects/:id/delay-stats', (req, res) => {
  const projectId = req.params.id;
  // Join tasks -> task_delays -> delay_reasons
  const rows = db.prepare(`SELECT dr.id as reasonId, dr.code, dr.label, COUNT(1) as countTasks, SUM(COALESCE(td.daysImpact,0)) as totalDays
    FROM task_delays td
    JOIN delay_reasons dr ON td.reasonId = dr.id
    JOIN tasks t ON td.taskId = t.id
    WHERE t.projectId = ?
    GROUP BY dr.id, dr.code, dr.label
    ORDER BY countTasks DESC`).all(projectId);
  res.json(rows);
});

// Aggregated task statistics per project: average duration and average delay
app.get('/projects/:id/task-stats', (req, res) => {
  const id = req.params.id;
  try {
    const rows = db.prepare(`SELECT
      COUNT(CASE WHEN actualStartDate IS NOT NULL AND actualEndDate IS NOT NULL THEN 1 END) as completedCount,
      AVG(CASE WHEN actualStartDate IS NOT NULL AND actualEndDate IS NOT NULL THEN (julianday(actualEndDate) - julianday(actualStartDate)) END) as avgDurationDays,
      AVG(CASE WHEN dueDate IS NOT NULL AND actualEndDate IS NOT NULL THEN (julianday(actualEndDate) - julianday(dueDate)) END) as avgDelayDays,
      SUM(CASE WHEN dueDate IS NOT NULL AND actualEndDate IS NOT NULL AND (julianday(actualEndDate) - julianday(dueDate))>0 THEN 1 ELSE 0 END) as overdueCount
      FROM tasks WHERE projectId = ?`).get(id);

    const result = {
      completedCount: rows.completedCount || 0,
      avgDurationDays: rows.avgDurationDays ? Math.round(rows.avgDurationDays) : 0,
      avgDelayDays: rows.avgDelayDays ? Math.round(rows.avgDelayDays) : 0,
      overdueCount: rows.overdueCount || 0
    };
    res.json(result);
  } catch (e) {
    console.warn('Failed to compute task-stats', e);
    res.status(500).json({ error: 'Failed to compute task stats' });
  }
});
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
