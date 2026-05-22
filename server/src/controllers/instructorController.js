import { prisma } from "../lib/db.js";

export async function getInstructors(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.instructors.findMany({
    where: course_id != null ? { course_id } : undefined,
    orderBy: { name: "asc" },
  });
  res.json(rows);
}

export async function createInstructor(req, res) {
  const { name, department, position, specialization, status, note, course_id } = req.body;
  if (!name) return res.status(400).json({ message: "이름은 필수입니다." });
  const row = await prisma.instructors.create({
    data: {
      name,
      department: department ?? "",
      position: position ?? "",
      specialization: specialization ?? "",
      status: status ?? "ACTIVE",
      note: note ?? "",
      course_id: course_id ?? null,
    },
  });
  res.status(201).json(row);
}

export async function updateInstructor(req, res) {
  const { name, department, position, specialization, status, note } = req.body;
  try {
    await prisma.instructors.update({
      where: { id: Number(req.params.id) },
      data: {
        name,
        department: department ?? "",
        position: position ?? "",
        specialization: specialization ?? "",
        status: status ?? "ACTIVE",
        note: note ?? "",
      },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교강사를 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteInstructor(req, res) {
  try {
    await prisma.instructors.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교강사를 찾을 수 없습니다." });
    throw err;
  }
}
