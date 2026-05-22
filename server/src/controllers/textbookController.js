import { prisma } from "../lib/db.js";

export async function getTextbooks(req, res) {
  const course_id = req.query.course_id ? Number(req.query.course_id) : undefined;
  const rows = await prisma.textbooks.findMany({
    where: course_id != null ? { course_id } : undefined,
    orderBy: [{ sort_order: "asc" }, { num: "asc" }],
  });
  res.json(rows);
}

export async function createTextbook(req, res) {
  const t = req.body;
  const row = await prisma.textbooks.create({
    data: {
      course_id: t.course_id ?? null,
      num: t.num ?? 1,
      book_type: t.book_type ?? "시중교재",
      title: t.title ?? "",
      author: t.author ?? "",
      publisher: t.publisher ?? "",
      publish_date: t.publish_date ?? "",
      price: t.price ?? 0,
      sort_order: t.sort_order ?? 0,
    },
  });
  res.status(201).json(row);
}

export async function updateTextbook(req, res) {
  const t = req.body;
  try {
    await prisma.textbooks.update({
      where: { id: Number(req.params.id) },
      data: {
        num: t.num ?? 1,
        book_type: t.book_type ?? "시중교재",
        title: t.title ?? "",
        author: t.author ?? "",
        publisher: t.publisher ?? "",
        publish_date: t.publish_date ?? "",
        price: t.price ?? 0,
        sort_order: t.sort_order ?? 0,
      },
    });
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교재를 찾을 수 없습니다." });
    throw err;
  }
}

export async function deleteTextbook(req, res) {
  try {
    await prisma.textbooks.delete({ where: { id: Number(req.params.id) } });
    res.status(204).send();
  } catch (err) {
    if (err.code === "P2025") return res.status(404).json({ message: "교재를 찾을 수 없습니다." });
    throw err;
  }
}
