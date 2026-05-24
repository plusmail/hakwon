import { prisma } from "../lib/db.js";

export async function getCourses(req, res) {
  const rows = await prisma.courses.findMany({
    include: { _count: { select: { trainees: true } } },
    orderBy: { created_at: "desc" },
  });
  res.json(rows.map(({ _count, ...r }) => ({ ...r, trainee_count: _count.trainees })));
}

export async function createCourse(req, res) {
  const { name, org_name, period_start, period_end, description } = req.body;
  if (!name) return res.status(400).json({ message: "과정명은 필수입니다." });
  const row = await prisma.courses.create({
    data: {
      name,
      org_name: org_name || "",
      period_start: period_start || "",
      period_end: period_end || "",
      description: description || "",
    },
  });
  res.status(201).json(row);
}

export async function updateCourse(req, res) {
  const { name, org_name, period_start, period_end, description } = req.body;
  try {
    await prisma.courses.update({
      where: { id: Number(req.params.id) },
      data: {
        name,
        org_name: org_name || "",
        period_start: period_start || "",
        period_end: period_end || "",
        description: description || "",
      },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "과정을 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteCourse(req, res) {
  const id = Number(req.params.id);
  try {
    const course = await prisma.courses.findUnique({ where: { id } });
    if (!course) return res.status(404).json({ message: "과정을 찾을 수 없습니다." });

    const subjects = await prisma.subjects.findMany({ where: { course_id: id }, select: { id: true } });
    const subjectIds = subjects.map((s) => s.id);

    if (subjectIds.length > 0) {
      await prisma.poor_performers.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.retest_schedules.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form5_qitems.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form5_criteria.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form4_questions.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form3_areas.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form2_performance.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form1_overview.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.form6_model.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.subject_elements.deleteMany({ where: { subject_id: { in: subjectIds } } });
      await prisma.subjects.deleteMany({ where: { id: { in: subjectIds } } });
    }

    const trainees = await prisma.trainees.findMany({ where: { course_id: id }, select: { id: true } });
    const traineeIds = trainees.map((t) => t.id);
    if (traineeIds.length > 0) {
      await prisma.exam_scores.deleteMany({ where: { trainee_id: { in: traineeIds } } });
      await prisma.trainees.deleteMany({ where: { id: { in: traineeIds } } });
    }

    await prisma.instructors.deleteMany({ where: { course_id: id } });
    await prisma.equipment.deleteMany({ where: { course_id: id } });
    await prisma.facilities.deleteMany({ where: { course_id: id } });
    await prisma.textbooks.deleteMany({ where: { course_id: id } });
    await prisma.courses.delete({ where: { id } });

    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "과정을 찾을 수 없습니다." });
    throw err;
  }
}
