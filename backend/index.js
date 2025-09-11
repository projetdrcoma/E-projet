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
  const { projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress } = req.body;
  const stmt = db.prepare('INSERT INTO tasks (projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const info = stmt.run(projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress == null ? 1 : (autoComputeProgress ? 1 : 0));
  const created = { id: info.lastInsertRowid, projectId, name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress: autoComputeProgress == null ? 1 : (autoComputeProgress ? 1 : 0) };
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
  // fetch existing task to detect progress changes
  const before = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  const stmt = db.prepare('UPDATE tasks SET name = ?, description = ?, phase = ?, progress = ?, dueDate = ?, actualStartDate = ?, actualEndDate = ?, assignee = ?, autoComputeProgress = COALESCE(?, autoComputeProgress) WHERE id = ?');
  const info = stmt.run(name, description, phase, progress, dueDate, actualStartDate, actualEndDate, assignee, autoComputeProgress == null ? null : (autoComputeProgress ? 1 : 0), id);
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
      db.prepare('UPDATE tasks SET progress = ? WHERE id = ?').run(newProgress, existing.taskId);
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
