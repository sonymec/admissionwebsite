const express = require("express");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const app = express();
const port = process.env.PORT || 3000;
const db = new DatabaseSync(path.join(__dirname, "admission.db"));

app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

db.exec(`
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id TEXT UNIQUE NOT NULL,
    keam_application_number TEXT UNIQUE,
    name TEXT NOT NULL,
    keam_rank INTEGER,
    date_of_birth TEXT,
    contact_number TEXT,
    email TEXT,
    category TEXT,
    reservation_category TEXT,
    admission_type TEXT,
    status TEXT DEFAULT 'Registered',
    current_seat_category TEXT,
    preferred_branch TEXT,
    admission_date TEXT,
    spot_participation INTEGER DEFAULT 0,
    previous_allotment_details TEXT,
    course TEXT
  );
  CREATE TABLE IF NOT EXISTS seats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course TEXT UNIQUE NOT NULL,
    sanctioned INTEGER NOT NULL,
    general_seats INTEGER DEFAULT 0,
    reservation_seats INTEGER DEFAULT 0,
    management_seats INTEGER DEFAULT 0,
    other_seats INTEGER DEFAULT 0,
    occupied INTEGER DEFAULT 0,
    vacant INTEGER DEFAULT 0,
    pending INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS withdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    withdrawal_date TEXT NOT NULL,
    reason TEXT,
    released_category TEXT,
    released_course TEXT,
    FOREIGN KEY(student_id) REFERENCES students(id)
  );
  CREATE TABLE IF NOT EXISTS proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    candidate_name TEXT NOT NULL,
    course TEXT NOT NULL,
    from_category TEXT,
    to_category TEXT NOT NULL,
    rank INTEGER,
    reason TEXT,
    status TEXT DEFAULT 'Pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    approved_by TEXT,
    approved_at TEXT,
    FOREIGN KEY(student_id) REFERENCES students(id)
  );
  CREATE TABLE IF NOT EXISTS spot_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    round_date TEXT,
    status TEXT DEFAULT 'Draft',
    participant_count INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS spot_participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    preference TEXT,
    status TEXT DEFAULT 'Registered',
    UNIQUE(round_id, student_id),
    FOREIGN KEY(round_id) REFERENCES spot_rounds(id),
    FOREIGN KEY(student_id) REFERENCES students(id)
  );
  CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT,
    action TEXT NOT NULL,
    entity TEXT,
    entity_id TEXT,
    details TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

function one(sql, params = []) {
  return db.prepare(sql).get(...params);
}

function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}

function run(sql, params = []) {
  return db.prepare(sql).run(...params);
}

function audit(actor, action, entity, entityId, details) {
  run(
    "INSERT INTO audit(actor, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)",
    [actor || "System", action, entity, String(entityId ?? ""), details || ""]
  );
}

function recalculateSeats() {
  const courses = all("SELECT * FROM seats");
  for (const seat of courses) {
    const occupied = one(
      "SELECT COUNT(*) AS count FROM students WHERE course = ? AND status = 'Admitted'",
      [seat.course]
    ).count;
    const pending = one(
      "SELECT COUNT(*) AS count FROM proposals WHERE course = ? AND status = 'Pending'",
      [seat.course]
    ).count;
    run("UPDATE seats SET occupied=?, vacant=?, pending=? WHERE id=?",
      [occupied, Math.max(0, seat.sanctioned - occupied), pending, seat.id]);
  }
}

const seedUsers = [
  ["MEC Administrator", "admin", "admin123", "Administrator"],
  ["Admission Committee", "committee", "committee123", "Admission Committee"],
  ["Data Entry Operator", "operator", "operator123", "Data Entry Operator"]
];
for (const user of seedUsers) {
  if (!one("SELECT id FROM users WHERE username=?", [user[1]])) {
    run("INSERT INTO users(name, username, password, role) VALUES (?, ?, ?, ?)", user);
  }
}

if (one("SELECT COUNT(*) AS count FROM seats").count === 0) {
  const seatRows = [
    ["Computer Science", 120, 72, 36, 12, 0],
    ["Electronics", 90, 54, 27, 9, 0],
    ["Electrical", 60, 36, 18, 6, 0],
    ["Mechanical", 60, 36, 18, 6, 0],
    ["Civil", 60, 36, 18, 6, 0]
  ];
  for (const row of seatRows) {
    run("INSERT INTO seats(course, sanctioned, general_seats, reservation_seats, management_seats, other_seats) VALUES (?, ?, ?, ?, ?, ?)", row);
  }
  const studentRows = [
    ["MEC-2026-001", "KEAM-1001", "Arun Kumar", 145, "Ezhava", "Ezhava", "Ezhava", "Admitted", "Ezhava", "Computer Science", "CSE", 1],
    ["MEC-2026-002", "KEAM-1002", "Meera Nair", 220, "General", "General", "KEAM General Merit", "Admitted", "General Merit", "Computer Science", "CSE", 1],
    ["MEC-2026-003", "KEAM-1003", "Fahad Ali", 310, "Muslim", "Muslim", "Muslim", "Admitted", "Muslim", "Electronics", "ECE", 0],
    ["MEC-2026-004", "KEAM-1004", "Sneha Thomas", 405, "Latin Catholic", "Latin Catholic", "Latin Catholic", "Admitted", "Latin Catholic", "Civil", "CE", 1],
    ["MEC-2026-005", "KEAM-1005", "Rahul Menon", 580, "General", "General", "Management Quota", "Admitted", "Management Quota", "Mechanical", "ME", 0],
    ["MEC-2026-006", "KEAM-1006", "Anjali Das", 195, "Ezhava", "Ezhava", "Ezhava", "Registered", "Waiting List", "Computer Science", "CSE", 1],
    ["MEC-2026-007", "KEAM-1007", "Joseph George", 260, "General", "General", "KEAM General Merit", "Registered", "Waiting List", "Electronics", "ECE", 1],
    ["MEC-2026-008", "KEAM-1008", "Devika Raj", 338, "Viswakarma", "Viswakarma", "Viswakarma", "Registered", "Waiting List", "Electrical", "EEE", 0]
  ];
  for (const s of studentRows) {
    run(`INSERT INTO students(application_id, keam_application_number, name, keam_rank,
      category, reservation_category, admission_type, status, current_seat_category, course, preferred_branch, spot_participation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, s);
  }
  run("INSERT INTO spot_rounds(name, round_date, status, participant_count) VALUES (?, ?, ?, ?)",
    ["Spot Round 1", "2026-07-10", "Completed", 3]);
  const roundId = one("SELECT id FROM spot_rounds").id;
  for (const studentId of [6, 7, 8]) {
    run("INSERT OR IGNORE INTO spot_participants(round_id, student_id, preference, status) VALUES (?, ?, ?, ?)",
      [roundId, studentId, "CSE/ECE/EEE", "Registered"]);
  }
  run("UPDATE students SET spot_participation=1 WHERE id IN (1,2,4,6,7)");
  audit("System", "seed", "Database", "1", "Loaded realistic dummy data for testing");
}
recalculateSeats();

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  const user = one("SELECT id, name, username, role FROM users WHERE username=? AND password=?",
    [username, password]);
  if (!user) return res.status(401).json({ error: "Invalid username or password" });
  res.json(user);
});

app.get("/api/dashboard", (req, res) => {
  recalculateSeats();
  const seats = all("SELECT * FROM seats");
  const summary = {
    sanctioned: seats.reduce((n, s) => n + s.sanctioned, 0),
    occupied: seats.reduce((n, s) => n + s.occupied, 0),
    vacant: seats.reduce((n, s) => n + s.vacant, 0),
    generalVacancies: seats.reduce((n, s) => n + Math.max(0, s.general_seats - s.occupied), 0),
    reservationVacancies: seats.reduce((n, s) => n + s.reservation_seats, 0),
    managementVacancies: seats.reduce((n, s) => n + s.management_seats, 0),
    spotParticipants: one("SELECT COUNT(*) AS count FROM spot_participants").count,
    pendingAllotments: one("SELECT COUNT(*) AS count FROM proposals WHERE status='Pending'").count,
    withdrawn: one("SELECT COUNT(*) AS count FROM students WHERE status='Withdrawn'").count
  };
  res.json({ summary, seats,
    recentAudit: all("SELECT * FROM audit ORDER BY id DESC LIMIT 8"),
    statusCounts: all("SELECT status, COUNT(*) AS count FROM students GROUP BY status")
  });
});

app.get("/api/students", (req, res) => {
  const { search, category, reservation, status, spot, course } = req.query;
  let sql = "SELECT * FROM students WHERE 1=1";
  const params = [];
  if (search) { sql += " AND (name LIKE ? OR keam_application_number LIKE ? OR application_id LIKE ? OR CAST(keam_rank AS TEXT) LIKE ?)"; params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`); }
  if (category) { sql += " AND admission_type=?"; params.push(category); }
  if (reservation) { sql += " AND reservation_category=?"; params.push(reservation); }
  if (status) { sql += " AND status=?"; params.push(status); }
  if (spot) { sql += " AND spot_participation=?"; params.push(spot === "Yes" ? 1 : 0); }
  if (course) { sql += " AND course=?"; params.push(course); }
  sql += " ORDER BY CASE WHEN keam_rank IS NULL THEN 1 ELSE 0 END, keam_rank";
  res.json(all(sql, params));
});

app.post("/api/students", (req, res) => {
  const s = req.body;
  try {
    const result = run(`INSERT INTO students(application_id, keam_application_number, name, keam_rank,
      date_of_birth, contact_number, email, category, reservation_category, admission_type, status,
      current_seat_category, preferred_branch, admission_date, spot_participation, previous_allotment_details, course)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [s.application_id, s.keam_application_number, s.name, s.keam_rank, s.date_of_birth, s.contact_number,
       s.email, s.category, s.reservation_category, s.admission_type, s.status || "Registered",
       s.current_seat_category, s.preferred_branch, s.admission_date, s.spot_participation ? 1 : 0,
       s.previous_allotment_details, s.course]);
    audit(s.actor || "Operator", "create", "Student", result.lastInsertRowid, s.name);
    recalculateSeats();
    res.status(201).json(one("SELECT * FROM students WHERE id=?", [result.lastInsertRowid]));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put("/api/students/:id", (req, res) => {
  const s = req.body;
  const fields = ["name","keam_rank","contact_number","email","category","reservation_category","admission_type",
    "status","current_seat_category","preferred_branch","admission_date","course","spot_participation"];
  const updates = [];
  const params = [];
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(s, field)) {
      updates.push(`${field}=?`);
      params.push(field === "spot_participation" ? (s[field] ? 1 : 0) : s[field]);
    }
  }
  if (!updates.length) return res.status(400).json({ error: "No supported fields supplied" });
  params.push(req.params.id);
  run(`UPDATE students SET ${updates.join(",")} WHERE id=?`, params);
  audit(s.actor || "Operator", "update", "Student", req.params.id, "Student details updated");
  recalculateSeats();
  res.json(one("SELECT * FROM students WHERE id=?", [req.params.id]));
});

app.get("/api/seats", (req, res) => res.json(all("SELECT * FROM seats ORDER BY course")));

app.put("/api/seats/:id", (req, res) => {
  const seat = req.body;
  const sum = Number(seat.general_seats || 0) + Number(seat.reservation_seats || 0) +
    Number(seat.management_seats || 0) + Number(seat.other_seats || 0);
  if (sum !== Number(seat.sanctioned)) {
    return res.status(400).json({ error: `Seat categories total ${sum}; sanctioned intake is ${seat.sanctioned}` });
  }
  run(`UPDATE seats SET course=?, sanctioned=?, general_seats=?, reservation_seats=?,
    management_seats=?, other_seats=? WHERE id=?`,
    [seat.course, seat.sanctioned, seat.general_seats, seat.reservation_seats,
     seat.management_seats, seat.other_seats, req.params.id]);
  audit(seat.actor || "Administrator", "update", "Seat Matrix", req.params.id, seat.course);
  recalculateSeats();
  res.json(one("SELECT * FROM seats WHERE id=?", [req.params.id]));
});

app.post("/api/withdrawals", (req, res) => {
  const w = req.body;
  const student = one("SELECT * FROM students WHERE id=?", [w.student_id]);
  if (!student) return res.status(404).json({ error: "Student not found" });
  run("UPDATE students SET status='Withdrawn' WHERE id=?", [w.student_id]);
  run("INSERT INTO withdrawals(student_id, withdrawal_date, reason, released_category, released_course) VALUES (?, ?, ?, ?, ?)",
    [w.student_id, w.withdrawal_date || new Date().toISOString().slice(0, 10), w.reason,
     student.current_seat_category, student.course]);
  audit(w.actor || "Operator", "withdraw", "Student", w.student_id, w.reason || "Withdrawal recorded");
  recalculateSeats();

  const candidates = all(
    `SELECT * FROM students
     WHERE status IN ('Registered','Admitted')
       AND (spot_participation=1 OR status='Admitted' OR keam_rank IS NOT NULL)
     ORDER BY CASE WHEN keam_rank IS NULL THEN 1 ELSE 0 END, keam_rank`
  );
  const newProposals = [];
  for (const candidate of candidates) {
    if (candidate.id === Number(w.student_id)) continue;
    if (newProposals.length >= 3) break;
    const eligibleCategory = candidate.reservation_category && candidate.reservation_category !== "General"
      ? candidate.reservation_category : "General Merit";
    const reason = candidate.status === "Admitted"
      ? `Existing admitted student eligible for ${student.current_seat_category || eligibleCategory} reallocation; rank ${candidate.keam_rank || "N/A"}`
      : `Waiting list/spot candidate; rank ${candidate.keam_rank || "N/A"}; category ${eligibleCategory}; official rule approval required`;
    run(`INSERT INTO proposals(student_id, candidate_name, course, from_category, to_category, rank, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [candidate.id, candidate.name, student.course, candidate.current_seat_category || "Waiting List",
       student.current_seat_category || eligibleCategory, candidate.keam_rank, reason]);
    newProposals.push(one("SELECT * FROM proposals ORDER BY id DESC LIMIT 1"));
  }
  recalculateSeats();
  res.status(201).json({ withdrawal: one("SELECT * FROM withdrawals ORDER BY id DESC LIMIT 1"), proposals: newProposals });
});

app.get("/api/proposals", (req, res) => {
  res.json(all("SELECT * FROM proposals ORDER BY status='Pending' DESC, id DESC"));
});

app.post("/api/proposals/:id/decision", (req, res) => {
  const proposal = one("SELECT * FROM proposals WHERE id=?", [req.params.id]);
  if (!proposal) return res.status(404).json({ error: "Proposal not found" });
  const decision = req.body.status;
  if (!["Approved", "Rejected"].includes(decision)) {
    return res.status(400).json({ error: "Status must be Approved or Rejected" });
  }
  if (proposal.status !== "Pending") return res.status(400).json({ error: "Proposal has already been decided" });
  run("UPDATE proposals SET status=?, approved_by=?, approved_at=CURRENT_TIMESTAMP WHERE id=?",
    [decision, req.body.actor || "Committee", req.params.id]);
  if (decision === "Approved") {
    run("UPDATE students SET status='Admitted', admission_type=?, current_seat_category=? WHERE id=?",
      [proposal.to_category, proposal.to_category, proposal.student_id]);
  }
  audit(req.body.actor || "Committee", decision.toLowerCase(), "Proposal", req.params.id,
    `${proposal.candidate_name}: ${proposal.from_category} -> ${proposal.to_category}`);
  recalculateSeats();
  res.json(one("SELECT * FROM proposals WHERE id=?", [req.params.id]));
});

app.get("/api/spot-rounds", (req, res) => {
  res.json(all(`SELECT r.*, COUNT(p.id) AS participants
    FROM spot_rounds r LEFT JOIN spot_participants p ON p.round_id=r.id
    GROUP BY r.id ORDER BY r.id DESC`));
});

app.post("/api/spot-rounds", (req, res) => {
  const r = req.body;
  const result = run("INSERT INTO spot_rounds(name, round_date, status, participant_count) VALUES (?, ?, ?, 0)",
    [r.name, r.round_date, r.status || "Draft"]);
  audit(r.actor || "Operator", "create", "Spot Round", result.lastInsertRowid, r.name);
  res.status(201).json(one("SELECT * FROM spot_rounds WHERE id=?", [result.lastInsertRowid]));
});

app.post("/api/spot-rounds/:id/participants", (req, res) => {
  const p = req.body;
  try {
    run("INSERT INTO spot_participants(round_id, student_id, preference, status) VALUES (?, ?, ?, ?)",
      [req.params.id, p.student_id, p.preference || "", p.status || "Registered"]);
    run("UPDATE students SET spot_participation=1 WHERE id=?", [p.student_id]);
    run("UPDATE spot_rounds SET participant_count=(SELECT COUNT(*) FROM spot_participants WHERE round_id=?) WHERE id=?",
      [req.params.id, req.params.id]);
    audit(p.actor || "Operator", "register", "Spot Participant", p.student_id, `Round ${req.params.id}`);
    res.status(201).json({ success: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/audit", (req, res) => res.json(all("SELECT * FROM audit ORDER BY id DESC")));

app.get("/api/report/:type", (req, res) => {
  let rows = [];
  let headers = [];
  const type = req.params.type;
  if (type === "students") {
    rows = all("SELECT application_id, keam_application_number, name, keam_rank, category, reservation_category, admission_type, status, current_seat_category, course FROM students");
    headers = ["Application ID","KEAM Application","Name","KEAM Rank","Category","Reservation","Admission Type","Status","Seat Category","Course"];
  } else if (type === "seats") {
    rows = all("SELECT * FROM seats");
    headers = ["Course","Sanctioned","General","Reservation","Management","Other","Occupied","Vacant","Pending"];
  } else if (type === "proposals") {
    rows = all("SELECT candidate_name, course, from_category, to_category, rank, reason, status FROM proposals");
    headers = ["Candidate","Course","From","To","Rank","Reason","Status"];
  } else if (type === "withdrawals") {
    rows = all(`SELECT s.name, s.application_id, w.withdrawal_date, w.reason, w.released_category, w.released_course
      FROM withdrawals w JOIN students s ON s.id=w.student_id`);
    headers = ["Name","Application","Date","Reason","Released Category","Course"];
  } else {
    return res.status(404).json({ error: "Unknown report type" });
  }
  const keys = rows.length ? Object.keys(rows[0]) : [];
  const csv = [headers.join(","), ...rows.map(row => keys.map(k => `"${String(row[k] ?? "").replace(/"/g,'""')}"`).join(","))].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="${type}-report.csv"`);
  res.send(csv);
});

app.get("/api/health", (req, res) => res.json({ status: "ok", database: "SQLite", dummyData: true }));

app.use((req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(port, () => console.log(`MEC Admission Manager listening on http://localhost:${port}`));
