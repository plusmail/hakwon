import { prisma } from "../lib/db.js";

export async function getEquipment(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.equipment.findMany({
    where: course_id != null ? { course_id } : undefined,
    orderBy: [{ sort_order: "asc" }, { num: "asc" }],
  });
  res.json(rows);
}

export async function createEquipment(req, res) {
  const e = req.body;
  const row = await prisma.equipment.create({
    data: {
      course_id: e.course_id ?? null,
      num: e.num ?? 1,
      shared: e.shared ?? "공용",
      name: e.name ?? "",
      quantity: e.quantity ?? 1,
      location: e.location ?? "",
      manufacture_date: e.manufacture_date ?? "",
      sort_order: e.sort_order ?? 0,
    },
  });
  res.status(201).json(row);
}

export async function updateEquipment(req, res) {
  const e = req.body;
  try {
    await prisma.equipment.update({
      where: { id: Number(req.params.id) },
      data: {
        num: e.num ?? 1,
        shared: e.shared ?? "공용",
        name: e.name ?? "",
        quantity: e.quantity ?? 1,
        location: e.location ?? "",
        manufacture_date: e.manufacture_date ?? "",
        sort_order: e.sort_order ?? 0,
      },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "장비를 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteEquipment(req, res) {
  try {
    await prisma.equipment.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "장비를 찾을 수 없습니다." });
    throw err;
  }
}
