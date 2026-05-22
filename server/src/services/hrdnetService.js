import { extractPdfText } from "./ncsService.js";

export { extractPdfText };

/* ── HRD-Net PDF 텍스트 파싱 ── */
export function parseHrdnetText(rawText) {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const full = lines.join("\n");

  const isPageMarker = (l) =>
    /^--\s+\d+\s+of\s+\d+\s+--|^페이지번호\s*:|^출력일자\s*:|^\/\s+\//.test(l);

  /* 기관명 */
  let orgName = "";
  for (const l of lines) {
    if (!l.includes("훈련기관명")) continue;
    const after = l.replace(/.*훈련기관명\s*/, "").split(/\s{2,}|\t|훈련기관번호/)[0].trim();
    if (after) { orgName = after; break; }
  }

  /* 과정명 */
  let courseName = "";
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes("훈련과정명")) continue;
    const after = lines[i].replace(/.*훈련과정명\s*/, "").split(/\t/)[0].trim();
    courseName = after || (lines[i + 1] || "").trim();
    if (courseName) break;
  }

  /* 메타 */
  const levelMatch = full.match(/훈련수준\s+Level\s*(\d)/i);
  const hoursMatch = full.match(/집체\s*훈련시간\s+(\d+)\s*시간/);
  const descParts = [];
  const ncsJobLine = lines.find((l) => /NCS\s*직종.*세분류/.test(l));
  if (ncsJobLine) {
    const ncsJob = ncsJobLine.replace(/.*NCS\s*직종[^[]*/, "").trim().split("\n")[0];
    if (ncsJob) descParts.push(`NCS직종: ${ncsJob}`);
  }
  if (levelMatch) descParts.push(`훈련수준: Level ${levelMatch[1]}`);
  if (hoursMatch) descParts.push(`집체훈련시간: ${hoursMatch[1]}시간`);

  /* Phase 1: 교과편성연계표 */
  const subjects = [];
  const seenCodes = new Set();
  const bracketedCodeRe = /\[(\d{10}_\d{2}v\d+)\]/;
  const unitRe = /^([\w가-힣()\/ +·&\-]+?)\s+([1-8])\s+(\d{1,4})(?:\s|$)/;
  let inCurriculum = false, subjectType = "ncs_major", nonNcsCurrent = null;

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (isPageMarker(line)) continue;
    if (/^■\s*교과편성연계표/.test(line) || line === "■ 교과편성연계표") { inCurriculum = true; continue; }
    if (/^■/.test(line) && !/교과편성연계표/.test(line)) inCurriculum = false;
    if (!inCurriculum) continue;

    if (line === "NCS 소양교과")                      { subjectType = "ncs_liberal";      continue; }
    if (line === "NCS 전공교과")                      { subjectType = "ncs_major";         continue; }
    if (/^비\s*NCS\s*교과\s*\(이론\)/.test(line))   { subjectType = "non_ncs_theory";    continue; }
    if (/^비\s*NCS\s*교과\s*\(실기\)/.test(line))   { subjectType = "non_ncs_practice";  continue; }

    const cm = bracketedCodeRe.exec(line);
    if (cm && (subjectType === "ncs_liberal" || subjectType === "ncs_major")) {
      const code = cm[1];
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      const afterCode = line.slice(line.indexOf(cm[0]) + cm[0].length).trim();
      const combined = afterCode + " " + (lines[li + 1] || "");
      let row = unitRe.exec(afterCode) || unitRe.exec(combined);
      if (!row) row = unitRe.exec(combined + " " + (lines[li + 2] || ""));
      if (row) {
        subjects.push({
          round_num: subjects.length + 1, name: row[1].trim(),
          is_ncs: true, ncs_unit_name: row[1].trim(), ncs_unit_code: code,
          eval_method: "포트폴리오", ncs_level: parseInt(row[2]),
          training_hours: parseInt(row[3]), sort_order: subjects.length,
          subject_type: subjectType, teaching_method: "",
          teaching_method_detail: "", eval_method_detail: "",
        });
      }
      continue;
    }

    if (subjectType === "non_ncs_theory" || subjectType === "non_ncs_practice") {
      if (/^교과목\s+단원|^시간\s+훈련교|^등록된\s+비NCS|^총\s+훈련시간/.test(line)) {
        if (/^총\s+훈련시간/.test(line) && nonNcsCurrent) { subjects.push(nonNcsCurrent); nonNcsCurrent = null; }
        continue;
      }
      if (/^\d+\.\s/.test(line) || /\[\d+\]/.test(line)) continue;
      if (/^[가-힣]+교과$/.test(line)) continue;
      if (/^\d{1,3}$/.test(line) && nonNcsCurrent) {
        nonNcsCurrent.training_hours = parseInt(line);
        subjects.push(nonNcsCurrent); nonNcsCurrent = null; continue;
      }
      if (/^[가-힣\s]+$/.test(line) && line.length >= 2) {
        if (nonNcsCurrent) subjects.push(nonNcsCurrent);
        nonNcsCurrent = {
          round_num: 0, name: line.trim(), is_ncs: false,
          ncs_unit_name: line.trim(), ncs_unit_code: "",
          eval_method: "포트폴리오", ncs_level: 0, training_hours: 0,
          sort_order: 0, subject_type: subjectType,
          teaching_method: "", teaching_method_detail: "", eval_method_detail: "",
        };
      }
    }
  }
  if (nonNcsCurrent) subjects.push(nonNcsCurrent);
  subjects.forEach((s, i) => { s.round_num = i + 1; s.sort_order = i; });

  /* Phase 2: 교수학습방법 매핑 */
  {
    const evalMethodRe = /(문제해결시나리오|포트폴리오|지필평가|작업장\s*평가|구술평가|관찰평가)\s*$/;
    const teachingKwRe = /(혼합형|단독강의|현장훈련\S*)/;
    const teachMap = {};

    for (let li = 0; li < lines.length; li++) {
      if (isPageMarker(lines[li])) continue;
      let line = lines[li];
      if (!/^NCS\s+(전공|소양)교과\s+/.test(line) && !/^비\s*NCS\s*교과/.test(line)) continue;
      if (!teachingKwRe.test(line)) {
        const next = lines[li + 1] || "";
        if (teachingKwRe.test(next)) line = line + " " + next;
        else continue;
      }
      if (!evalMethodRe.test(line)) continue;
      const evalM = evalMethodRe.exec(line);
      const evalDetail = evalM[1];
      const evalMethod = evalDetail === "문제해결시나리오" ? "포트폴리오" : evalDetail;
      let rest = line
        .replace(/^NCS\s+(전공|소양)교과\s+/, "")
        .replace(/^비\s*NCS\s*교과\([^)]*\)\s+/, "");
      const kwM = teachingKwRe.exec(rest);
      if (!kwM) continue;
      const unitName = rest.slice(0, kwM.index).trim();
      const method = kwM[1];
      const afterKw = rest.slice(kwM.index + kwM[0].length).trim();
      const evalIdx = afterKw.lastIndexOf(evalDetail);
      const detail = evalIdx > 0 ? afterKw.slice(0, evalIdx).trim() : "";
      teachMap[unitName] = { teaching_method: method, teaching_method_detail: detail, eval_method: evalMethod, eval_method_detail: evalDetail };
    }

    const teachMapNoSp = Object.fromEntries(Object.entries(teachMap).map(([k, v]) => [k.replace(/\s+/g, ""), v]));
    for (const sub of subjects) {
      const key = sub.name || sub.ncs_unit_name;
      const tm = teachMap[key] || teachMapNoSp[key.replace(/\s+/g, "")];
      if (!tm) continue;
      Object.assign(sub, { teaching_method: tm.teaching_method, teaching_method_detail: tm.teaching_method_detail, eval_method: tm.eval_method, eval_method_detail: tm.eval_method_detail });
    }
  }

  /* Phase 3: 강사 */
  const instructors = [];
  {
    const instrStart = lines.findIndex((l) => /^■/.test(l) && l.includes("훈련교") && l.includes("강사"));
    if (instrStart !== -1) {
      for (let i = instrStart + 1; i < lines.length; i++) {
        if (/^■/.test(lines[i])) break;
        if (isPageMarker(lines[i])) continue;
        const m = lines[i].match(/^(\d+)\s+(\S+)\s+\[(\d+)\]([\w가-힣]+)\s+(\d+)\s+([\d.]+)/);
        if (m) instructors.push({ name: m[2], department: m[4], specialization: m[3], note: `변경회차: ${m[5]}, 평가점수: ${m[6]}`, status: "ACTIVE" });
      }
    }
  }

  /* Phase 4: 시설 */
  const facilities = [];
  {
    const facStart = lines.findIndex((l) => /^■\s*훈련시설/.test(l));
    if (facStart !== -1) {
      for (let i = facStart + 1; i < lines.length; i++) {
        const l = lines[i];
        if (/^■/.test(l)) break;
        if (isPageMarker(l) || /^연번\s+시설/.test(l)) continue;
        const m = l.match(/^(\d+)\s+([\w가-힣]+)\s+(.+?)\s+([\d.]+)㎡\s+([\d.]+)㎡\s+(임차|자가)\s*$/);
        if (m) facilities.push({ num: parseInt(m[1]), facility_type: m[2], name: m[3].trim(), area: parseFloat(m[4]), per_person_area: parseFloat(m[5]), is_rented: m[6] === "임차" ? 1 : 0, sort_order: facilities.length });
      }
    }
  }

  /* Phase 5: 장비 */
  const equipment = [];
  {
    function parseEquipRow(text) {
      text = text.replace(/\s+/g, " ").trim();
      const m = text.match(/^(\d+)\s+(공용|전용)\s+(.*)/s);
      if (!m) return null;
      const num = parseInt(m[1]), shared = m[2];
      let rest = m[3].trim();
      const locM = rest.match(/\s+(\d{1,3})\s+([가-힣]\S*(?:\s+\S+)*)$/);
      if (!locM) return { num, shared, name: rest, quantity: null, location: "", manufacture_date: "" };
      const quantity = parseInt(locM[1]);
      const location = locM[2].trim();
      rest = rest.slice(0, rest.length - locM[0].length);
      let manufacture_date = "";
      const dateM = rest.match(/\s+(\d{8})\s*$/);
      if (dateM) { manufacture_date = dateM[1]; rest = rest.slice(0, rest.length - dateM[0].length); }
      return { num, shared, name: rest.trim(), quantity, location, manufacture_date };
    }

    let buf = null, inEquip = false;
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      if (/^■\s*훈련장비/.test(l)) { inEquip = true; continue; }
      if (!inEquip) continue;
      if (isPageMarker(l) || /^■\s*훈련장비/.test(l) || /^연번\s+구분\s+장비명/.test(l)) continue;
      if (/^장비\s*관련\s*보충/.test(l) || (/^■/.test(l) && !/^■\s*훈련장비/.test(l))) {
        inEquip = false;
        if (buf) { const p = parseEquipRow(buf); if (p) equipment.push(p); buf = null; }
        continue;
      }
      if (/^\d+\s+(공용|전용)\s+/.test(l)) {
        if (buf) { const p = parseEquipRow(buf); if (p) equipment.push(p); }
        buf = l;
      } else if (buf) {
        buf += " " + l;
      }
    }
    if (buf) { const p = parseEquipRow(buf); if (p) equipment.push(p); }
  }

  /* Phase 6: 교재 */
  const textbooks = [];
  {
    function parseTextRow(text) {
      text = text.replace(/\s+/g, " ").trim();
      text = text
        .replace(/저\s*자\s*\(\s*글\s*\)/g, "저자(글)")
        .replace(/지\s+음/g, "지음")
        .replace(/번\s+역/g, "번역");
      const m = text.match(/^(\d+)\s+(시중교재|부교재|주교재|보조교재|자체교재)\s+(.*)/s);
      if (!m) return null;
      const num = parseInt(m[1]), book_type = m[2];
      let rest = m[3].trim();
      const priceM = rest.match(/\s+([\d,]+)\s*$/);
      const price = priceM ? parseInt(priceM[1].replace(/,/g, "")) : 0;
      if (priceM) rest = rest.slice(0, rest.length - priceM[0].length).trim();
      const dateM = rest.match(/(\d{4}-\d{2}-\d{2})/);
      const publish_date = dateM ? dateM[1] : "";
      let title = rest, author = "", publisher = "";
      if (dateM) {
        const beforeDate = rest.slice(0, rest.indexOf(dateM[0])).trim();
        const tokens = beforeDate.split(/\s+/);
        publisher = tokens.pop() || "";
        let ta = tokens.join(" ").trim();
        const taTokens = ta.split(/\s+/);
        if (taTokens[taTokens.length - 1] === publisher) {
          author = publisher;
          title = taTokens.slice(0, -1).join(" ");
        } else {
          const authorRe = /([가-힣]+(?:\s*[,，]\s*[가-힣]+)*)\s+(지음|저자\(글\)(?:\s*·\s*[가-힣]+\s+번역)?|저자(?:\(글\))?|번역)\s*$/;
          const aM = authorRe.exec(ta);
          if (aM) {
            let nameStart = aM.index;
            if (!/[,，]/.test(aM[1]) && aM[1].length <= 2) {
              const before = ta.slice(0, aM.index).trimEnd();
              const prevM = before.match(/([가-힣]+)\s*$/);
              if (prevM) nameStart = before.lastIndexOf(prevM[1]);
            }
            author = ta.slice(nameStart, aM.index + aM[0].length).trim();
            title = ta.slice(0, nameStart).trim();
          } else {
            const lastKorM = ta.match(/\s+([가-힣]{2,4})\s*$/);
            if (lastKorM) { author = lastKorM[1]; title = ta.slice(0, ta.length - lastKorM[0].length).trim(); }
            else title = ta;
          }
        }
      }
      return { num, book_type, title, author, publisher, publish_date, price };
    }

    let buf = null, inText = false;
    for (let li = 0; li < lines.length; li++) {
      const l = lines[li];
      if (/^■\s*훈련교재/.test(l)) { inText = true; continue; }
      if (!inText) continue;
      if (isPageMarker(l) || /^■\s*훈련교재/.test(l) || /^연번\s+구분\s+교재명/.test(l)) continue;
      if (/^■/.test(l) && !/^■\s*훈련교재/.test(l)) {
        inText = false;
        if (buf) { const p = parseTextRow(buf); if (p) textbooks.push(p); buf = null; }
        continue;
      }
      if (/^\d+\s+(시중교재|부교재|주교재|보조교재|자체교재)(\s+|$)/.test(l)) {
        if (buf) { const p = parseTextRow(buf); if (p) textbooks.push(p); }
        buf = l;
      } else if (buf) {
        buf += " " + l;
      }
    }
    if (buf) { const p = parseTextRow(buf); if (p) textbooks.push(p); }
  }

  return { course: { name: courseName, org_name: orgName, description: descParts.join(" | ") }, subjects, instructors, facilities, equipment, textbooks };
}
