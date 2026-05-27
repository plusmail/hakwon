import { prisma } from "../lib/db.js";

/* 시험 문항 조회: /api/exam/:subjectId?ncs=:ncsUnitId */
export async function getExamQuestions(req, res) {
  const subjectId = Number(req.params.subjectId);
  const ncsUnitId = req.query.ncs ? Number(req.query.ncs) : null;

  try {
    const subject = await prisma.subjects.findUnique({
      where: { id: subjectId },
      include: { courses: true, subject_ncs_units: true },
    });
    if (!subject) return res.status(404).json({ message: "교과목이 없습니다." });

    const where = { subject_id: subjectId, ...(ncsUnitId ? { ncs_unit_id: ncsUnitId } : {}) };

    const [f4, f5i] = await Promise.all([
      prisma.form4_questions.findFirst({ where }),
      prisma.form5_qitems.findMany({ where, orderBy: { sort_order: "asc" } }),
    ]);

    res.json({
      subject: {
        id: subject.id,
        name: subject.name,
        course_id: subject.course_id,
        course_name: subject.courses?.name || "",
        exam_date: subject.exam_date || "",
        eval_method: subject.eval_method || "",
        eval_hours: subject.eval_hours || 2,
        max_score: subject.max_score || 100,
      },
      ncs_unit_id: ncsUnitId,
      f4_content: f4?.content || null,
      questions: f5i.map((q, i) => ({
        idx: i,
        id: q.id,
        text: q.question_text,
        criteria: q.criteria_range || "",
        max_score: q.max_score || 0,
      })),
    });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}

/* 본인 확인: POST /api/exam/:subjectId/verify */
export async function verifyTrainee(req, res) {
  const subjectId = Number(req.params.subjectId);
  const { name, birth_year } = req.body;

  if (!name || !birth_year) {
    return res.status(400).json({ message: "이름과 생년을 입력하세요." });
  }

  try {
    const subject = await prisma.subjects.findUnique({
      where: { id: subjectId },
      select: { course_id: true },
    });
    if (!subject) return res.status(404).json({ message: "교과목이 없습니다." });

    const matches = await prisma.trainees.findMany({
      where: {
        name,
        birthYear: Number(birth_year),
        course_id: subject.course_id,
        trainingStatus: { not: "중도탈락" },
      },
      select: { id: true, name: true },
    });

    if (matches.length === 0) {
      return res.status(401).json({ message: "이름 또는 생년이 일치하는 수강생을 찾을 수 없습니다." });
    }
    if (matches.length > 1) {
      return res.status(409).json({ message: "동명이인이 존재합니다. 관리자에게 문의하세요." });
    }

    res.json({ trainee_id: matches[0].id, name: matches[0].name });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}

/* 답안 저장/업데이트 (훈련생): PUT /api/exam/:subjectId/answers */
export async function saveAnswers(req, res) {
  const subjectId = Number(req.params.subjectId);
  const { trainee_id, ncs_unit_id = 0, answers } = req.body;
  // answers: [{ question_idx, answer_html, file_urls }]

  if (!trainee_id || !Array.isArray(answers)) {
    return res.status(400).json({ message: "trainee_id와 answers가 필요합니다." });
  }

  try {
    const ops = answers.map(a =>
      prisma.trainee_answers.upsert({
        where: {
          subject_id_ncs_unit_id_trainee_id_question_idx: {
            subject_id: subjectId,
            ncs_unit_id: ncs_unit_id || 0,
            trainee_id,
            question_idx: a.question_idx,
          },
        },
        update: {
          answer_html: a.answer_html || "",
          file_urls: JSON.stringify(a.file_urls || []),
          submitted: 0,
        },
        create: {
          subject_id: subjectId,
          ncs_unit_id: ncs_unit_id || 0,
          trainee_id,
          question_idx: a.question_idx,
          answer_html: a.answer_html || "",
          file_urls: JSON.stringify(a.file_urls || []),
          submitted: 0,
        },
      })
    );
    await prisma.$transaction(ops);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}

/* 제출 (훈련생): POST /api/exam/:subjectId/submit */
export async function submitAnswers(req, res) {
  const subjectId = Number(req.params.subjectId);
  const { trainee_id, ncs_unit_id = 0 } = req.body;

  if (!trainee_id) return res.status(400).json({ message: "trainee_id가 필요합니다." });

  try {
    const now = new Date().toISOString().replace("T", " ").slice(0, 19);
    await prisma.trainee_answers.updateMany({
      where: { subject_id: subjectId, ncs_unit_id: ncs_unit_id || 0, trainee_id },
      data: { submitted: 1, submitted_at: now },
    });
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}

/* 제출 현황 조회 (평가자): GET /api/exam/:subjectId/submissions?ncs=:ncsUnitId */
export async function getSubmissions(req, res) {
  const subjectId = Number(req.params.subjectId);
  const ncsUnitId = req.query.ncs ? Number(req.query.ncs) : null;

  try {
    const answers = await prisma.trainee_answers.findMany({
      where: {
        subject_id: subjectId,
        ...(ncsUnitId != null ? { ncs_unit_id: ncsUnitId } : {}),
      },
      include: { trainees: { select: { id: true, name: true } } },
      orderBy: [{ trainee_id: "asc" }, { question_idx: "asc" }],
    });

    // 훈련생별로 그룹화
    const byTrainee = {};
    for (const a of answers) {
      const tid = a.trainee_id;
      if (!byTrainee[tid]) {
        byTrainee[tid] = {
          trainee_id: tid,
          trainee_name: a.trainees?.name || "",
          submitted: Boolean(a.submitted),
          submitted_at: a.submitted_at || "",
          answers: [],
        };
      }
      byTrainee[tid].submitted = byTrainee[tid].submitted || Boolean(a.submitted);
      byTrainee[tid].submitted_at = a.submitted_at || byTrainee[tid].submitted_at;
      byTrainee[tid].answers.push({
        id: a.id,
        question_idx: a.question_idx,
        answer_html: a.answer_html || "",
        file_urls: (() => { try { return JSON.parse(a.file_urls || "[]"); } catch { return []; } })(),
        submitted: Boolean(a.submitted),
        score: a.score,
        comment: a.comment || "",
      });
    }

    res.json(Object.values(byTrainee));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}

/* 채점 저장 (평가자): PUT /api/exam/answers/:answerId/score */
export async function scoreAnswer(req, res) {
  const answerId = Number(req.params.answerId);
  const { score, comment } = req.body;

  try {
    const updated = await prisma.trainee_answers.update({
      where: { id: answerId },
      data: {
        score: score != null ? Number(score) : null,
        comment: comment || "",
      },
    });
    res.json(updated);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
}
