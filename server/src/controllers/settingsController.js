import { prisma } from "../lib/db.js";

export async function getSettings(req, res) {
  const rows = await prisma.settings.findMany();
  const obj = {};
  for (const { key, value } of rows) obj[key] = value;
  res.json(obj);
}

export async function updateSettings(req, res) {
  const entries = Object.entries(req.body);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.settings.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      })
    )
  );
  res.json({ ok: true });
}
