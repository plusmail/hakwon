import { prisma } from "../lib/db.js";

const levelToScore = { high: 5, mid: 3, low: 1 };
const educationToScore = { college: 5, highschool: 3, underHighschool: 1 };

function calculateScore(t) {
  const preEvaluation = Math.max(0, Math.min(30, Number(t.preEvaluationScore || 0)));
  const completedTraining = Number(t.completedTrainingCount || 0) >= 1 ? 5 : 1;
  const currentYear = new Date().getFullYear();
  const age = currentYear - Number(t.birthYear || currentYear);
  let ageScore = 1;
  if (age < 40) ageScore = 5;
  else if (age <= 50) ageScore = 3;
  const education = educationToScore[t.educationLevel] ?? 1;
  const experienceYears = Number(t.experienceYears || 0);
  let experience = 1;
  if (experienceYears >= 1) experience = 3;
  if (experienceYears >= 3) experience = 5;
  const aptitude = Number(t.aptitudeGood) ? 10 : 5;
  const employmentPlan = levelToScore[t.employmentPlanLevel] ?? 1;
  const majorKnowledge = levelToScore[t.majorKnowledgeLevel] ?? 1;
  const motivation = levelToScore[t.motivationLevel] ?? 1;
  const personality = levelToScore[t.personalityLevel] ?? 1;
  const adaptability = levelToScore[t.adaptabilityLevel] ?? 1;
  const willingness = levelToScore[t.willingnessLevel] ?? 1;
  const bonusPoints = Math.max(0, Math.min(5, Number(t.bonusPoints || 0)));
  const total = preEvaluation + completedTraining + ageScore + education + experience +
    aptitude + employmentPlan + majorKnowledge + motivation + personality +
    adaptability + willingness + bonusPoints;
  return {
    breakdown: {
      preEvaluation, completedTraining, ageScore, education, experience,
      aptitude, employmentPlan, majorKnowledge, motivation, personality,
      adaptability, willingness, bonusPoints,
    },
    total,
  };
}

function withScore(t) {
  return { ...t, score: calculateScore(t) };
}

export async function getTrainees(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.trainees.findMany({
    where: course_id != null ? { course_id } : undefined,
    orderBy: { id: "desc" },
  });
  res.json(rows.map(withScore));
}

export async function getTrainee(req, res) {
  const row = await prisma.trainees.findUnique({ where: { id: Number(req.params.id) } });
  if (!row) return res.status(404).json({ message: "훈련생을 찾을 수 없습니다." });
  res.json(withScore(row));
}

export async function createTrainee(req, res) {
  const t = req.body;
  const row = await prisma.trainees.create({
    data: {
      name: t.name,
      birthYear: Number(t.birthYear),
      preEvaluationScore: t.preEvaluationScore ?? 0,
      completedTrainingCount: t.completedTrainingCount ?? 0,
      educationLevel: t.educationLevel ?? "highschool",
      experienceYears: t.experienceYears ?? 0,
      aptitudeGood: t.aptitudeGood ? 1 : 0,
      employmentPlanLevel: t.employmentPlanLevel ?? "mid",
      majorKnowledgeLevel: t.majorKnowledgeLevel ?? "mid",
      motivationLevel: t.motivationLevel ?? "mid",
      personalityLevel: t.personalityLevel ?? "mid",
      adaptabilityLevel: t.adaptabilityLevel ?? "mid",
      willingnessLevel: t.willingnessLevel ?? "mid",
      bonusPoints: t.bonusPoints ?? 0,
      notes: t.notes ?? "",
      disqCourseDropout: t.disqCourseDropout ? 1 : 0,
      disqDuplicateTraining: t.disqDuplicateTraining ? 1 : 0,
      disqLaborOffice: t.disqLaborOffice ? 1 : 0,
      disqMaladaptation: t.disqMaladaptation ? 1 : 0,
      disqCurrentStudent: t.disqCurrentStudent ? 1 : 0,
      disqBusinessOwner: t.disqBusinessOwner ? 1 : 0,
      disqOther: t.disqOther ? 1 : 0,
      disqOtherReason: t.disqOtherReason ?? "",
      reviewerName: t.reviewerName ?? "",
      trainingStatus: t.trainingStatus ?? "훈련중",
      phone: t.phone ?? "",
      email: t.email ?? "",
      schoolName: t.schoolName ?? "",
      major: t.major ?? "",
      course_id: t.course_id ?? null,
    },
  });
  res.status(201).json(withScore(row));
}

export async function updateTrainee(req, res) {
  const t = req.body;
  const id = Number(req.params.id);
  try {
    const row = await prisma.trainees.update({
      where: { id },
      data: {
        name: t.name,
        birthYear: Number(t.birthYear),
        preEvaluationScore: t.preEvaluationScore ?? 0,
        completedTrainingCount: t.completedTrainingCount ?? 0,
        educationLevel: t.educationLevel ?? "highschool",
        experienceYears: t.experienceYears ?? 0,
        aptitudeGood: t.aptitudeGood ? 1 : 0,
        employmentPlanLevel: t.employmentPlanLevel ?? "mid",
        majorKnowledgeLevel: t.majorKnowledgeLevel ?? "mid",
        motivationLevel: t.motivationLevel ?? "mid",
        personalityLevel: t.personalityLevel ?? "mid",
        adaptabilityLevel: t.adaptabilityLevel ?? "mid",
        willingnessLevel: t.willingnessLevel ?? "mid",
        bonusPoints: t.bonusPoints ?? 0,
        notes: t.notes ?? "",
        disqCourseDropout: t.disqCourseDropout ? 1 : 0,
        disqDuplicateTraining: t.disqDuplicateTraining ? 1 : 0,
        disqLaborOffice: t.disqLaborOffice ? 1 : 0,
        disqMaladaptation: t.disqMaladaptation ? 1 : 0,
        disqCurrentStudent: t.disqCurrentStudent ? 1 : 0,
        disqBusinessOwner: t.disqBusinessOwner ? 1 : 0,
        disqOther: t.disqOther ? 1 : 0,
        disqOtherReason: t.disqOtherReason ?? "",
        reviewerName: t.reviewerName ?? "",
        trainingStatus: t.trainingStatus ?? "훈련중",
        phone: t.phone ?? "",
        email: t.email ?? "",
        schoolName: t.schoolName ?? "",
        major: t.major ?? "",
      },
    });
    res.json(withScore(row));
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "훈련생을 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteTrainee(req, res) {
  try {
    await prisma.trainees.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "훈련생을 찾을 수 없습니다." });
    throw err;
  }
}
