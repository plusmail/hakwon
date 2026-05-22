import express from "express";
import cors from "cors";
import sqlite3 from "sqlite3";
import { PDFParse } from "pdf-parse";
import { load as cheerioLoad } from "cheerio";
import https from "https";
import http from "http";
import { URL } from "url";
import multer from "multer";

const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

const db = new sqlite3.Database("./trainees.db");

function addColumnIfMissing(db, table, column, definition) {
  db.all(`PRAGMA table_info(${table})`, [], (err, rows) => {
    if (err || !rows) return;
    const exists = rows.some(r => r.name === column);
    if (!exists) db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  });
}

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS trainees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      birthYear INTEGER NOT NULL,
      preEvaluationScore INTEGER DEFAULT 0,
      completedTrainingCount INTEGER DEFAULT 0,
      educationLevel TEXT DEFAULT 'highschool',
      experienceYears INTEGER DEFAULT 0,
      aptitudeGood INTEGER DEFAULT 0,
      employmentPlanLevel TEXT DEFAULT 'mid',
      majorKnowledgeLevel TEXT DEFAULT 'mid',
      motivationLevel TEXT DEFAULT 'mid',
      personalityLevel TEXT DEFAULT 'mid',
      adaptabilityLevel TEXT DEFAULT 'mid',
      willingnessLevel TEXT DEFAULT 'mid',
      bonusPoints INTEGER DEFAULT 0,
      notes TEXT DEFAULT '',
      disqCourseDropout INTEGER DEFAULT 0,
      disqDuplicateTraining INTEGER DEFAULT 0,
      disqLaborOffice INTEGER DEFAULT 0,
      disqMaladaptation INTEGER DEFAULT 0,
      disqCurrentStudent INTEGER DEFAULT 0,
      disqBusinessOwner INTEGER DEFAULT 0,
      disqOther INTEGER DEFAULT 0,
      disqOtherReason TEXT DEFAULT '',
      reviewerName TEXT DEFAULT ''
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS exam_scores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainee_id INTEGER NOT NULL,
      round_num INTEGER NOT NULL,
      score REAL,
      achievement_level INTEGER,
      pass_fail TEXT,
      instructor_comment TEXT DEFAULT '',
      score_knowledge REAL,
      score_skill REAL,
      score_attitude REAL,
      score_artifact REAL,
      UNIQUE(trainee_id, round_num),
      FOREIGN KEY(trainee_id) REFERENCES trainees(id) ON DELETE CASCADE
    )
  `);
  addColumnIfMissing(db, "exam_scores", "achievement_level", "INTEGER");
  addColumnIfMissing(db, "exam_scores", "pass_fail", "TEXT");
  addColumnIfMissing(db, "exam_scores", "instructor_comment", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "exam_scores", "score_knowledge", "REAL");
  addColumnIfMissing(db, "exam_scores", "score_skill", "REAL");
  addColumnIfMissing(db, "exam_scores", "score_attitude", "REAL");
  addColumnIfMissing(db, "exam_scores", "score_artifact", "REAL");
  addColumnIfMissing(db, "exam_scores", "regular_score", "REAL");
  addColumnIfMissing(db, "exam_scores", "retest1_score", "REAL");
  addColumnIfMissing(db, "exam_scores", "retest2_score", "REAL");

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    )
  `);
  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('course_name', '[KDT]기업요구를 반영한 프로젝트형 JAVA&SpringBoot&Vue 개발자 과정')`);
  db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES ('course_period', '2024-11-21 ~ 2025-07-04')`);

  db.run(`
    CREATE TABLE IF NOT EXISTS instructors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      department TEXT DEFAULT '',
      position TEXT DEFAULT '',
      specialization TEXT DEFAULT '',
      status TEXT DEFAULT 'ACTIVE',
      note TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);

  addColumnIfMissing(db, "trainees", "trainingStatus", "TEXT DEFAULT '훈련중'");
  addColumnIfMissing(db, "trainees", "phone", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "trainees", "email", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "trainees", "schoolName", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "trainees", "major", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "trainees", "disqCourseDropout", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqDuplicateTraining", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqLaborOffice", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqMaladaptation", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqCurrentStudent", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqBusinessOwner", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqOther", "INTEGER DEFAULT 0");
  addColumnIfMissing(db, "trainees", "disqOtherReason", "TEXT DEFAULT ''");
  addColumnIfMissing(db, "trainees", "reviewerName", "TEXT DEFAULT ''");

  /* ── 교과목 관리 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      round_num INTEGER NOT NULL,
      name TEXT NOT NULL,
      is_ncs INTEGER DEFAULT 0,
      ncs_unit_name TEXT DEFAULT '',
      ncs_unit_code TEXT DEFAULT '',
      eval_method TEXT DEFAULT '포트폴리오',
      question_count INTEGER DEFAULT 0,
      eval_hours REAL DEFAULT 2,
      max_score INTEGER DEFAULT 100,
      exam_date TEXT DEFAULT '',
      examiner TEXT DEFAULT '',
      row_color TEXT DEFAULT '#ffffff',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);

  /* ── 훈련요소 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS subject_elements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0
    )
  `);

  /* ── Form 1: 교과목 평가개요 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS form1_overview (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL UNIQUE REFERENCES subjects(id) ON DELETE CASCADE,
      training_goals TEXT DEFAULT '',
      equipment TEXT DEFAULT '',
      eval_considerations TEXT DEFAULT '',
      area_knowledge INTEGER DEFAULT 0,
      area_skill INTEGER DEFAULT 1,
      area_attitude INTEGER DEFAULT 0
    )
  `);

  /* ── Form 2: 교과목 수행 내용 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS form2_performance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      element_name TEXT NOT NULL,
      criteria TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0
    )
  `);

  /* ── Form 3: 평가영역 및 문항 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS form3_areas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      element_name TEXT NOT NULL,
      question_link TEXT DEFAULT '',
      score_k INTEGER DEFAULT 0,
      score_s INTEGER DEFAULT 0,
      score_a INTEGER DEFAULT 0,
      score_q INTEGER DEFAULT 0,
      total_score INTEGER DEFAULT 0,
      question_count INTEGER DEFAULT 0,
      eval_method TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0
    )
  `);

  /* ── Form 4: 평가문항 개발 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS form4_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL UNIQUE REFERENCES subjects(id) ON DELETE CASCADE,
      content TEXT DEFAULT '별도첨부'
    )
  `);

  /* ── Form 5: 평가기준 개발 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS form5_criteria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL UNIQUE REFERENCES subjects(id) ON DELETE CASCADE,
      rm_rating INTEGER DEFAULT 0,
      rm_checklist INTEGER DEFAULT 1,
      rm_behavior INTEGER DEFAULT 0,
      rm_anecdote INTEGER DEFAULT 0,
      eval_notes TEXT DEFAULT '',
      achievement_desc TEXT DEFAULT '',
      max_artifact INTEGER DEFAULT 60,
      max_knowledge INTEGER DEFAULT 10,
      max_skill INTEGER DEFAULT 20,
      max_attitude INTEGER DEFAULT 10
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS form5_qitems (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      question_text TEXT NOT NULL,
      criteria_range TEXT DEFAULT '',
      max_score INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0
    )
  `);

  /* ── Form 6: 모범 수행결과 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS form6_model (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL UNIQUE REFERENCES subjects(id) ON DELETE CASCADE,
      result TEXT DEFAULT '별도첨부',
      submission TEXT DEFAULT '',
      storage_url TEXT DEFAULT ''
    )
  `);

  /* ── 재시험 일정 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS retest_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      round_type TEXT DEFAULT '1차재시',
      exam_date TEXT DEFAULT '',
      exam_time TEXT DEFAULT '',
      color TEXT DEFAULT '#ffcccc',
      notes TEXT DEFAULT ''
    )
  `);

  /* ── 성적 부진자 조치 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS poor_performers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trainee_id INTEGER NOT NULL REFERENCES trainees(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      action_taken TEXT DEFAULT '',
      remedial_date TEXT DEFAULT '',
      remedial_notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      UNIQUE(trainee_id, subject_id)
    )
  `);

  /* ── 훈련과정 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      org_name TEXT DEFAULT '',
      period_start TEXT DEFAULT '',
      period_end TEXT DEFAULT '',
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now','localtime'))
    )
  `);

  /* ── 훈련시설 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS facilities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
      num INTEGER DEFAULT 1,
      facility_type TEXT DEFAULT '',
      name TEXT DEFAULT '',
      area REAL DEFAULT 0,
      per_person_area REAL DEFAULT 0,
      is_rented INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0
    )
  `);

  /* ── 훈련장비 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS equipment (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
      num INTEGER DEFAULT 1,
      shared TEXT DEFAULT '공용',
      name TEXT DEFAULT '',
      quantity INTEGER DEFAULT 1,
      location TEXT DEFAULT '',
      manufacture_date TEXT DEFAULT '',
      sort_order INTEGER DEFAULT 0
    )
  `);

  /* ── 훈련교재 ── */
  db.run(`
    CREATE TABLE IF NOT EXISTS textbooks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      course_id INTEGER REFERENCES courses(id) ON DELETE CASCADE,
      num INTEGER DEFAULT 1,
      book_type TEXT DEFAULT '시중교재',
      title TEXT DEFAULT '',
      author TEXT DEFAULT '',
      publisher TEXT DEFAULT '',
      publish_date TEXT DEFAULT '',
      price INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0
    )
  `);
});

/* ── course_id 칼럼 추가 (기존 테이블 마이그레이션) ── */
addColumnIfMissing(db, "trainees", "course_id", "INTEGER REFERENCES courses(id)");
addColumnIfMissing(db, "subjects", "course_id", "INTEGER REFERENCES courses(id)");
addColumnIfMissing(db, "instructors", "course_id", "INTEGER REFERENCES courses(id)");

/* ── subjects 신규 칼럼 ── */
addColumnIfMissing(db, "subjects", "subject_type", "TEXT DEFAULT 'ncs_major'");
addColumnIfMissing(db, "subjects", "teaching_method", "TEXT DEFAULT ''");
addColumnIfMissing(db, "subjects", "teaching_method_detail", "TEXT DEFAULT ''");
addColumnIfMissing(db, "subjects", "eval_method_detail", "TEXT DEFAULT ''");
addColumnIfMissing(db, "subjects", "ncs_level", "INTEGER DEFAULT 0");
addColumnIfMissing(db, "subjects", "training_hours", "INTEGER DEFAULT 0");

/* 기존 데이터 마이그레이션은 app.listen에서 처리 */

const levelToScore = {
  high: 5,
  mid: 3,
  low: 1
};

const educationToScore = {
  college: 5,
  highschool: 3,
  underHighschool: 1
};

function calculateScore(trainee) {
  const preEvaluation = Math.max(0, Math.min(30, Number(trainee.preEvaluationScore || 0)));
  const completedTraining =
    Number(trainee.completedTrainingCount || 0) >= 1 ? 5 : 1;

  const currentYear = new Date().getFullYear();
  const age = currentYear - Number(trainee.birthYear || currentYear);
  let ageScore = 1;
  if (age < 40) ageScore = 5;
  else if (age <= 50) ageScore = 3;

  const education = educationToScore[trainee.educationLevel] ?? 1;
  const experienceYears = Number(trainee.experienceYears || 0);
  let experience = 1;
  if (experienceYears >= 1) experience = 3;
  if (experienceYears >= 3) experience = 5;

  const aptitude = Number(trainee.aptitudeGood) ? 10 : 5;

  const employmentPlan = levelToScore[trainee.employmentPlanLevel] ?? 1;
  const majorKnowledge = levelToScore[trainee.majorKnowledgeLevel] ?? 1;
  const motivation = levelToScore[trainee.motivationLevel] ?? 1;
  const personality = levelToScore[trainee.personalityLevel] ?? 1;
  const adaptability = levelToScore[trainee.adaptabilityLevel] ?? 1;
  const willingness = levelToScore[trainee.willingnessLevel] ?? 1;

  const bonusPoints = Math.max(0, Math.min(5, Number(trainee.bonusPoints || 0)));

  const total =
    preEvaluation +
    completedTraining +
    ageScore +
    education +
    experience +
    aptitude +
    employmentPlan +
    majorKnowledge +
    motivation +
    personality +
    adaptability +
    willingness +
    bonusPoints;

  return {
    breakdown: {
      preEvaluation,
      completedTraining,
      ageScore,
      education,
      experience,
      aptitude,
      employmentPlan,
      majorKnowledge,
      motivation,
      personality,
      adaptability,
      willingness,
      bonusPoints
    },
    total
  };
}

function withScore(trainee) {
  return { ...trainee, score: calculateScore(trainee) };
}

app.get("/api/health", (_, res) => {
  res.json({ ok: true });
});

app.get("/api/trainees", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? "SELECT * FROM trainees WHERE course_id=? ORDER BY id DESC"
    : "SELECT * FROM trainees ORDER BY id DESC";
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows.map(withScore));
  });
});

app.get("/api/trainees/:id", (req, res) => {
  db.get("SELECT * FROM trainees WHERE id = ?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ message: err.message });
    if (!row) return res.status(404).json({ message: "훈련생을 찾을 수 없습니다." });
    res.json(withScore(row));
  });
});

app.post("/api/trainees", (req, res) => {
  const t = req.body;
  const sql = `
    INSERT INTO trainees (
      name, birthYear, preEvaluationScore, completedTrainingCount, educationLevel,
      experienceYears, aptitudeGood, employmentPlanLevel, majorKnowledgeLevel,
      motivationLevel, personalityLevel, adaptabilityLevel, willingnessLevel,
      bonusPoints, notes, disqCourseDropout, disqDuplicateTraining, disqLaborOffice,
      disqMaladaptation, disqCurrentStudent, disqBusinessOwner, disqOther, disqOtherReason, reviewerName,
      trainingStatus, phone, email, schoolName, major, course_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const params = [
    t.name,
    t.birthYear,
    t.preEvaluationScore ?? 0,
    t.completedTrainingCount ?? 0,
    t.educationLevel ?? "highschool",
    t.experienceYears ?? 0,
    t.aptitudeGood ? 1 : 0,
    t.employmentPlanLevel ?? "mid",
    t.majorKnowledgeLevel ?? "mid",
    t.motivationLevel ?? "mid",
    t.personalityLevel ?? "mid",
    t.adaptabilityLevel ?? "mid",
    t.willingnessLevel ?? "mid",
    t.bonusPoints ?? 0,
    t.notes ?? "",
    t.disqCourseDropout ? 1 : 0,
    t.disqDuplicateTraining ? 1 : 0,
    t.disqLaborOffice ? 1 : 0,
    t.disqMaladaptation ? 1 : 0,
    t.disqCurrentStudent ? 1 : 0,
    t.disqBusinessOwner ? 1 : 0,
    t.disqOther ? 1 : 0,
    t.disqOtherReason ?? "",
    t.reviewerName ?? "",
    t.trainingStatus ?? "훈련중",
    t.phone ?? "",
    t.email ?? "",
    t.schoolName ?? "",
    t.major ?? "",
    t.course_id ?? null
  ];

  db.run(sql, params, function onInsert(err) {
    if (err) return res.status(500).json({ message: err.message });
    db.get("SELECT * FROM trainees WHERE id = ?", [this.lastID], (getErr, row) => {
      if (getErr) return res.status(500).json({ message: getErr.message });
      res.status(201).json(withScore(row));
    });
  });
});

app.put("/api/trainees/:id", (req, res) => {
  const t = req.body;
  const sql = `
    UPDATE trainees SET
      name = ?, birthYear = ?, preEvaluationScore = ?, completedTrainingCount = ?,
      educationLevel = ?, experienceYears = ?, aptitudeGood = ?, employmentPlanLevel = ?,
      majorKnowledgeLevel = ?, motivationLevel = ?, personalityLevel = ?, adaptabilityLevel = ?,
      willingnessLevel = ?, bonusPoints = ?, notes = ?, disqCourseDropout = ?,
      disqDuplicateTraining = ?, disqLaborOffice = ?, disqMaladaptation = ?, disqCurrentStudent = ?,
      disqBusinessOwner = ?, disqOther = ?, disqOtherReason = ?, reviewerName = ?,
      trainingStatus = ?, phone = ?, email = ?, schoolName = ?, major = ?
    WHERE id = ?
  `;
  const params = [
    t.name,
    t.birthYear,
    t.preEvaluationScore ?? 0,
    t.completedTrainingCount ?? 0,
    t.educationLevel ?? "highschool",
    t.experienceYears ?? 0,
    t.aptitudeGood ? 1 : 0,
    t.employmentPlanLevel ?? "mid",
    t.majorKnowledgeLevel ?? "mid",
    t.motivationLevel ?? "mid",
    t.personalityLevel ?? "mid",
    t.adaptabilityLevel ?? "mid",
    t.willingnessLevel ?? "mid",
    t.bonusPoints ?? 0,
    t.notes ?? "",
    t.disqCourseDropout ? 1 : 0,
    t.disqDuplicateTraining ? 1 : 0,
    t.disqLaborOffice ? 1 : 0,
    t.disqMaladaptation ? 1 : 0,
    t.disqCurrentStudent ? 1 : 0,
    t.disqBusinessOwner ? 1 : 0,
    t.disqOther ? 1 : 0,
    t.disqOtherReason ?? "",
    t.reviewerName ?? "",
    t.trainingStatus ?? "훈련중",
    t.phone ?? "",
    t.email ?? "",
    t.schoolName ?? "",
    t.major ?? "",
    req.params.id
  ];
  db.run(sql, params, function onUpdate(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "훈련생을 찾을 수 없습니다." });
    db.get("SELECT * FROM trainees WHERE id = ?", [req.params.id], (getErr, row) => {
      if (getErr) return res.status(500).json({ message: getErr.message });
      res.json(withScore(row));
    });
  });
});

app.get("/api/scores", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? `SELECT es.trainee_id, es.round_num, es.score, es.achievement_level, es.pass_fail,
              es.instructor_comment, es.score_knowledge, es.score_skill, es.score_attitude, es.score_artifact,
              es.regular_score, es.retest1_score, es.retest2_score
       FROM exam_scores es JOIN trainees t ON t.id=es.trainee_id WHERE t.course_id=?`
    : `SELECT trainee_id, round_num, score, achievement_level, pass_fail,
              instructor_comment, score_knowledge, score_skill, score_attitude, score_artifact,
              regular_score, retest1_score, retest2_score FROM exam_scores`;
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    const result = {};
    rows.forEach((row) => {
      const { trainee_id, round_num, ...rest } = row;
      if (!result[trainee_id]) result[trainee_id] = {};
      result[trainee_id][round_num] = rest;
    });
    res.json(result);
  });
});

function calcFinalScore(regular, retest1, retest2) {
  if (retest2 != null) return retest2;
  if (retest1 != null) return retest1;
  return regular ?? null;
}

app.put("/api/scores/:traineeId/:roundNum", (req, res) => {
  const { traineeId, roundNum } = req.params;
  const { score, achievement_level, pass_fail, instructor_comment,
          score_knowledge, score_skill, score_attitude, score_artifact,
          regular_score, retest1_score, retest2_score } = req.body;
  const n = (v) => (v === "" || v === null || v === undefined) ? null : Number(v);
  const s = (v) => (v === "" || v === null || v === undefined) ? null : String(v);

  const rg = n(regular_score), r1 = n(retest1_score), r2 = n(retest2_score);
  const finalScore = (score !== "" && score !== null && score !== undefined)
    ? n(score)
    : calcFinalScore(rg, r1, r2);

  db.run(
    `INSERT INTO exam_scores
       (trainee_id, round_num, score, achievement_level, pass_fail, instructor_comment,
        score_knowledge, score_skill, score_attitude, score_artifact,
        regular_score, retest1_score, retest2_score)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(trainee_id, round_num) DO UPDATE SET
       score = excluded.score,
       achievement_level = excluded.achievement_level,
       pass_fail = excluded.pass_fail,
       instructor_comment = excluded.instructor_comment,
       score_knowledge = excluded.score_knowledge,
       score_skill = excluded.score_skill,
       score_attitude = excluded.score_attitude,
       score_artifact = excluded.score_artifact,
       regular_score = excluded.regular_score,
       retest1_score = excluded.retest1_score,
       retest2_score = excluded.retest2_score`,
    [traineeId, roundNum, finalScore, n(achievement_level), s(pass_fail),
     s(instructor_comment) ?? "", n(score_knowledge), n(score_skill), n(score_attitude), n(score_artifact),
     rg, r1, r2],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ ok: true, score: finalScore });
    }
  );
});

/* ── Settings ── */
app.get("/api/settings", (_, res) => {
  db.all("SELECT key, value FROM settings", [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    const obj = {};
    rows.forEach(r => { obj[r.key] = r.value; });
    res.json(obj);
  });
});

app.put("/api/settings", (req, res) => {
  const entries = Object.entries(req.body);
  const stmt = db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)");
  entries.forEach(([k, v]) => stmt.run(k, v));
  stmt.finalize((err) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json({ ok: true });
  });
});

/* ── Instructors ── */
app.get("/api/instructors", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? "SELECT * FROM instructors WHERE course_id=? ORDER BY name"
    : "SELECT * FROM instructors ORDER BY name";
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows);
  });
});

app.post("/api/instructors", (req, res) => {
  const { name, department, position, specialization, status, note, course_id } = req.body;
  if (!name) return res.status(400).json({ message: "이름은 필수입니다." });
  db.run(
    `INSERT INTO instructors (name, department, position, specialization, status, note, course_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [name, department ?? "", position ?? "", specialization ?? "", status ?? "ACTIVE", note ?? "", course_id ?? null],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      db.get("SELECT * FROM instructors WHERE id = ?", [this.lastID], (e, row) => {
        if (e) return res.status(500).json({ message: e.message });
        res.status(201).json(row);
      });
    }
  );
});

app.put("/api/instructors/:id", (req, res) => {
  const { name, department, position, specialization, status, note } = req.body;
  db.run(
    `UPDATE instructors SET name=?, department=?, position=?, specialization=?, status=?, note=?
     WHERE id=?`,
    [name, department ?? "", position ?? "", specialization ?? "", status ?? "ACTIVE", note ?? "", req.params.id],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      if (!this.changes) return res.status(404).json({ message: "교강사를 찾을 수 없습니다." });
      res.json({ ok: true });
    }
  );
});

app.delete("/api/instructors/:id", (req, res) => {
  db.run("DELETE FROM instructors WHERE id=?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "교강사를 찾을 수 없습니다." });
    res.status(204).send();
  });
});

app.delete("/api/trainees/:id", (req, res) => {
  db.run("DELETE FROM trainees WHERE id = ?", [req.params.id], function onDelete(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "훈련생을 찾을 수 없습니다." });
    res.status(204).send();
  });
});

/* ══════════════════════════════════════════════
   훈련과정 (Courses) API
══════════════════════════════════════════════ */

app.get("/api/courses", (_, res) => {
  db.all("SELECT * FROM courses ORDER BY created_at DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    // Attach trainee count
    if (!rows.length) return res.json([]);
    let done = 0;
    const result = new Array(rows.length);
    rows.forEach((row, i) => {
      db.get("SELECT COUNT(*) AS cnt FROM trainees WHERE course_id=?", [row.id], (e, r) => {
        result[i] = { ...row, trainee_count: r?.cnt || 0 };
        if (++done === rows.length) res.json(result);
      });
    });
  });
});

app.post("/api/courses", (req, res) => {
  const { name, org_name, period_start, period_end, description } = req.body;
  if (!name) return res.status(400).json({ message: "과정명은 필수입니다." });
  db.run(
    `INSERT INTO courses (name, org_name, period_start, period_end, description) VALUES (?, ?, ?, ?, ?)`,
    [name, org_name || "", period_start || "", period_end || "", description || ""],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      db.get("SELECT * FROM courses WHERE id=?", [this.lastID], (e, row) => res.status(201).json(row));
    }
  );
});

app.put("/api/courses/:id", (req, res) => {
  const { name, org_name, period_start, period_end, description } = req.body;
  db.run(
    `UPDATE courses SET name=?, org_name=?, period_start=?, period_end=?, description=? WHERE id=?`,
    [name, org_name || "", period_start || "", period_end || "", description || "", req.params.id],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      if (!this.changes) return res.status(404).json({ message: "과정을 찾을 수 없습니다." });
      res.json({ ok: true });
    }
  );
});

app.delete("/api/courses/:id", (req, res) => {
  db.run("DELETE FROM courses WHERE id=?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "과정을 찾을 수 없습니다." });
    res.status(204).send();
  });
});

/* ══════════════════════════════════════════════
   교과목 (Subjects) API
══════════════════════════════════════════════ */

function subjectWithElements(subject, elements) {
  return { ...subject, elements: elements || [] };
}

app.get("/api/subjects", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? "SELECT * FROM subjects WHERE course_id=? ORDER BY sort_order, round_num"
    : "SELECT * FROM subjects ORDER BY sort_order, round_num";
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    if (!rows.length) return res.json([]);
    let done = 0;
    const result = new Array(rows.length);
    rows.forEach((row, i) => {
      db.all("SELECT * FROM subject_elements WHERE subject_id=? ORDER BY sort_order", [row.id], (e2, elems) => {
        result[i] = subjectWithElements(row, elems || []);
        if (++done === rows.length) res.json(result);
      });
    });
  });
});

app.get("/api/subjects/:id", (req, res) => {
  db.get("SELECT * FROM subjects WHERE id=?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ message: err.message });
    if (!row) return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
    db.all("SELECT * FROM subject_elements WHERE subject_id=? ORDER BY sort_order", [row.id], (e2, elems) => {
      res.json(subjectWithElements(row, elems || []));
    });
  });
});

app.post("/api/subjects", (req, res) => {
  const s = req.body;
  db.run(
    `INSERT INTO subjects (round_num, name, is_ncs, ncs_unit_name, ncs_unit_code, eval_method,
       question_count, eval_hours, max_score, exam_date, examiner, row_color, sort_order, course_id,
       subject_type, teaching_method, teaching_method_detail, eval_method_detail, ncs_level, training_hours)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [s.round_num??1, s.name, s.is_ncs?1:0, s.ncs_unit_name??"", s.ncs_unit_code??"",
     s.eval_method??"포트폴리오", s.question_count??0, s.eval_hours??2, s.max_score??100,
     s.exam_date??"", s.examiner??"", s.row_color??"#ffffff", s.sort_order??0, s.course_id??null,
     s.subject_type??"ncs_major", s.teaching_method??"", s.teaching_method_detail??"",
     s.eval_method_detail??"", s.ncs_level??0, s.training_hours??0],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      const subId = this.lastID;
      saveElements(subId, s.elements||[], () => {
        db.get("SELECT * FROM subjects WHERE id=?", [subId], (e2, row) => {
          db.all("SELECT * FROM subject_elements WHERE subject_id=? ORDER BY sort_order", [subId], (e3, elems) => {
            res.status(201).json(subjectWithElements(row, elems||[]));
          });
        });
      });
    }
  );
});

app.put("/api/subjects/:id", (req, res) => {
  const s = req.body;
  db.run(
    `UPDATE subjects SET round_num=?, name=?, is_ncs=?, ncs_unit_name=?, ncs_unit_code=?,
       eval_method=?, question_count=?, eval_hours=?, max_score=?, exam_date=?, examiner=?,
       row_color=?, sort_order=?,
       subject_type=?, teaching_method=?, teaching_method_detail=?, eval_method_detail=?,
       ncs_level=?, training_hours=?
     WHERE id=?`,
    [s.round_num??1, s.name, s.is_ncs?1:0, s.ncs_unit_name??"", s.ncs_unit_code??"",
     s.eval_method??"포트폴리오", s.question_count??0, s.eval_hours??2, s.max_score??100,
     s.exam_date??"", s.examiner??"", s.row_color??"#ffffff", s.sort_order??0,
     s.subject_type??"ncs_major", s.teaching_method??"", s.teaching_method_detail??"",
     s.eval_method_detail??"", s.ncs_level??0, s.training_hours??0,
     req.params.id],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      if (!this.changes) return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
      saveElements(req.params.id, s.elements||[], () => {
        db.get("SELECT * FROM subjects WHERE id=?", [req.params.id], (e2, row) => {
          db.all("SELECT * FROM subject_elements WHERE subject_id=? ORDER BY sort_order", [req.params.id], (e3, elems) => {
            res.json(subjectWithElements(row, elems||[]));
          });
        });
      });
    }
  );
});

app.delete("/api/subjects/:id", (req, res) => {
  db.run("DELETE FROM subjects WHERE id=?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
    res.status(204).send();
  });
});

function saveElements(subjectId, elements, cb) {
  db.run("DELETE FROM subject_elements WHERE subject_id=?", [subjectId], () => {
    if (!elements.length) return cb();
    let done = 0;
    elements.forEach((e, i) => {
      db.run("INSERT INTO subject_elements (subject_id, name, sort_order) VALUES (?,?,?)",
        [subjectId, e.name||e, i], () => { if (++done === elements.length) cb(); });
    });
  });
}

/* ══════════════════════════════════════════════
   9종 평가양식 API
══════════════════════════════════════════════ */

/* ─ Form 1: 교과목 평가개요 ─ */
app.get("/api/subjects/:id/form1", (req, res) => {
  db.get("SELECT * FROM form1_overview WHERE subject_id=?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(row || { subject_id: Number(req.params.id), training_goals:"", equipment:"", eval_considerations:"", area_knowledge:0, area_skill:1, area_attitude:0 });
  });
});
app.put("/api/subjects/:id/form1", (req, res) => {
  const f = req.body; const sid = req.params.id;
  db.run(`INSERT INTO form1_overview (subject_id, training_goals, equipment, eval_considerations, area_knowledge, area_skill, area_attitude)
          VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(subject_id) DO UPDATE SET training_goals=excluded.training_goals,
          equipment=excluded.equipment, eval_considerations=excluded.eval_considerations,
          area_knowledge=excluded.area_knowledge, area_skill=excluded.area_skill, area_attitude=excluded.area_attitude`,
    [sid, f.training_goals??"", f.equipment??"", f.eval_considerations??"", f.area_knowledge?0:1, f.area_skill?1:0, f.area_attitude?0:1],
    (err) => { if (err) return res.status(500).json({ message: err.message }); res.json({ ok:true }); });
});

/* ─ Form 2: 교과목 수행 내용 ─ */
app.get("/api/subjects/:id/form2", (req, res) => {
  db.all("SELECT * FROM form2_performance WHERE subject_id=? ORDER BY sort_order", [req.params.id], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows||[]);
  });
});
app.put("/api/subjects/:id/form2", (req, res) => {
  const sid = req.params.id;
  const items = req.body.items || [];
  db.run("DELETE FROM form2_performance WHERE subject_id=?", [sid], () => {
    if (!items.length) return res.json({ ok:true });
    let done=0;
    items.forEach((item, i) => {
      db.run("INSERT INTO form2_performance (subject_id, element_name, criteria, sort_order) VALUES (?,?,?,?)",
        [sid, item.element_name, item.criteria??"", i], () => { if(++done===items.length) res.json({ok:true}); });
    });
  });
});

/* ─ Form 3: 평가영역 및 문항 ─ */
app.get("/api/subjects/:id/form3", (req, res) => {
  db.all("SELECT * FROM form3_areas WHERE subject_id=? ORDER BY sort_order", [req.params.id], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows||[]);
  });
});
app.put("/api/subjects/:id/form3", (req, res) => {
  const sid = req.params.id; const items = req.body.items||[];
  db.run("DELETE FROM form3_areas WHERE subject_id=?", [sid], () => {
    if (!items.length) return res.json({ ok:true });
    let done=0;
    items.forEach((item, i) => {
      db.run(`INSERT INTO form3_areas (subject_id, element_name, question_link, score_k, score_s, score_a, score_q, total_score, question_count, eval_method, sort_order)
              VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        [sid, item.element_name, item.question_link??"", item.score_k??0, item.score_s??0, item.score_a??0, item.score_q??0, item.total_score??0, item.question_count??0, item.eval_method??"", i],
        () => { if(++done===items.length) res.json({ok:true}); });
    });
  });
});

/* ─ Form 4: 평가문항 개발 ─ */
app.get("/api/subjects/:id/form4", (req, res) => {
  db.get("SELECT * FROM form4_questions WHERE subject_id=?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(row || { subject_id: Number(req.params.id), content: "별도첨부" });
  });
});
app.put("/api/subjects/:id/form4", (req, res) => {
  const sid = req.params.id;
  db.run(`INSERT INTO form4_questions (subject_id, content) VALUES (?,?)
          ON CONFLICT(subject_id) DO UPDATE SET content=excluded.content`,
    [sid, req.body.content??"별도첨부"],
    (err) => { if (err) return res.status(500).json({ message: err.message }); res.json({ ok:true }); });
});

/* ─ Form 5: 평가기준 개발 ─ */
app.get("/api/subjects/:id/form5", (req, res) => {
  const sid = req.params.id;
  db.get("SELECT * FROM form5_criteria WHERE subject_id=?", [sid], (err, row) => {
    if (err) return res.status(500).json({ message: err.message });
    db.all("SELECT * FROM form5_qitems WHERE subject_id=? ORDER BY sort_order", [sid], (e2, items) => {
      res.json({ criteria: row||{subject_id:Number(sid),rm_rating:0,rm_checklist:1,rm_behavior:0,rm_anecdote:0,eval_notes:"",achievement_desc:"",max_artifact:60,max_knowledge:10,max_skill:20,max_attitude:10}, items: items||[] });
    });
  });
});
app.put("/api/subjects/:id/form5", (req, res) => {
  const sid = req.params.id; const { criteria, items } = req.body;
  const c = criteria||{};
  db.run(`INSERT INTO form5_criteria (subject_id, rm_rating, rm_checklist, rm_behavior, rm_anecdote, eval_notes, achievement_desc, max_artifact, max_knowledge, max_skill, max_attitude)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)
          ON CONFLICT(subject_id) DO UPDATE SET rm_rating=excluded.rm_rating, rm_checklist=excluded.rm_checklist,
          rm_behavior=excluded.rm_behavior, rm_anecdote=excluded.rm_anecdote, eval_notes=excluded.eval_notes,
          achievement_desc=excluded.achievement_desc, max_artifact=excluded.max_artifact,
          max_knowledge=excluded.max_knowledge, max_skill=excluded.max_skill, max_attitude=excluded.max_attitude`,
    [sid, c.rm_rating?1:0, c.rm_checklist?1:0, c.rm_behavior?1:0, c.rm_anecdote?1:0,
     c.eval_notes??"", c.achievement_desc??"", c.max_artifact??60, c.max_knowledge??10, c.max_skill??20, c.max_attitude??10],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      const qitems = items||[];
      db.run("DELETE FROM form5_qitems WHERE subject_id=?", [sid], () => {
        if (!qitems.length) return res.json({ ok:true });
        let done=0;
        qitems.forEach((q, i) => {
          db.run("INSERT INTO form5_qitems (subject_id, question_text, criteria_range, max_score, sort_order) VALUES (?,?,?,?,?)",
            [sid, q.question_text, q.criteria_range??"", q.max_score??0, i],
            () => { if(++done===qitems.length) res.json({ok:true}); });
        });
      });
    });
});

/* ─ Form 6: 모범 수행결과 ─ */
app.get("/api/subjects/:id/form6", (req, res) => {
  db.get("SELECT * FROM form6_model WHERE subject_id=?", [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(row || { subject_id: Number(req.params.id), result:"별도첨부", submission:"", storage_url:"" });
  });
});
app.put("/api/subjects/:id/form6", (req, res) => {
  const f = req.body; const sid = req.params.id;
  db.run(`INSERT INTO form6_model (subject_id, result, submission, storage_url) VALUES (?,?,?,?)
          ON CONFLICT(subject_id) DO UPDATE SET result=excluded.result, submission=excluded.submission, storage_url=excluded.storage_url`,
    [sid, f.result??"별도첨부", f.submission??"", f.storage_url??""],
    (err) => { if (err) return res.status(500).json({ message: err.message }); res.json({ ok:true }); });
});

/* ── 재시험 일정 ── */
app.get("/api/subjects/:id/retests", (req, res) => {
  db.all("SELECT * FROM retest_schedules WHERE subject_id=? ORDER BY round_type", [req.params.id], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows||[]);
  });
});
app.post("/api/subjects/:id/retests", (req, res) => {
  const r = req.body; const sid = req.params.id;
  db.run("INSERT INTO retest_schedules (subject_id, round_type, exam_date, exam_time, color, notes) VALUES (?,?,?,?,?,?)",
    [sid, r.round_type??"1차재시", r.exam_date??"", r.exam_time??"", r.color??"#ffcccc", r.notes??""],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      db.get("SELECT * FROM retest_schedules WHERE id=?", [this.lastID], (e2, row) => res.status(201).json(row));
    });
});
app.put("/api/retests/:id", (req, res) => {
  const r = req.body;
  db.run("UPDATE retest_schedules SET round_type=?, exam_date=?, exam_time=?, color=?, notes=? WHERE id=?",
    [r.round_type, r.exam_date??"", r.exam_time??"", r.color??"#ffcccc", r.notes??"", req.params.id],
    function(err) { if(err) return res.status(500).json({message:err.message}); res.json({ok:true}); });
});
app.delete("/api/retests/:id", (req, res) => {
  db.run("DELETE FROM retest_schedules WHERE id=?", [req.params.id], function(err) {
    if(err) return res.status(500).json({message:err.message});
    res.status(204).send();
  });
});

/* ── 성적 부진자 조치 ── */
app.get("/api/subjects/:id/poor-performers", (req, res) => {
  db.all(`SELECT pp.*, t.name AS trainee_name FROM poor_performers pp
          JOIN trainees t ON t.id=pp.trainee_id
          WHERE pp.subject_id=? ORDER BY pp.created_at`, [req.params.id], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows||[]);
  });
});
app.put("/api/subjects/:subId/poor-performers/:traineeId", (req, res) => {
  const r = req.body;
  db.run(`INSERT INTO poor_performers (trainee_id, subject_id, action_taken, remedial_date, remedial_notes)
          VALUES (?,?,?,?,?)
          ON CONFLICT(trainee_id, subject_id) DO UPDATE SET action_taken=excluded.action_taken,
          remedial_date=excluded.remedial_date, remedial_notes=excluded.remedial_notes`,
    [req.params.traineeId, req.params.subId, r.action_taken??"", r.remedial_date??"", r.remedial_notes??""],
    (err) => { if(err) return res.status(500).json({message:err.message}); res.json({ok:true}); });
});

/* ── 엑셀 파싱 데이터로 교과목 자동 생성 ── */
app.post("/api/subjects/import-from-excel", (req, res) => {
  const subjects = req.body.subjects || [];
  if (!subjects.length) return res.json({ created: 0 });
  let created = 0;
  let done = 0;
  const check = () => { if (++done === subjects.length) res.json({ created }); };

  subjects.forEach(s => {
    db.run(
      `INSERT INTO subjects (round_num, name, is_ncs, ncs_unit_name, eval_method, question_count, eval_hours, max_score, exam_date, examiner, sort_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      [s.round_num, s.name, 0, s.ncs_unit||"-", s.eval_method||"포트폴리오",
       s.question_count||0, s.eval_hours||2, s.max_score||100, s.exam_date||"", s.examiner||"", s.round_num],
      function(err) {
        if (err) { check(); return; }
        created++;
        const subId = this.lastID;
        const forms = [];
        // form1
        if (s.form1) {
          forms.push(new Promise(resolve => {
            db.run(`INSERT OR IGNORE INTO form1_overview (subject_id, training_goals, equipment, eval_considerations, area_knowledge, area_skill, area_attitude)
                    VALUES (?,?,?,?,?,?,?)`,
              [subId, s.form1.training_goals||"", s.form1.equipment||"", s.form1.eval_considerations||"", s.form1.area_knowledge?1:0, s.form1.area_skill?1:0, s.form1.area_attitude?1:0],
              () => resolve());
          }));
        }
        Promise.all(forms).then(check);
      }
    );
  });
});

/* ══════════════════════════════════════════════════════
   NCS 자동입력 (ncs.go.kr 검색 + PDF 업로드 파싱)
══════════════════════════════════════════════════════ */

const NCS_M_ORIGIN = "https://m.ncs.go.kr";

/* multer – PDF 업로드용 (메모리 저장) */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    cb(null, file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf"));
  },
});

/* 범용 HTTP(S) fetch – redirect 따라가기, binary 지원, 쿠키 처리 */
function fetchUrl(urlStr, opts = {}, _redirects = 0) {
  if (_redirects > 5) return Promise.reject(new Error("너무 많은 리다이렉트"));
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const lib = parsed.protocol === "https:" ? https : http;
    const bodyBuf = opts.body ? Buffer.from(opts.body, "utf-8") : null;
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120",
      "Accept-Language": "ko-KR,ko;q=0.9",
      "Accept": opts.binary
        ? "application/pdf,application/octet-stream,*/*"
        : "text/html,application/xhtml+xml,*/*;q=0.8",
      ...(opts.headers || {}),
    };
    if (opts.cookies) headers["Cookie"] = opts.cookies;
    if (bodyBuf) headers["Content-Length"] = bodyBuf.length;
    const reqOpts = {
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: opts.method || "GET",
      headers,
      timeout: 20000,
    };
    const req = lib.request(reqOpts, (res) => {
      const setCookie = res.headers["set-cookie"];
      if (setCookie && opts.cookieJar) {
        setCookie.forEach(c => {
          const kv = c.split(";")[0].trim();
          const eq = kv.indexOf("=");
          if (eq > 0) opts.cookieJar[kv.slice(0, eq)] = kv.slice(eq + 1);
        });
      }
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
        res.resume(); // consume redirect body
        const loc = res.headers.location;
        if (!loc) return reject(new Error("리다이렉트 위치 없음"));
        const next = loc.startsWith("http") ? loc : `${parsed.origin}${loc}`;
        const newCookies = opts.cookieJar
          ? Object.entries(opts.cookieJar).map(([k,v]) => `${k}=${v}`).join("; ")
          : opts.cookies;
        return fetchUrl(next, { ...opts, cookies: newCookies, body: undefined, method: "GET" }, _redirects + 1)
          .then(resolve).catch(reject);
      }
      const chunks = [];
      res.on("data", c => chunks.push(c));
      res.on("end", () => {
        const buf = Buffer.concat(chunks);
        resolve(opts.binary ? buf : buf.toString("utf-8"));
      });
      res.on("error", reject);
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("HTTP 요청 타임아웃")); });
    req.on("error", reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

/* NCS 모바일 세션 + 키워드 검색 → fn_view 파라미터 목록 반환 */
async function searchNcsUnits(query) {
  const cookieJar = {};

  // 1. 세션 획득
  await fetchUrl(`${NCS_M_ORIGIN}/mobile/index.do`, { cookieJar });
  const sessionCookie = Object.entries(cookieJar).map(([k,v]) => `${k}=${v}`).join("; ");

  // 2. 키워드 검색
  const body = new URLSearchParams({
    searchKeyword: query,
    pageUseYn: "Y",
    pageIndex: "0",
    keywordSearchSday: "",
    keywordSearchEday: "",
  }).toString();

  const html = await fetchUrl(`${NCS_M_ORIGIN}/unity/th03/selectKeywordSearch.do`, {
    method: "POST",
    body,
    cookies: sessionCookie,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "Referer": `${NCS_M_ORIGIN}/unity/th03/ncsSearchMain.do?tabNo=1`,
    },
  });

  // fn_view('SVC...', '20', '01', '02', '02', '11', '2001020211_23v6', 'true') 파싱
  const results = [];
  const fnViewRe = /fn_view\('([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'(true|false)'\)/g;
  const $ = cheerioLoad(html);
  const seen = new Set();

  $("[onclick]").each((_, el) => {
    const oc = $(el).attr("onclick") || "";
    fnViewRe.lastIndex = 0;
    let m;
    while ((m = fnViewRe.exec(oc)) !== null) {
      const key = `${m[7]}_${m[8]}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          dutySvcNo: m[1], ncsLclasCd: m[2], ncsMclasCd: m[3], ncsSclasCd: m[4],
          ncsSubdCd: m[5], ncsClCd: m[7], doCompeUnit: m[8],
          label: $(el).text().trim(),
        });
      }
    }
  });

  // 전체 HTML에서도 파싱 (onclick 속성 외의 방식)
  fnViewRe.lastIndex = 0;
  const allText = $.html();
  let m2;
  while ((m2 = fnViewRe.exec(allText)) !== null) {
    const key = `${m2[7]}_${m2[8]}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({
        dutySvcNo: m2[1], ncsLclasCd: m2[2], ncsMclasCd: m2[3], ncsSclasCd: m2[4],
        ncsSubdCd: m2[5], ncsClCd: m2[7], doCompeUnit: m2[8],
        label: "",
      });
    }
  }

  return { results, sessionCookie };
}

/* NCS 능력단위 목록 조회 (getCompeUnit.do) */
async function getNcsCompeUnits(dutySvcNo, ncsLclasCd, ncsMclasCd, ncsSclasCd, ncsSubdCd, cookies) {
  const url = `${NCS_M_ORIGIN}/unity/th03/getCompeUnit.do?dutySvcNo=${encodeURIComponent(dutySvcNo)}&ncsLclasCd=${ncsLclasCd}&ncsMclasCd=${ncsMclasCd}&ncsSclasCd=${ncsSclasCd}&ncsSubdCd=${ncsSubdCd}`;
  const json = await fetchUrl(url, { cookies });
  try {
    return JSON.parse(json).data || [];
  } catch {
    return [];
  }
}

/* NCS 세분류 목록 조회 (getSubdCd.do) */
async function getNcsSubdList(ncsLclasCd, ncsMclasCd, ncsSclasCd, cookies) {
  const url = `${NCS_M_ORIGIN}/unity/th03/getSubdCd.do?ncsLclasCd=${ncsLclasCd}&ncsMclasCd=${ncsMclasCd}&ncsSclasCd=${ncsSclasCd}`;
  const json = await fetchUrl(url, { cookies });
  try {
    return JSON.parse(json).data || [];
  } catch {
    return [];
  }
}

/*
 * NCS/학습모듈 코드 파싱
 * 지원 형식:
 *   LM2001020707_19v3  → { type:"LM", ncsLclasCd:"20", ncsMclasCd:"01", ncsSclasCd:"02", ncsSubdCd:"07", unitSeq:"07", version:"19v3", baseCode:"2001020707_19v3" }
 *   2001020707_19v3   → { type:"NCS", ... }
 *   20010207_19v3     → 8자리 (서브 단위 없음) 지원
 */
function parseNcsCode(raw) {
  const s = raw.trim();
  const isLM = /^LM/i.test(s);
  const digits = isLM ? s.slice(2) : s;

  // 패턴: AABBCCDDEE_VVvN  (각 2자리 5개 + 버전)
  const m = digits.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})_(\d{2}v\d+)$/);
  if (!m) return null;

  return {
    type: isLM ? "LM" : "NCS",
    ncsLclasCd: m[1],
    ncsMclasCd: m[2],
    ncsSclasCd: m[3],
    ncsSubdCd:  m[4],
    unitSeq:    m[5],
    version:    m[6],
    baseCode:   digits,
  };
}

/* 코드로 NCS 능력단위 직접 조회 */
async function lookupByCode(parsed, cookies) {
  // 세분류 목록에서 dutySvcNo 획득
  const subdList = await getNcsSubdList(parsed.ncsLclasCd, parsed.ncsMclasCd, parsed.ncsSclasCd, cookies);
  const subd = subdList.find(s => s.ncsSubdCd === parsed.ncsSubdCd);
  if (!subd) return null;

  const units = await getNcsCompeUnits(subd.dutySvcNo, parsed.ncsLclasCd, parsed.ncsMclasCd, parsed.ncsSclasCd, parsed.ncsSubdCd, cookies);
  // 정확히 일치하는 ncsClCd 또는 unitSeq로 검색
  const unit = units.find(u => u.ncsClCd === parsed.baseCode)
            || units.find(u => u.ncsCompeUnitCd === parsed.unitSeq);

  if (!unit) return null;
  return { unit, subd };
}

/* PDF 버퍼 → 텍스트 추출 (pdf-parse v2 API) */
async function extractPdfText(pdfBuf) {
  const parser = new PDFParse({ data: pdfBuf });
  const result = await Promise.race([
    parser.getText(),
    new Promise((_, reject) => setTimeout(() => reject(new Error("PDF 파싱 타임아웃 (30초)")), 30000)),
  ]);
  return result.text || "";
}

/* NCS PDF 텍스트 → 구조화된 데이터 파싱 */
function parseNcsText(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const full = lines.join("\n");

  /* ── 헬퍼 ── */
  const between = (start, end) => {
    const si = full.indexOf(start);
    if (si === -1) return "";
    const ei = end ? full.indexOf(end, si + start.length) : full.length;
    return ei === -1 ? full.slice(si + start.length) : full.slice(si + start.length, ei);
  };
  const listItems = (section) =>
    section.split("\n")
      .map(l => l.replace(/^[•·▪▸\-–—]\s*/, "").replace(/^\d+\.\s*/, "").trim())
      .filter(l => l.length > 3);

  /* ── 능력단위 기본 정보 ── */
  const unitNameLine = lines.find(l => l.match(/능력단위\s*명칭|능력단위명/));
  const unitName = unitNameLine ? unitNameLine.replace(/능력단위\s*명칭?\s*[:：]?\s*/, "").trim() : "";

  const unitDefSection = between("능력단위 정의", "능력단위 요소");
  const unitDef = unitDefSection.trim().replace(/\s+/g, " ").slice(0, 800);

  /* ── 능력단위 요소 목록 ── */
  const elementSection = between("능력단위 요소", "적용범위");
  const elements = [];
  // 패턴: "1.1 XXX하기" 또는 "1-1 XXX하기"
  const elRegex = /\d+[.\-]\d+\s+(.{3,40}하기)/g;
  let em;
  while ((em = elRegex.exec(elementSection || full)) !== null) {
    const name = em[1].trim();
    if (!elements.includes(name)) elements.push(name);
  }

  /* ── 수행준거 (요소별 파싱) ── */
  const form2Items = elements.map(elName => {
    // 요소명 앞뒤의 텍스트 블록에서 수행준거 추출
    const elIdx = full.indexOf(elName);
    if (elIdx === -1) return { element_name: elName, criteria: "" };
    const block = full.slice(elIdx, elIdx + 2000);
    const criSection = between("수행준거", "지식", ) ;
    const criInBlock = (() => {
      const si = block.indexOf("수행준거");
      const ei = block.indexOf("지식", si);
      if (si === -1) return "";
      return ei === -1 ? block.slice(si + 4, si + 1000) : block.slice(si + 4, ei);
    })();
    const criLines = criInBlock.split("\n")
      .map(l => l.replace(/^\d+\.\d+\.\d+\s*/, "").trim())
      .filter(l => l.length > 5 && !l.match(/^[가-힣]{1,4}$/));
    return { element_name: elName, criteria: criLines.join("\n") };
  });

  /* ── 지식 / 기술 / 태도 ── */
  const kasSection = between("작업자 지식·기술·태도", "자료 및 관련 서류") ||
                     between("지식·기술·태도", "자료 및 관련 서류") ||
                     between("지식·기술·태도", "장비 및 도구") || "";

  const kSection = between("지식", "기술") || between("지식", "기능");
  const sSection = between("기술", "태도") || between("기능", "태도");
  const aSection = between("태도", "자료") || between("태도", "장비");

  const kItems = listItems(kSection || kasSection);
  const sItems = listItems(sSection);
  const aItems = listItems(aSection);

  /* ── 장비 및 도구 ── */
  const equipSection = between("장비 및 도구", "평가지침") || between("장비 및 도구", "직업기초") || "";
  const equipment = listItems(equipSection).join("\n");

  /* ── 평가지침 ── */
  const evalSection = between("평가지침", "직업기초능력") || between("평가지침", "개발") || "";
  const evalNotes = evalSection.trim().replace(/\s+/g, " ").slice(0, 1000);

  /* ── 반환 ── */
  return {
    unit_name: unitName,
    elements,                           // SubjectManager elements 목록
    form1: {
      training_goals: unitDef,
      equipment,
      area_knowledge: kItems.length > 0 ? 1 : 1,
      area_skill:     sItems.length > 0 ? 1 : 1,
      area_attitude:  aItems.length > 0 ? 1 : 1,
    },
    form2: form2Items,                  // 수행준거
    form3: elements.map(el => ({       // 평가영역 기본 뼈대
      element_name: el,
      question_link: "",
      score_k: Math.round(100 / Math.max(elements.length, 1) * 0.1),
      score_s: Math.round(100 / Math.max(elements.length, 1) * 0.6),
      score_a: Math.round(100 / Math.max(elements.length, 1) * 0.1),
      score_q: Math.round(100 / Math.max(elements.length, 1) * 0.2),
      total_score: Math.round(100 / Math.max(elements.length, 1)),
      question_count: 1,
      eval_method: "포트폴리오",
    })),
    form5_criteria: {
      eval_notes: evalNotes,
    },
    knowledge_items: kItems,
    skill_items: sItems,
    attitude_items: aItems,
  };
}

/* ── NCS 키워드 검색 엔드포인트 ── */
app.post("/api/ncs-search", async (req, res) => {
  const { query } = req.body;
  if (!query?.trim()) return res.status(400).json({ message: "검색어를 입력하세요." });

  try {
    const { results } = await searchNcsUnits(query.trim());
    // 중복 제거 후 능력단위(doCompeUnit=true)만 반환
    const units = results.filter(r => r.doCompeUnit === "true").slice(0, 20).map(r => ({
      ncsClCd: r.ncsClCd,
      dutySvcNo: r.dutySvcNo,
      ncsLclasCd: r.ncsLclasCd,
      ncsMclasCd: r.ncsMclasCd,
      ncsSclasCd: r.ncsSclasCd,
      ncsSubdCd: r.ncsSubdCd,
      label: r.label,
    }));
    res.json({ ok: true, units });
  } catch (err) {
    console.error("[NCS search error]", err.message);
    res.status(500).json({ message: `검색 실패: ${err.message}` });
  }
});

/* ── NCS PDF 업로드 → 파싱 → 자동입력 데이터 반환 ── */
app.post("/api/ncs-pdf-parse", upload.single("pdf"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "PDF 파일을 첨부하세요." });
  try {
    const pdfText = await extractPdfText(req.file.buffer);
    if (!pdfText || pdfText.length < 50) {
      return res.status(422).json({ message: "PDF에서 텍스트를 추출할 수 없습니다. 스캔본이면 OCR이 필요합니다." });
    }
    const parsed = parseNcsText(pdfText);
    res.json({ ok: true, ...parsed });
  } catch (err) {
    console.error("[NCS PDF parse error]", err.message);
    res.status(500).json({ message: `PDF 파싱 실패: ${err.message}` });
  }
});

/* ── NCS 자동입력 (구버전 호환 – 검색만 수행, PDF 없이 단위 정보 반환) ── */
app.post("/api/ncs-autofill", async (req, res) => {
  const { ncs_unit_code, ncs_unit_name } = req.body;
  const query = (ncs_unit_code || ncs_unit_name || "").trim();
  if (!query) return res.status(400).json({ message: "NCS 코드 또는 능력단위명을 입력하세요." });

  try {
    let resolvedUnit = null;
    let resolvedDutySvcNo = null;
    let sessionCookie = null;

    // 1) NCS/LM 코드 형식인지 먼저 확인
    const parsed = parseNcsCode(query);
    if (parsed) {
      const cookieJar = {};
      await fetchUrl(`${NCS_M_ORIGIN}/mobile/index.do`, { cookieJar });
      sessionCookie = Object.entries(cookieJar).map(([k,v]) => `${k}=${v}`).join("; ");

      const found = await lookupByCode(parsed, sessionCookie);
      if (found) {
        resolvedUnit = found.unit;
        resolvedDutySvcNo = found.subd.dutySvcNo;
      }
    }

    // 2) 코드 조회 실패 또는 일반 텍스트 → 키워드 검색
    if (!resolvedUnit) {
      const { results, sessionCookie: sc } = await searchNcsUnits(query);
      sessionCookie = sc;
      const unitResult = results.find(r => r.doCompeUnit === "true") || results[0];

      if (!unitResult) {
        return res.status(404).json({
          message: `"${query}"에 해당하는 NCS 능력단위를 찾을 수 없습니다. 능력단위명을 더 구체적으로 입력하거나 PDF를 직접 업로드하세요.`,
        });
      }

      const units = await getNcsCompeUnits(
        unitResult.dutySvcNo, unitResult.ncsLclasCd, unitResult.ncsMclasCd,
        unitResult.ncsSclasCd, unitResult.ncsSubdCd, sessionCookie
      );
      resolvedUnit = units.find(u => u.ncsClCd === unitResult.ncsClCd) || units[0] || unitResult;
      resolvedDutySvcNo = unitResult.dutySvcNo;
    }

    res.json({
      ok: true,
      unit_name: resolvedUnit?.compeUnitName || resolvedUnit?.label || query,
      ncsClCd: resolvedUnit?.ncsClCd,
      dutySvcNo: resolvedDutySvcNo,
      elements: [],
      form1: { training_goals: "", equipment: "", area_knowledge: 1, area_skill: 1, area_attitude: 1 },
      form2: [],
      form3: [],
      form5_criteria: { eval_notes: "" },
      _hint: "PDF를 직접 업로드하면 수행준거, 훈련목표 등 상세 내용이 자동으로 채워집니다.",
    });
  } catch (err) {
    console.error("[NCS autofill error]", err.message);
    res.status(500).json({ message: `NCS 검색 실패: ${err.message}` });
  }
});

/* ══════════════════════════════════════════════════════════
   HRD-Net 통합심사 신청정보 PDF 파싱 / 과정 일괄 생성
   ══════════════════════════════════════════════════════════ */

/**
 * HRD-Net PDF에서 추출한 텍스트를 파싱하여
 * { course, subjects, instructors, facilities, equipment, textbooks } 구조로 반환
 */
function parseHrdnetText(rawText) {
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const full  = lines.join("\n");

  const isPageMarker = (l) =>
    /^--\s+\d+\s+of\s+\d+\s+--|^페이지번호\s*:|^출력일자\s*:|^\/\s+\//.test(l);

  /* ── 기관명 ── */
  let orgName = "";
  for (const l of lines) {
    if (!l.includes("훈련기관명")) continue;
    const after = l.replace(/.*훈련기관명\s*/, "").split(/\s{2,}|\t|훈련기관번호/)[0].trim();
    if (after) { orgName = after; break; }
  }

  /* ── 과정명 ── */
  let courseName = "";
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes("훈련과정명")) continue;
    const after = lines[i].replace(/.*훈련과정명\s*/, "").split(/\t/)[0].trim();
    courseName = after || (lines[i + 1] || "").trim();
    if (courseName) break;
  }

  /* ── 훈련 메타 정보 ── */
  const levelMatch  = full.match(/훈련수준\s+Level\s*(\d)/i);
  const hoursMatch  = full.match(/집체\s*훈련시간\s+(\d+)\s*시간/);
  const trainingLevel = levelMatch ? levelMatch[1] : "";
  const totalHours    = hoursMatch ? hoursMatch[1] : "";

  let ncsJob = "";
  const ncsJobLine = lines.find(l => /NCS\s*직종.*세분류/.test(l));
  if (ncsJobLine) ncsJob = ncsJobLine.replace(/.*NCS\s*직종[^[]*/, "").trim().split("\n")[0];

  const descParts = [];
  if (ncsJob)        descParts.push(`NCS직종: ${ncsJob}`);
  if (trainingLevel) descParts.push(`훈련수준: Level ${trainingLevel}`);
  if (totalHours)    descParts.push(`집체훈련시간: ${totalHours}시간`);

  /* ══════════════════════════════════════════════════════
     Phase 1 : 교과편성연계표 — NCS 교과 + 비NCS 교과 파싱
     교과 구분 추적: ncs_liberal / ncs_major / non_ncs_theory / non_ncs_practice
  ══════════════════════════════════════════════════════ */
  const subjects   = [];
  const seenCodes  = new Set();
  const bracketedCodeRe = /\[(\d{10}_\d{2}v\d+)\]/;
  const unitRe = /^([\w가-힣()\/ +·&\-]+?)\s+([1-8])\s+(\d{1,4})(?:\s|$)/;

  let inCurriculum    = false;
  let subjectType     = "ncs_major";
  let nonNcsCurrent   = null;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (isPageMarker(line)) continue;

    /* 교과편성연계표 섹션 진입/탈출 */
    if (/^■\s*교과편성연계표/.test(line) || line === "■ 교과편성연계표") {
      inCurriculum = true; continue;
    }
    if (/^■/.test(line) && !/교과편성연계표/.test(line)) {
      inCurriculum = false;
    }
    if (!inCurriculum) continue;

    /* 교과 구분 마커 */
    if (line === "NCS 소양교과")           { subjectType = "ncs_liberal";      continue; }
    if (line === "NCS 전공교과")           { subjectType = "ncs_major";         continue; }
    if (/^비\s*NCS\s*교과\s*\(이론\)/.test(line)) { subjectType = "non_ncs_theory";   continue; }
    if (/^비\s*NCS\s*교과\s*\(실기\)/.test(line)) { subjectType = "non_ncs_practice"; continue; }

    /* NCS 능력단위 코드 행 */
    const cm = bracketedCodeRe.exec(line);
    if (cm && (subjectType === "ncs_liberal" || subjectType === "ncs_major")) {
      const code = cm[1];
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);

      const afterCode = line.slice(line.indexOf(cm[0]) + cm[0].length).trim();
      const combined  = afterCode + " " + (lines[li + 1] || "");
      let row = unitRe.exec(afterCode) || unitRe.exec(combined);
      if (!row) {
        const c3 = combined + " " + (lines[li + 2] || "");
        row = unitRe.exec(c3);
      }
      if (row) {
        const unitName = row[1].trim();
        subjects.push({
          round_num: subjects.length + 1, name: unitName,
          is_ncs: true, ncs_unit_name: unitName, ncs_unit_code: code,
          eval_method: "포트폴리오", ncs_level: parseInt(row[2]),
          training_hours: parseInt(row[3]), sort_order: subjects.length,
          subject_type: subjectType, teaching_method: "",
          teaching_method_detail: "", eval_method_detail: "",
        });
      }
      continue;
    }

    /* 비NCS 교과 행 파싱 */
    if (subjectType === "non_ncs_theory" || subjectType === "non_ncs_practice") {
      if (/^교과목\s+단원|^시간\s+훈련교|^등록된\s+비NCS|^총\s+훈련시간/.test(line)) {
        if (/^총\s+훈련시간/.test(line) && nonNcsCurrent) {
          subjects.push(nonNcsCurrent); nonNcsCurrent = null;
        }
        continue;
      }
      if (/^\d+\.\s/.test(line) || /\[\d+\]/.test(line)) continue;
      if (/^[가-힣]+교과$/.test(line)) continue; // 재량교과 등 카테고리

      /* 독립 숫자 = 편성시간 → 현재 교과 완성 */
      if (/^\d{1,3}$/.test(line) && nonNcsCurrent) {
        nonNcsCurrent.training_hours = parseInt(line);
        subjects.push(nonNcsCurrent); nonNcsCurrent = null;
        continue;
      }
      /* 순수 한글 → 교과목명 후보 */
      if (/^[가-힣\s]+$/.test(line) && line.length >= 2) {
        if (nonNcsCurrent) subjects.push(nonNcsCurrent);
        nonNcsCurrent = {
          round_num: 0, name: line.trim(), is_ncs: false,
          ncs_unit_name: line.trim(), ncs_unit_code: "",
          eval_method: "포트폴리오", ncs_level: 0, training_hours: 0,
          sort_order: 0, subject_type: subjectType,
          teaching_method: "", teaching_method_detail: "", eval_method_detail: "",
        };
      }
    }
  }
  if (nonNcsCurrent) subjects.push(nonNcsCurrent);

  /* round_num / sort_order 재부여 */
  subjects.forEach((s, i) => { s.round_num = i + 1; s.sort_order = i; });

  /* ══════════════════════════════════════════════════════
     Phase 2 : 교수학습방법과 평가방법 매핑
     행 형식: NCS 전공교과  <단위명>  혼합형  강의법+훈련생 실습  <평가방법>
     멀티라인: 단위명이 줄바꿈될 경우 다음 줄과 합침
  ══════════════════════════════════════════════════════ */
  {
    const evalMethodRe = /(문제해결시나리오|포트폴리오|지필평가|작업장\s*평가|구술평가|관찰평가)\s*$/;
    const teachingKwRe = /(혼합형|단독강의|현장훈련\S*)/;
    const teachMap = {};

    for (let li = 0; li < lines.length; li++) {
      if (isPageMarker(lines[li])) continue;
      let line = lines[li];
      if (!/^NCS\s+(전공|소양)교과\s+/.test(line) && !/^비\s*NCS\s*교과/.test(line)) continue;

      /* 혼합형 키워드 없으면 다음 줄과 합침 */
      if (!teachingKwRe.test(line)) {
        const next = lines[li + 1] || "";
        if (teachingKwRe.test(next)) line = line + " " + next;
        else continue;
      }
      if (!evalMethodRe.test(line)) continue;

      const evalM = evalMethodRe.exec(line);
      const evalDetail = evalM[1];
      const evalMethod = evalDetail === "문제해결시나리오" ? "포트폴리오" : evalDetail;

      /* 교과구분 제거 → unitName + method + detail 추출 */
      let rest = line
        .replace(/^NCS\s+(전공|소양)교과\s+/, "")
        .replace(/^비\s*NCS\s*교과\([^)]*\)\s+/, "");

      const kwM = teachingKwRe.exec(rest);
      if (!kwM) continue;

      const unitName = rest.slice(0, kwM.index).trim();
      const method   = kwM[1];
      const afterKw  = rest.slice(kwM.index + kwM[0].length).trim();
      const evalIdx  = afterKw.lastIndexOf(evalDetail);
      const detail   = evalIdx > 0 ? afterKw.slice(0, evalIdx).trim() : "";

      teachMap[unitName] = { teaching_method: method, teaching_method_detail: detail, eval_method: evalMethod, eval_method_detail: evalDetail };
    }

    /* 교과목에 교수방법 적용 — 공백 제거 후 퍼지 매칭으로 줄바꿈 분리된 이름 처리 */
    const teachMapNoSp = Object.fromEntries(
      Object.entries(teachMap).map(([k, v]) => [k.replace(/\s+/g, ""), v])
    );
    for (const sub of subjects) {
      const key     = sub.name || sub.ncs_unit_name;
      const keyNoSp = key.replace(/\s+/g, "");
      const tm = teachMap[key] || teachMapNoSp[keyNoSp];
      if (!tm) continue;
      sub.teaching_method        = tm.teaching_method;
      sub.teaching_method_detail = tm.teaching_method_detail;
      sub.eval_method            = tm.eval_method;
      sub.eval_method_detail     = tm.eval_method_detail;
    }
  }

  /* ══════════════════════════════════════════════════════
     Phase 3 : 훈련교·강사 파싱
     행 형식: 1  조성현  [200102]정보기술개발  6  98
  ══════════════════════════════════════════════════════ */
  const instructors = [];
  {
    const instrStart = lines.findIndex(l => /^■/.test(l) && l.includes("훈련교") && l.includes("강사"));
    if (instrStart !== -1) {
      for (let i = instrStart + 1; i < lines.length; i++) {
        if (/^■/.test(lines[i])) break;
        if (isPageMarker(lines[i])) continue;
        const m = lines[i].match(/^(\d+)\s+(\S+)\s+\[(\d+)\]([\w가-힣]+)\s+(\d+)\s+([\d.]+)/);
        if (m) {
          instructors.push({
            name: m[2], department: m[4], specialization: m[3],
            note: `변경회차: ${m[5]}, 평가점수: ${m[6]}`, status: "ACTIVE",
          });
        }
      }
    }
  }

  /* ══════════════════════════════════════════════════════
     Phase 4 : 훈련시설 파싱
     행 형식: 1 실습겸용강의실 별관 201호(강의실 겸용 컴퓨터실) 45.0㎡ 2.2㎡ 임차
  ══════════════════════════════════════════════════════ */
  const facilities = [];
  {
    const facStart = lines.findIndex(l => /^■\s*훈련시설/.test(l));
    if (facStart !== -1) {
      for (let i = facStart + 1; i < lines.length; i++) {
        const l = lines[i];
        if (/^■/.test(l)) break;
        if (isPageMarker(l) || /^연번\s+시설/.test(l)) continue;
        const m = l.match(/^(\d+)\s+([\w가-힣]+)\s+(.+?)\s+([\d.]+)㎡\s+([\d.]+)㎡\s+(임차|자가)\s*$/);
        if (m) {
          facilities.push({
            num: parseInt(m[1]), facility_type: m[2], name: m[3].trim(),
            area: parseFloat(m[4]), per_person_area: parseFloat(m[5]),
            is_rented: m[6] === "임차" ? 1 : 0, sort_order: facilities.length,
          });
        }
      }
    }
  }

  /* ══════════════════════════════════════════════════════
     Phase 5 : 훈련장비 파싱 (멀티라인 행 누적)
     행 시작: \d+\s+(공용|전용)\s+
     열 순서: 연번 구분 장비명 모델명 [제조일자] 보유량 설치장소
  ══════════════════════════════════════════════════════ */
  const equipment = [];
  {
    function parseEquipRow(text) {
      text = text.replace(/\s+/g, " ").trim();
      const m = text.match(/^(\d+)\s+(공용|전용)\s+(.*)/s);
      if (!m) return null;
      const num = parseInt(m[1]), shared = m[2];
      let rest = m[3].trim();
      /* 설치장소: 마지막 한국어 시작 세그먼트 앞의 수량 */
      const locM = rest.match(/\s+(\d{1,3})\s+([가-힣]\S*(?:\s+\S+)*)$/);
      if (!locM) return { num, shared, name: rest, quantity: null, location: "", manufacture_date: "" };
      const quantity = parseInt(locM[1]);
      const location = locM[2].trim();
      rest = rest.slice(0, rest.length - locM[0].length);
      /* 제조일자(8자리 선택) */
      let manufacture_date = "";
      const dateM = rest.match(/\s+(\d{8})\s*$/);
      if (dateM) { manufacture_date = dateM[1]; rest = rest.slice(0, rest.length - dateM[0].length); }
      return { num, shared, name: rest.trim(), quantity, location, manufacture_date };
    }

    let buf = null, inEquip = false;
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      if (/^■\s*훈련장비/.test(l)) { inEquip = true; continue; }
      if (!inEquip) continue;
      if (isPageMarker(l) || /^■\s*훈련장비/.test(l) || /^연번\s+구분\s+장비명/.test(l)) continue;
      if (/^장비\s*관련\s*보충/.test(l) || (/^■/.test(l) && !/^■\s*훈련장비/.test(l))) {
        inEquip = false;
        if (buf) { const p = parseEquipRow(buf); if (p) equipment.push(p); buf = null; }
        continue;
      }
      if (/^\d+\s+(공용|전용)\s+/.test(l)) {
        if (buf) { const p = parseEquipRow(buf); if (p) equipment.push(p); }
        buf = l;
      } else if (buf) {
        buf += " " + l;
      }
    }
    if (buf) { const p = parseEquipRow(buf); if (p) equipment.push(p); }
  }

  /* ══════════════════════════════════════════════════════
     Phase 6 : 훈련교재 파싱 (멀티라인 행 누적)
     열 순서: 연번 구분 교재명 저자 출판사 발행일자 교재가격
  ══════════════════════════════════════════════════════ */
  const textbooks = [];
  {
    function parseTextRow(text) {
      text = text.replace(/\s+/g, " ").trim();
      /* 저자 접미사 정규화 (줄바꿈으로 분리된 경우) */
      text = text
        .replace(/저\s*자\s*\(\s*글\s*\)/g, "저자(글)")
        .replace(/지\s+음/g, "지음")
        .replace(/번\s+역/g, "번역");

      const m = text.match(/^(\d+)\s+(시중교재|부교재|주교재|보조교재|자체교재)\s+(.*)/s);
      if (!m) return null;
      const num = parseInt(m[1]), book_type = m[2];
      let rest = m[3].trim();

      /* 가격 (마지막 숫자, 쉼표 포함) */
      const priceM = rest.match(/\s+([\d,]+)\s*$/);
      const price  = priceM ? parseInt(priceM[1].replace(/,/g, "")) : 0;
      if (priceM) rest = rest.slice(0, rest.length - priceM[0].length).trim();

      /* 발행일자 */
      const dateM = rest.match(/(\d{4}-\d{2}-\d{2})/);
      const publish_date = dateM ? dateM[1] : "";
      let title = rest, author = "", publisher = "";

      if (dateM) {
        const beforeDate = rest.slice(0, rest.indexOf(dateM[0])).trim();
        /* 출판사 = 발행일 직전 토큰 */
        const tokens = beforeDate.split(/\s+/);
        publisher = tokens.pop() || "";
        let ta = tokens.join(" ").trim();

        /* 저자 = 출판사와 같은 기관인 경우 */
        const taTokens = ta.split(/\s+/);
        if (taTokens[taTokens.length - 1] === publisher) {
          author = publisher;
          title  = taTokens.slice(0, -1).join(" ");
        } else {
          /* 저자 접미사 패턴 — 순수 한국어 이름(쉼표 구분)만 저자로 인정 */
          const authorRe = /([가-힣]+(?:\s*[,，]\s*[가-힣]+)*)\s+(지음|저자\(글\)(?:\s*·\s*[가-힣]+\s+번역)?|저자(?:\(글\))?|번역)\s*$/;
          const aM = authorRe.exec(ta);
          if (aM) {
            /* 단일 1-2자 한글 = 외국인 성(姓)만 매칭된 경우 → 앞 토큰(이름)도 포함 */
            let nameStart = aM.index;
            if (!/[,，]/.test(aM[1]) && aM[1].length <= 2) {
              const before = ta.slice(0, aM.index).trimEnd();
              const prevM = before.match(/([가-힣]+)\s*$/);
              if (prevM) nameStart = before.lastIndexOf(prevM[1]);
            }
            author = ta.slice(nameStart, aM.index + aM[0].length).trim();
            title  = ta.slice(0, nameStart).trim();
          } else {
            /* 접미사 없는 저자: 마지막 순수 한글 2-4자 토큰을 저자로 처리 */
            const lastKorM = ta.match(/\s+([가-힣]{2,4})\s*$/);
            if (lastKorM) {
              author = lastKorM[1];
              title  = ta.slice(0, ta.length - lastKorM[0].length).trim();
            } else {
              title = ta;
            }
          }
        }
      }

      return { num, book_type, title, author, publisher, publish_date, price };
    }

    let buf = null, inText = false;
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      if (/^■\s*훈련교재/.test(l)) { inText = true; continue; }
      if (!inText) continue;
      if (isPageMarker(l) || /^■\s*훈련교재/.test(l) || /^연번\s+구분\s+교재명/.test(l)) continue;
      if (/^■/.test(l) && !/^■\s*훈련교재/.test(l)) {
        inText = false;
        if (buf) { const p = parseTextRow(buf); if (p) textbooks.push(p); buf = null; }
        continue;
      }
      if (/^\d+\s+(시중교재|부교재|주교재|보조교재|자체교재)(\s+|$)/.test(l)) {
        if (buf) { const p = parseTextRow(buf); if (p) textbooks.push(p); }
        buf = l;
      } else if (buf) {
        buf += " " + l;
      }
    }
    if (buf) { const p = parseTextRow(buf); if (p) textbooks.push(p); }
  }

  return {
    course: {
      name:        courseName,
      org_name:    orgName,
      description: descParts.join(" | "),
    },
    subjects,
    instructors,
    facilities,
    equipment,
    textbooks,
  };
}

/* POST /api/hrdnet-pdf-debug  — 원시 텍스트 라인 덤프 (개발용) */
app.post("/api/hrdnet-pdf-debug", upload.single("pdf"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "PDF 필요" });
  const text  = await extractPdfText(req.file.buffer);
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const q     = (req.query.q || "").toLowerCase();
  const out   = q ? lines.filter(l => l.toLowerCase().includes(q)) : lines;
  res.json(out);
});

/* POST /api/hrdnet-pdf-parse  — PDF 파일 업로드 → 파싱 결과만 반환 */
app.post("/api/hrdnet-pdf-parse", upload.single("pdf"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "PDF 파일을 첨부하세요." });
  try {
    const text   = await extractPdfText(req.file.buffer);
    const parsed = parseHrdnetText(text);
    res.json(parsed);
  } catch (err) {
    console.error("[HRD-Net PDF parse error]", err.message);
    res.status(500).json({ message: `PDF 파싱 실패: ${err.message}` });
  }
});

/* ══════════════════════════════════════════════════════════
   훈련시설 CRUD
══════════════════════════════════════════════════════════ */
app.get("/api/facilities", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? "SELECT * FROM facilities WHERE course_id=? ORDER BY sort_order, num"
    : "SELECT * FROM facilities ORDER BY sort_order, num";
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows || []);
  });
});
app.post("/api/facilities", (req, res) => {
  const f = req.body;
  db.run(
    `INSERT INTO facilities (course_id, num, facility_type, name, area, per_person_area, is_rented, sort_order)
     VALUES (?,?,?,?,?,?,?,?)`,
    [f.course_id ?? null, f.num ?? 1, f.facility_type ?? "", f.name ?? "",
     f.area ?? 0, f.per_person_area ?? 0, f.is_rented ? 1 : 0, f.sort_order ?? 0],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      db.get("SELECT * FROM facilities WHERE id=?", [this.lastID], (e, row) => res.status(201).json(row));
    }
  );
});
app.put("/api/facilities/:id", (req, res) => {
  const f = req.body;
  db.run(
    `UPDATE facilities SET num=?, facility_type=?, name=?, area=?, per_person_area=?, is_rented=?, sort_order=?
     WHERE id=?`,
    [f.num ?? 1, f.facility_type ?? "", f.name ?? "", f.area ?? 0,
     f.per_person_area ?? 0, f.is_rented ? 1 : 0, f.sort_order ?? 0, req.params.id],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      if (!this.changes) return res.status(404).json({ message: "시설을 찾을 수 없습니다." });
      res.json({ ok: true });
    }
  );
});
app.delete("/api/facilities/:id", (req, res) => {
  db.run("DELETE FROM facilities WHERE id=?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "시설을 찾을 수 없습니다." });
    res.status(204).send();
  });
});

/* ══════════════════════════════════════════════════════════
   훈련장비 CRUD
══════════════════════════════════════════════════════════ */
app.get("/api/equipment", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? "SELECT * FROM equipment WHERE course_id=? ORDER BY sort_order, num"
    : "SELECT * FROM equipment ORDER BY sort_order, num";
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows || []);
  });
});
app.post("/api/equipment", (req, res) => {
  const e = req.body;
  db.run(
    `INSERT INTO equipment (course_id, num, shared, name, quantity, location, manufacture_date, sort_order)
     VALUES (?,?,?,?,?,?,?,?)`,
    [e.course_id ?? null, e.num ?? 1, e.shared ?? "공용", e.name ?? "",
     e.quantity ?? 1, e.location ?? "", e.manufacture_date ?? "", e.sort_order ?? 0],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      db.get("SELECT * FROM equipment WHERE id=?", [this.lastID], (er, row) => res.status(201).json(row));
    }
  );
});
app.put("/api/equipment/:id", (req, res) => {
  const e = req.body;
  db.run(
    `UPDATE equipment SET num=?, shared=?, name=?, quantity=?, location=?, manufacture_date=?, sort_order=?
     WHERE id=?`,
    [e.num ?? 1, e.shared ?? "공용", e.name ?? "", e.quantity ?? 1,
     e.location ?? "", e.manufacture_date ?? "", e.sort_order ?? 0, req.params.id],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      if (!this.changes) return res.status(404).json({ message: "장비를 찾을 수 없습니다." });
      res.json({ ok: true });
    }
  );
});
app.delete("/api/equipment/:id", (req, res) => {
  db.run("DELETE FROM equipment WHERE id=?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "장비를 찾을 수 없습니다." });
    res.status(204).send();
  });
});

/* ══════════════════════════════════════════════════════════
   훈련교재 CRUD
══════════════════════════════════════════════════════════ */
app.get("/api/textbooks", (req, res) => {
  const cid = req.query.course_id;
  const sql = cid
    ? "SELECT * FROM textbooks WHERE course_id=? ORDER BY sort_order, num"
    : "SELECT * FROM textbooks ORDER BY sort_order, num";
  db.all(sql, cid ? [cid] : [], (err, rows) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(rows || []);
  });
});
app.post("/api/textbooks", (req, res) => {
  const t = req.body;
  db.run(
    `INSERT INTO textbooks (course_id, num, book_type, title, author, publisher, publish_date, price, sort_order)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [t.course_id ?? null, t.num ?? 1, t.book_type ?? "시중교재", t.title ?? "",
     t.author ?? "", t.publisher ?? "", t.publish_date ?? "", t.price ?? 0, t.sort_order ?? 0],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      db.get("SELECT * FROM textbooks WHERE id=?", [this.lastID], (er, row) => res.status(201).json(row));
    }
  );
});
app.put("/api/textbooks/:id", (req, res) => {
  const t = req.body;
  db.run(
    `UPDATE textbooks SET num=?, book_type=?, title=?, author=?, publisher=?, publish_date=?, price=?, sort_order=?
     WHERE id=?`,
    [t.num ?? 1, t.book_type ?? "시중교재", t.title ?? "", t.author ?? "",
     t.publisher ?? "", t.publish_date ?? "", t.price ?? 0, t.sort_order ?? 0, req.params.id],
    function(err) {
      if (err) return res.status(500).json({ message: err.message });
      if (!this.changes) return res.status(404).json({ message: "교재를 찾을 수 없습니다." });
      res.json({ ok: true });
    }
  );
});
app.delete("/api/textbooks/:id", (req, res) => {
  db.run("DELETE FROM textbooks WHERE id=?", [req.params.id], function(err) {
    if (err) return res.status(500).json({ message: err.message });
    if (!this.changes) return res.status(404).json({ message: "교재를 찾을 수 없습니다." });
    res.status(204).send();
  });
});

/* POST /api/hrdnet-pdf-apply  — 파싱 결과를 DB에 저장하여 과정/교과목/강사/시설/장비/교재 일괄 생성 */
app.post("/api/hrdnet-pdf-apply", (req, res) => {
  const { course_id, course, subjects = [], instructors = [], facilities = [], equipment = [], textbooks = [] } = req.body;

  function doInsertSubjects(cid, cb) {
    if (!subjects.length) return cb();
    let done = 0;
    subjects.forEach((s, i) => {
      const subId = { lastID: null };
      db.run(
        `INSERT INTO subjects
           (round_num, name, is_ncs, ncs_unit_name, ncs_unit_code, eval_method,
            subject_type, teaching_method, teaching_method_detail, eval_method_detail,
            ncs_level, training_hours, sort_order, course_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [s.round_num ?? i + 1, s.name, s.is_ncs ? 1 : 0,
         s.ncs_unit_name ?? "", s.ncs_unit_code ?? "",
         s.eval_method ?? "포트폴리오",
         s.subject_type ?? "ncs_major",
         s.teaching_method ?? "", s.teaching_method_detail ?? "", s.eval_method_detail ?? "",
         s.ncs_level ?? 0, s.training_hours ?? 0,
         s.sort_order ?? i, cid],
        function(err) {
          if (err) { console.error("[hrdnet subject]", err.message); if (++done === subjects.length) cb(); return; }
          const sid = this.lastID;
          /* 교수학습방법이 있으면 form1 eval_considerations 자동 채움 */
          if (s.teaching_method) {
            const ec = [
              s.teaching_method && `교수학습방법: ${s.teaching_method}`,
              s.teaching_method_detail && `상세방법: ${s.teaching_method_detail}`,
              s.eval_method_detail && `평가방법: ${s.eval_method_detail}`,
            ].filter(Boolean).join(" / ");
            db.run(
              `INSERT OR IGNORE INTO form1_overview (subject_id, eval_considerations)
               VALUES (?, ?)`,
              [sid, ec],
              () => { if (++done === subjects.length) cb(); }
            );
          } else {
            if (++done === subjects.length) cb();
          }
        }
      );
    });
  }

  function doInsertInstructors(cid, cb) {
    if (!instructors.length) return cb();
    let done = 0;
    instructors.forEach(inst => {
      db.run(
        `INSERT INTO instructors (name, department, specialization, note, status, course_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [inst.name, inst.department ?? "", inst.specialization ?? "",
         inst.note ?? "", inst.status ?? "ACTIVE", cid],
        err => { if (err) console.error("[hrdnet instructor]", err.message); if (++done === instructors.length) cb(); }
      );
    });
  }

  function doInsertFacilities(cid, cb) {
    if (!facilities.length) return cb();
    let done = 0;
    facilities.forEach((f, i) => {
      db.run(
        `INSERT INTO facilities (course_id, num, facility_type, name, area, per_person_area, is_rented, sort_order)
         VALUES (?,?,?,?,?,?,?,?)`,
        [cid, f.num ?? i + 1, f.facility_type ?? "", f.name ?? "",
         f.area ?? 0, f.per_person_area ?? 0, f.is_rented ? 1 : 0, i],
        err => { if (err) console.error("[hrdnet facility]", err.message); if (++done === facilities.length) cb(); }
      );
    });
  }

  function doInsertEquipment(cid, cb) {
    if (!equipment.length) return cb();
    let done = 0;
    equipment.forEach((e, i) => {
      db.run(
        `INSERT INTO equipment (course_id, num, shared, name, quantity, location, manufacture_date, sort_order)
         VALUES (?,?,?,?,?,?,?,?)`,
        [cid, e.num ?? i + 1, e.shared ?? "공용", e.name ?? "",
         e.quantity ?? 1, e.location ?? "", e.manufacture_date ?? "", i],
        err => { if (err) console.error("[hrdnet equipment]", err.message); if (++done === equipment.length) cb(); }
      );
    });
  }

  function doInsertTextbooks(cid, cb) {
    if (!textbooks.length) return cb();
    let done = 0;
    textbooks.forEach((t, i) => {
      db.run(
        `INSERT INTO textbooks (course_id, num, book_type, title, author, publisher, publish_date, price, sort_order)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [cid, t.num ?? i + 1, t.book_type ?? "시중교재", t.title ?? "",
         t.author ?? "", t.publisher ?? "", t.publish_date ?? "", t.price ?? 0, i],
        err => { if (err) console.error("[hrdnet textbook]", err.message); if (++done === textbooks.length) cb(); }
      );
    });
  }

  function finish(cid) {
    db.get("SELECT * FROM courses WHERE id=?", [cid], (err, row) => {
      res.json({
        ok: true, course_id: cid, course: row,
        subject_count: subjects.length, instructor_count: instructors.length,
        facility_count: facilities.length, equipment_count: equipment.length,
        textbook_count: textbooks.length,
      });
    });
  }

  function insertAll(cid) {
    doInsertSubjects(cid, () =>
      doInsertInstructors(cid, () =>
        doInsertFacilities(cid, () =>
          doInsertEquipment(cid, () =>
            doInsertTextbooks(cid, () => finish(cid))
          )
        )
      )
    );
  }

  if (course_id) {
    insertAll(course_id);
  } else {
    db.run(
      `INSERT INTO courses (name, org_name, description) VALUES (?, ?, ?)`,
      [course?.name ?? "임시과정", course?.org_name ?? "", course?.description ?? ""],
      function(err) {
        if (err) return res.status(500).json({ message: err.message });
        insertAll(this.lastID);
      }
    );
  }
});

app.listen(PORT, () => {
  // 기본 과정 생성 및 기존 데이터 마이그레이션
  db.get("SELECT value FROM settings WHERE key='course_name'", [], (err, row) => {
    const name = row?.value || '기본 과정';
    db.run(`INSERT OR IGNORE INTO courses (id, name) VALUES (1, ?)`, [name], () => {
      db.run(`UPDATE trainees SET course_id=1 WHERE course_id IS NULL`);
      db.run(`UPDATE subjects SET course_id=1 WHERE course_id IS NULL`);
      db.run(`UPDATE instructors SET course_id=1 WHERE course_id IS NULL`);
    });
  });
  console.log(`Server running on http://localhost:${PORT}`);
});
