import { prisma } from "../lib/db.js";

function calcFinalScore(regular, retest1, retest2) {
  if (retest2 != null) return retest2;
  if (retest1 != null) return retest1;
  return regular ?? null;
}

export async function getScores(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.exam_scores.findMany({
    where: course_id != null
      ? { trainees: { course_id } }
      : undefined,
  });
  const result = {};
  for (const { trainee_id, round_num, ...rest } of rows) {
    if (!result[trainee_id]) result[trainee_id] = {};
    result[trainee_id][round_num] = rest;
  }
  res.json(result);
}

export async function upsertScore(req, res) {
  const trainee_id = Number(req.params.traineeId);
  const round_num = Number(req.params.roundNum);
  const {
    score, achievement_level, pass_fail, instructor_comment,
    score_knowledge, score_skill, score_attitude, score_artifact,
    regular_score, retest1_score, retest2_score,
  } = req.body;

  const n = (v) => (v === "" || v === null || v === undefined) ? null : Number(v);
  const s = (v) => (v === "" || v === null || v === undefined) ? null : String(v);

  const rg = n(regular_score), r1 = n(retest1_score), r2 = n(retest2_score);
  const finalScore = (score !== "" && score !== null && score !== undefined)
    ? n(score)
    : calcFinalScore(rg, r1, r2);

  await prisma.exam_scores.upsert({
    where: { trainee_id_round_num: { trainee_id, round_num } },
    update: {
      score: finalScore,
      achievement_level: n(achievement_level),
      pass_fail: s(pass_fail),
      instructor_comment: s(instructor_comment) ?? "",
      score_knowledge: n(score_knowledge),
      score_skill: n(score_skill),
      score_attitude: n(score_attitude),
      score_artifact: n(score_artifact),
      regular_score: rg,
      retest1_score: r1,
      retest2_score: r2,
    },
    create: {
      trainee_id,
      round_num,
      score: finalScore,
      achievement_level: n(achievement_level),
      pass_fail: s(pass_fail),
      instructor_comment: s(instructor_comment) ?? "",
      score_knowledge: n(score_knowledge),
      score_skill: n(score_skill),
      score_attitude: n(score_attitude),
      score_artifact: n(score_artifact),
      regular_score: rg,
      retest1_score: r1,
      retest2_score: r2,
    },
  });
  res.json({ ok: true, score: finalScore });
}
