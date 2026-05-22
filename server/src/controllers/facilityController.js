import { prisma } from "../lib/db.js";

export async function getFacilities(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.facilities.findMany({
    where: course_id != null ? { course_id } : undefined,
    orderBy: [{ sort_order: "asc" }, { num: "asc" }],
  });
  res.json(rows);
}

export async function createFacility(req, res) {
  const f = req.body;
  const row = await prisma.facilities.create({
    data: {
      course_id: f.course_id ?? null,
      num: f.num ?? 1,
      facility_type: f.facility_type ?? "",
      name: f.name ?? "",
      area: f.area ?? 0,
      per_person_area: f.per_person_area ?? 0,
      is_rented: f.is_rented ? 1 : 0,
      sort_order: f.sort_order ?? 0,
    },
  });
  res.status(201).json(row);
}

export async function updateFacility(req, res) {
  const f = req.body;
  try {
    await prisma.facilities.update({
      where: { id: Number(req.params.id) },
      data: {
        num: f.num ?? 1,
        facility_type: f.facility_type ?? "",
        name: f.name ?? "",
        area: f.area ?? 0,
        per_person_area: f.per_person_area ?? 0,
        is_rented: f.is_rented ? 1 : 0,
        sort_order: f.sort_order ?? 0,
      },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "시설을 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteFacility(req, res) {
  try {
    await prisma.facilities.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "시설을 찾을 수 없습니다." });
    throw err;
  }
}
