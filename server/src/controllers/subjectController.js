import { prisma } from "../lib/db.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PDF_DIR = path.join(__dirname, "../../../uploads/pdfs");

function flatSubject({ subject_elements, subject_ncs_units, ...s }) {
  return { ...s, elements: subject_elements || [], ncs_units: subject_ncs_units || [] };
}

async function subjectWithElements(id) {
  const row = await prisma.subjects.findUnique({
    where: { id: Number(id) },
    include: {
      subject_elements: { orderBy: { sort_order: "asc" } },
      subject_ncs_units: { orderBy: { sort_order: "asc" } },
    },
  });
  return row ? flatSubject(row) : null;
}

async function saveElements(tx, subjectId, elements) {
  await tx.subject_elements.deleteMany({ where: { subject_id: subjectId } });
  if (elements.length) {
    await tx.subject_elements.createMany({
      data: elements.map((e, i) => ({
        subject_id: subjectId,
        name: e.name || e,
        sort_order: i,
      })),
    });
  }
}

export async function getSubjects(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.subjects.findMany({
    where: course_id != null ? { course_id } : undefined,
    include: {
      subject_elements: { orderBy: { sort_order: "asc" } },
      subject_ncs_units: { orderBy: { sort_order: "asc" } },
    },
    orderBy: [{ sort_order: "asc" }, { round_num: "asc" }],
  });
  res.json(rows.map(flatSubject));
}

export async function reorderSubjects(req, res) {
  const items = req.body.items || []; // [{ id, sort_order }]
  await prisma.$transaction(
    items.map(item => prisma.subjects.update({
      where: { id: Number(item.id) },
      data: { sort_order: Number(item.sort_order) },
    }))
  );
  res.json({ ok: true });
}

export async function getSubject(req, res) {
  const row = await subjectWithElements(req.params.id);
  if (!row) return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
  res.json(row);
}

export async function createSubject(req, res) {
  const s = req.body;
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.subjects.create({
      data: {
        round_num: s.round_num ?? 1,
        name: s.name,
        is_ncs: s.is_ncs ? 1 : 0,
        ncs_unit_name: s.ncs_unit_name ?? "",
        ncs_unit_code: s.ncs_unit_code ?? "",
        eval_method: s.eval_method ?? "포트폴리오",
        question_count: s.question_count ?? 0,
        eval_hours: s.eval_hours ?? 2,
        max_score: s.max_score ?? 100,
        exam_date: s.exam_date ?? "",
        examiner: s.examiner ?? "",
        row_color: s.row_color ?? "#ffffff",
        sort_order: s.sort_order ?? 0,
        course_id: s.course_id ?? null,
        subject_type: s.subject_type ?? "ncs_major",
        teaching_method: s.teaching_method ?? "",
        teaching_method_detail: s.teaching_method_detail ?? "",
        eval_method_detail: s.eval_method_detail ?? "",
        ncs_level: s.ncs_level ?? 0,
        training_hours: s.training_hours ?? 0,
      },
    });
    await saveElements(tx, created.id, s.elements || []);
    return created;
  });
  const result = await subjectWithElements(row.id);
  res.status(201).json(result);
}

export async function updateSubject(req, res) {
  const s = req.body;
  const id = Number(req.params.id);
  try {
    await prisma.$transaction(async (tx) => {
      await tx.subjects.update({
        where: { id },
        data: {
          round_num: s.round_num ?? 1,
          name: s.name,
          is_ncs: s.is_ncs ? 1 : 0,
          ncs_unit_name: s.ncs_unit_name ?? "",
          ncs_unit_code: s.ncs_unit_code ?? "",
          eval_method: s.eval_method ?? "포트폴리오",
          question_count: s.question_count ?? 0,
          eval_hours: s.eval_hours ?? 2,
          max_score: s.max_score ?? 100,
          exam_date: s.exam_date ?? "",
          examiner: s.examiner ?? "",
          row_color: s.row_color ?? "#ffffff",
          sort_order: s.sort_order ?? 0,
          subject_type: s.subject_type ?? "ncs_major",
          teaching_method: s.teaching_method ?? "",
          teaching_method_detail: s.teaching_method_detail ?? "",
          eval_method_detail: s.eval_method_detail ?? "",
          ncs_level: s.ncs_level ?? 0,
          training_hours: s.training_hours ?? 0,
        },
      });
      await saveElements(tx, id, s.elements || []);
    });
    const result = await subjectWithElements(id);
    res.json(result);
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
    throw err;
  }
}

export async function patchElements(req, res) {
  const id = Number(req.params.id);
  const elements = req.body.elements || [];
  try {
    await prisma.$transaction(async (tx) => {
      await saveElements(tx, id, elements);
    });
    const result = await subjectWithElements(id);
    res.json(result);
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteSubject(req, res) {
  try {
    await prisma.subjects.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교과목을 찾을 수 없습니다." });
    throw err;
  }
}

/* ncs_unit_id helper: query param ?unit=X or body.ncs_unit_id */
function getUnitId(req) {
  const v = req.query.unit ?? req.body?.ncs_unit_id;
  return v != null && v !== "" ? Number(v) : null;
}

/* find-then-upsert helper for single-row-per-(subject,unit) forms */
async function formUpsert(model, where, data) {
  const existing = await model.findFirst({ where });
  if (existing) return model.update({ where: { id: existing.id }, data });
  return model.create({ data: { ...where, ...data } });
}

/* ── Form 1 ── */
export async function getForm1(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const row = await prisma.form1_overview.findFirst({ where: { subject_id: sid, ncs_unit_id: uid } });
  res.json(row || { subject_id: sid, ncs_unit_id: uid, training_goals: "", equipment: "", eval_considerations: "", area_knowledge: 0, area_skill: 1, area_attitude: 0 });
}

export async function putForm1(req, res) {
  const f = req.body;
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  await formUpsert(prisma.form1_overview, { subject_id: sid, ncs_unit_id: uid }, {
    training_goals: f.training_goals ?? "",
    equipment: f.equipment ?? "",
    eval_considerations: f.eval_considerations ?? "",
    area_knowledge: f.area_knowledge ? 1 : 0,
    area_skill: f.area_skill ? 1 : 0,
    area_attitude: f.area_attitude ? 1 : 0,
  });
  res.json({ ok: true });
}

/* ── Form 2 ── */
export async function getForm2(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const rows = await prisma.form2_performance.findMany({
    where: { subject_id: sid, ncs_unit_id: uid },
    orderBy: { sort_order: "asc" },
  });
  if (rows.length > 0) return res.json(rows);

  const elements = await prisma.subject_elements.findMany({
    where: { subject_id: sid },
    orderBy: { sort_order: "asc" },
  });
  res.json(elements.map((e, i) => ({
    id: null, subject_id: sid, ncs_unit_id: uid, element_name: e.name, criteria: "", sort_order: i,
  })));
}

export async function putForm2(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const items = req.body.items || [];
  await prisma.$transaction(async (tx) => {
    await tx.form2_performance.deleteMany({ where: { subject_id: sid, ncs_unit_id: uid } });
    if (items.length) {
      await tx.form2_performance.createMany({
        data: items.map((item, i) => ({
          subject_id: sid,
          ncs_unit_id: uid,
          element_name: item.element_name,
          criteria: item.criteria ?? "",
          sort_order: i,
        })),
      });
    }
    await saveElements(tx, sid, items.map(item => item.element_name).filter(n => n?.trim()));
  });
  res.json({ ok: true });
}

/* ── Form 3 ── */
export async function getForm3(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const rows = await prisma.form3_areas.findMany({
    where: { subject_id: sid, ncs_unit_id: uid },
    orderBy: { sort_order: "asc" },
  });
  if (rows.length > 0) return res.json(rows);

  const elements = await prisma.subject_elements.findMany({
    where: { subject_id: sid },
    orderBy: { sort_order: "asc" },
  });
  res.json(elements.map((e, i) => ({
    id: null, subject_id: sid, ncs_unit_id: uid, element_name: e.name,
    question_link: "", score_k: 0, score_s: 0, score_a: 0, score_q: 0,
    total_score: 0, question_count: 0, eval_method: "", sort_order: i,
  })));
}

export async function putForm3(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const items = req.body.items || [];
  await prisma.$transaction(async (tx) => {
    await tx.form3_areas.deleteMany({ where: { subject_id: sid, ncs_unit_id: uid } });
    if (items.length) {
      await tx.form3_areas.createMany({
        data: items.map((item, i) => ({
          subject_id: sid,
          ncs_unit_id: uid,
          element_name: item.element_name,
          question_link: item.question_link ?? "",
          score_k: item.score_k ?? 0,
          score_s: item.score_s ?? 0,
          score_a: item.score_a ?? 0,
          score_q: item.score_q ?? 0,
          total_score: item.total_score ?? 0,
          question_count: item.question_count ?? 0,
          eval_method: item.eval_method ?? "",
          sort_order: i,
        })),
      });
    }
  });
  res.json({ ok: true });
}

/* ── Form 4 ── */
export async function getForm4(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const row = await prisma.form4_questions.findFirst({ where: { subject_id: sid, ncs_unit_id: uid } });
  res.json(row || { subject_id: sid, ncs_unit_id: uid, content: "별도첨부" });
}

export async function putForm4(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  await formUpsert(prisma.form4_questions, { subject_id: sid, ncs_unit_id: uid }, { content: req.body.content ?? "별도첨부" });
  res.json({ ok: true });
}

/* ── Form 5 ── */
export async function getForm5(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const [criteria, items] = await Promise.all([
    prisma.form5_criteria.findFirst({ where: { subject_id: sid, ncs_unit_id: uid } }),
    prisma.form5_qitems.findMany({ where: { subject_id: sid, ncs_unit_id: uid }, orderBy: { sort_order: "asc" } }),
  ]);
  res.json({
    criteria: criteria || { subject_id: sid, ncs_unit_id: uid, rm_rating: 0, rm_checklist: 1, rm_behavior: 0, rm_anecdote: 0, eval_notes: "", achievement_desc: "", max_artifact: 60, max_knowledge: 10, max_skill: 20, max_attitude: 10 },
    items: items || [],
  });
}

export async function putForm5(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const { criteria, items } = req.body;
  const c = criteria || {};
  await prisma.$transaction(async (tx) => {
    await formUpsert(tx.form5_criteria, { subject_id: sid, ncs_unit_id: uid }, {
      rm_rating: c.rm_rating ? 1 : 0,
      rm_checklist: c.rm_checklist ? 1 : 0,
      rm_behavior: c.rm_behavior ? 1 : 0,
      rm_anecdote: c.rm_anecdote ? 1 : 0,
      eval_notes: c.eval_notes ?? "",
      achievement_desc: c.achievement_desc ?? "",
      max_artifact: c.max_artifact ?? 60,
      max_knowledge: c.max_knowledge ?? 10,
      max_skill: c.max_skill ?? 20,
      max_attitude: c.max_attitude ?? 10,
    });
    await tx.form5_qitems.deleteMany({ where: { subject_id: sid, ncs_unit_id: uid } });
    const qitems = items || [];
    if (qitems.length) {
      await tx.form5_qitems.createMany({
        data: qitems.map((q, i) => ({
          subject_id: sid,
          ncs_unit_id: uid,
          question_text: q.question_text,
          criteria_range: q.criteria_range ?? "",
          max_score: q.max_score ?? 0,
          sort_order: i,
        })),
      });
    }
  });
  res.json({ ok: true });
}

/* ── Form 6 ── */
export async function getForm6(req, res) {
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  const row = await prisma.form6_model.findFirst({ where: { subject_id: sid, ncs_unit_id: uid } });
  res.json(row || { subject_id: sid, ncs_unit_id: uid, result: "별도첨부", submission: "", storage_url: "" });
}

export async function putForm6(req, res) {
  const f = req.body;
  const sid = Number(req.params.id);
  const uid = getUnitId(req);
  await formUpsert(prisma.form6_model, { subject_id: sid, ncs_unit_id: uid }, {
    result: f.result ?? "별도첨부", submission: f.submission ?? "", storage_url: f.storage_url ?? "",
  });
  res.json({ ok: true });
}

/* ── 재시험 일정 ── */
export async function getRetests(req, res) {
  const rows = await prisma.retest_schedules.findMany({
    where: { subject_id: Number(req.params.id) },
    orderBy: { round_type: "asc" },
  });
  res.json(rows);
}

export async function createRetest(req, res) {
  const r = req.body;
  const row = await prisma.retest_schedules.create({
    data: {
      subject_id: Number(req.params.id),
      round_type: r.round_type ?? "1차재시",
      exam_date: r.exam_date ?? "",
      exam_time: r.exam_time ?? "",
      color: r.color ?? "#ffcccc",
      notes: r.notes ?? "",
    },
  });
  res.status(201).json(row);
}

export async function updateRetest(req, res) {
  const r = req.body;
  try {
    await prisma.retest_schedules.update({
      where: { id: Number(req.params.id) },
      data: {
        round_type: r.round_type,
        exam_date: r.exam_date ?? "",
        exam_time: r.exam_time ?? "",
        color: r.color ?? "#ffcccc",
        notes: r.notes ?? "",
      },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "재시험 일정을 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteRetest(req, res) {
  try {
    await prisma.retest_schedules.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "재시험 일정을 찾을 수 없습니다." });
    throw err;
  }
}

/* ── 성적 부진자 ── */
export async function getPoorPerformers(req, res) {
  const rows = await prisma.poor_performers.findMany({
    where: { subject_id: Number(req.params.id) },
    include: { trainees: { select: { name: true } } },
    orderBy: { created_at: "asc" },
  });
  res.json(rows.map(({ trainees, ...r }) => ({ ...r, trainee_name: trainees.name })));
}

export async function upsertPoorPerformer(req, res) {
  const r = req.body;
  const trainee_id = Number(req.params.traineeId);
  const subject_id = Number(req.params.subId);
  await prisma.poor_performers.upsert({
    where: { trainee_id_subject_id: { trainee_id, subject_id } },
    update: { action_taken: r.action_taken ?? "", remedial_date: r.remedial_date ?? "", remedial_notes: r.remedial_notes ?? "" },
    create: { trainee_id, subject_id, action_taken: r.action_taken ?? "", remedial_date: r.remedial_date ?? "", remedial_notes: r.remedial_notes ?? "" },
  });
  res.json({ ok: true });
}

/* ── 엑셀 일괄 생성 ── */
export async function importFromExcel(req, res) {
  const subjects = req.body.subjects || [];
  if (!subjects.length) return res.json({ created: 0 });
  let created = 0;
  for (const s of subjects) {
    try {
      const sub = await prisma.subjects.create({
        data: {
          round_num: s.round_num,
          name: s.name,
          is_ncs: 0,
          ncs_unit_name: s.ncs_unit || "-",
          eval_method: s.eval_method || "포트폴리오",
          question_count: s.question_count || 0,
          eval_hours: s.eval_hours || 2,
          max_score: s.max_score || 100,
          exam_date: s.exam_date || "",
          examiner: s.examiner || "",
          sort_order: s.round_num,
        },
      });
      created++;
      if (s.form1) {
        await prisma.form1_overview.create({
          data: {
            subject_id: sub.id,
            ncs_unit_id: null,
            training_goals: s.form1.training_goals || "",
            equipment: s.form1.equipment || "",
            eval_considerations: s.form1.eval_considerations || "",
            area_knowledge: s.form1.area_knowledge ? 1 : 0,
            area_skill: s.form1.area_skill ? 1 : 0,
            area_attitude: s.form1.area_attitude ? 1 : 0,
          },
        });
      }
    } catch {
      // skip invalid rows
    }
  }
  res.json({ created });
}

/* ── 교과목 PDF 관리 ── */

export async function getSubjectPdf(req, res) {
  const filePath = path.join(PDF_DIR, `subject_${req.params.id}.pdf`);
  if (!fs.existsSync(filePath)) return res.status(404).json({ exists: false });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="subject_${req.params.id}.pdf"`);
  fs.createReadStream(filePath).pipe(res);
}

export async function uploadSubjectPdf(req, res) {
  if (!req.file) return res.status(400).json({ message: "PDF 파일이 없습니다." });
  fs.mkdirSync(PDF_DIR, { recursive: true });
  const filePath = path.join(PDF_DIR, `subject_${req.params.id}.pdf`);
  fs.writeFileSync(filePath, req.file.buffer);
  res.json({ ok: true, url: `/uploads/pdfs/subject_${req.params.id}.pdf` });
}

export async function deleteSubjectPdf(req, res) {
  const filePath = path.join(PDF_DIR, `subject_${req.params.id}.pdf`);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ ok: true });
}
