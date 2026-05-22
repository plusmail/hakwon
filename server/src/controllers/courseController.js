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
  try {
    await prisma.courses.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "과정을 찾을 수 없습니다." });
    throw err;
  }
}
