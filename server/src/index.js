import app from "./app.js";
import { prisma } from "./lib/db.js";

const PORT = 4000;

async function bootstrap() {
  /* 기본 과정 생성 및 기존 데이터 마이그레이션 */
  const setting = await prisma.settings.findUnique({ where: { key: "course_name" } });
  const name = setting?.value || "기본 과정";

  await prisma.courses.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1, name },
  });

  await prisma.trainees.updateMany({ where: { course_id: null }, data: { course_id: 1 } });
  await prisma.subjects.updateMany({ where: { course_id: null }, data: { course_id: 1 } });
  await prisma.instructors.updateMany({ where: { course_id: null }, data: { course_id: 1 } });

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error("서버 시작 오류:", err);
  process.exit(1);
});
