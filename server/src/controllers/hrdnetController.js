import { prisma } from "../lib/db.js";
import { extractPdfText, parseHrdnetText } from "../services/hrdnetService.js";

export async function debugPdf(req, res) {
  if (!req.file) return res.status(400).json({ message: "PDF 필요" });
  const text = await extractPdfText(req.file.buffer);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const q = (req.query.q || "").toLowerCase();
  res.json(q ? lines.filter((l) => l.toLowerCase().includes(q)) : lines);
}

export async function parsePdf(req, res) {
  if (!req.file) return res.status(400).json({ message: "PDF 파일을 첨부하세요." });
  const text = await extractPdfText(req.file.buffer);
  const parsed = parseHrdnetText(text);
  // 교과편성연계표 주변 라인을 디버그용으로 포함
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const start = lines.findIndex(l => /교과편성연계표/.test(l));
  parsed._debug_curriculum_lines = start >= 0 ? lines.slice(start, start + 60) : [];
  res.json(parsed);
}

export async function applyPdf(req, res) {
  const {
    course_id,
    course,
    subjects = [],
    instructors = [],
    facilities = [],
    equipment = [],
    textbooks = [],
  } = req.body;

  const result = await prisma.$transaction(async (tx) => {
    let cid = course_id ? Number(course_id) : null;
    if (!cid) {
      const c = await tx.courses.create({
        data: {
          name: course?.name ?? "임시과정",
          org_name: course?.org_name ?? "",
          description: course?.description ?? "",
        },
      });
      cid = c.id;
    }

    for (let i = 0; i < subjects.length; i++) {
      const s = subjects[i];
      try {
        const sub = await tx.subjects.create({
          data: {
            round_num: s.round_num ?? i + 1,
            name: s.name,
            is_ncs: s.is_ncs ? 1 : 0,
            ncs_unit_name: s.ncs_unit_name ?? "",
            ncs_unit_code: s.ncs_unit_code ?? "",
            eval_method: s.eval_method ?? "포트폴리오",
            subject_type: s.subject_type ?? "ncs_major",
            teaching_method: s.teaching_method ?? "",
            teaching_method_detail: s.teaching_method_detail ?? "",
            eval_method_detail: s.eval_method_detail ?? "",
            ncs_level: s.ncs_level ?? 0,
            training_hours: s.training_hours ?? 0,
            sort_order: s.sort_order ?? i,
            course_id: cid,
          },
        });
        // ncs_units 저장 (다중 능력단위)
        if (s.ncs_units?.length) {
          await tx.subject_ncs_units.createMany({
            data: s.ncs_units.map((u, i) => ({
              subject_id: sub.id,
              ncs_unit_name: u.ncs_unit_name ?? "",
              ncs_unit_code: u.ncs_unit_code ?? "",
              ncs_level: u.ncs_level ?? 0,
              training_hours: u.training_hours ?? 0,
              eval_method: u.eval_method ?? "",
              sort_order: i,
            })),
          });
        }

        if (s.teaching_method) {
          const ec = [
            s.teaching_method && `교수학습방법: ${s.teaching_method}`,
            s.teaching_method_detail && `상세방법: ${s.teaching_method_detail}`,
            s.eval_method_detail && `평가방법: ${s.eval_method_detail}`,
          ].filter(Boolean).join(" / ");
          await tx.form1_overview.create({
            data: { subject_id: sub.id, eval_considerations: ec },
          });
        }
      } catch (err) {
        console.error("[hrdnet subject]", err.message);
      }
    }

    for (const inst of instructors) {
      try {
        await tx.instructors.create({
          data: {
            name: inst.name,
            department: inst.department ?? "",
            specialization: inst.specialization ?? "",
            note: inst.note ?? "",
            status: inst.status ?? "ACTIVE",
            course_id: cid,
          },
        });
      } catch (err) {
        console.error("[hrdnet instructor]", err.message);
      }
    }

    for (let i = 0; i < facilities.length; i++) {
      const f = facilities[i];
      try {
        await tx.facilities.create({
          data: {
            course_id: cid,
            num: f.num ?? i + 1,
            facility_type: f.facility_type ?? "",
            name: f.name ?? "",
            area: f.area ?? 0,
            per_person_area: f.per_person_area ?? 0,
            is_rented: f.is_rented ? 1 : 0,
            sort_order: i,
          },
        });
      } catch (err) {
        console.error("[hrdnet facility]", err.message);
      }
    }

    for (let i = 0; i < equipment.length; i++) {
      const e = equipment[i];
      try {
        await tx.equipment.create({
          data: {
            course_id: cid,
            num: e.num ?? i + 1,
            shared: e.shared ?? "공용",
            name: e.name ?? "",
            quantity: e.quantity ?? 1,
            location: e.location ?? "",
            manufacture_date: e.manufacture_date ?? "",
            sort_order: i,
          },
        });
      } catch (err) {
        console.error("[hrdnet equipment]", err.message);
      }
    }

    for (let i = 0; i < textbooks.length; i++) {
      const t = textbooks[i];
      try {
        await tx.textbooks.create({
          data: {
            course_id: cid,
            num: t.num ?? i + 1,
            book_type: t.book_type ?? "시중교재",
            title: t.title ?? "",
            author: t.author ?? "",
            publisher: t.publisher ?? "",
            publish_date: t.publish_date ?? "",
            price: t.price ?? 0,
            sort_order: i,
          },
        });
      } catch (err) {
        console.error("[hrdnet textbook]", err.message);
      }
    }

    const courseRow = await tx.courses.findUnique({ where: { id: cid } });
    return {
      ok: true,
      course_id: cid,
      course: courseRow,
      subject_count: subjects.length,
      instructor_count: instructors.length,
      facility_count: facilities.length,
      equipment_count: equipment.length,
      textbook_count: textbooks.length,
    };
  });

  res.json(result);
}
