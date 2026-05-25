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

  /* Phase 1: 교과편성연계표 — 두 번 순회로 교과목명 병합셀 위치 무관하게 처리 */
  const subjects = [];
  const seenCodes = new Set();
  const bracketedCodeRe = /\[(\d{10}_\d{2}v\d+)\]/;
  const unitRe = /^([\w가-힣()\/ +·&\-]+?)\s+([1-8])\s+(\d{1,4})(?:\s|$)/;
  let nonNcsCurrent = null;

  // 교과목명 후보: 한글+공백·특수만, 2~40자, 헤더 아님
  const isSubjName = (l) =>
    /^[가-힣\s·&()\-\/]+$/.test(l) && l.length >= 2 && l.length <= 40 &&
    !/^교과목$|^NCS\s*능력단위|^수준$|^편성시간|^훈련교|^소계|^합계|^총\s*훈련시간/.test(l) &&
    !/^NCS\s*(전공|소양)교과$/.test(l) && !/^비\s*NCS/.test(l);

  /* ── Step A: 교과편성연계표 섹션 줄 수집 ── */
  const sect = []; // { l, sType, li }
  let inCurr = false, sType = "ncs_major";
  for (let li = 0; li < lines.length; li++) {
    const l = lines[li];
    if (isPageMarker(l)) continue;
    if (/^■\s*교과편성연계표/.test(l)) { inCurr = true; continue; }
    if (/^■/.test(l) && !/교과편성연계표/.test(l)) { inCurr = false; continue; }
    if (!inCurr) continue;
    if (l === "NCS 소양교과") { sType = "ncs_liberal"; continue; }
    if (l === "NCS 전공교과") { sType = "ncs_major"; continue; }
    if (/^비\s*NCS\s*교과\s*\(이론\)/.test(l)) { sType = "non_ncs_theory"; continue; }
    if (/^비\s*NCS\s*교과\s*\(실기\)/.test(l)) { sType = "non_ncs_practice"; continue; }
    sect.push({ l, sType, li });
  }

  /* ── Step B: 코드 항목과 교과목명 후보 수집 ── */
  const codeItems = []; // { ci, code, unitName, level, hours, sType, inlineName }
  const nameCands = [];  // { ci, name }

  for (let ci = 0; ci < sect.length; ci++) {
    const { l, sType: st, li } = sect[ci];
    const cm = bracketedCodeRe.exec(l);
    if (cm && (st === "ncs_major" || st === "ncs_liberal")) {
      const code = cm[1];
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      // [코드] 앞 텍스트 → 인라인 교과목명
      const inlineName = l.slice(0, l.indexOf(cm[0])).replace(/^\d+\s+/, "").trim();
      const afterCode = l.slice(l.indexOf(cm[0]) + cm[0].length).trim();
      const n1 = sect[ci + 1]?.l || "", n2 = sect[ci + 2]?.l || "";
      let row = unitRe.exec(afterCode) || unitRe.exec(afterCode + " " + n1) || unitRe.exec(afterCode + " " + n1 + " " + n2);
      if (!row) continue;
      codeItems.push({ ci, code, unitName: row[1].trim(), level: parseInt(row[2]), hours: parseInt(row[3]), sType: st, inlineName: isSubjName(inlineName) ? inlineName : null });
    } else if (isSubjName(l)) {
      nameCands.push({ ci, name: l.trim() });
    } else if (st === "non_ncs_theory" || st === "non_ncs_practice") {
      // 비NCS 처리 (기존 로직 유지)
      if (/^교과목\s+단원|^시간\s+훈련교|^등록된\s+비NCS|^총\s+훈련시간/.test(l)) {
        if (/^총\s+훈련시간/.test(l) && nonNcsCurrent) { subjects.push(nonNcsCurrent); nonNcsCurrent = null; }
        continue;
      }
      if (/^\d+\.\s/.test(l) || /\[\d+\]/.test(l) || /^[가-힣]+교과$/.test(l)) continue;
      if (/^\d{1,3}$/.test(l) && nonNcsCurrent) { nonNcsCurrent.training_hours = parseInt(l); subjects.push(nonNcsCurrent); nonNcsCurrent = null; continue; }
      if (/^[가-힣\s]+$/.test(l) && l.length >= 2) {
        if (nonNcsCurrent) subjects.push(nonNcsCurrent);
        nonNcsCurrent = { round_num: 0, name: l.trim(), is_ncs: false, ncs_unit_name: l.trim(), ncs_unit_code: "", eval_method: "", ncs_level: 0, training_hours: 0, sort_order: 0, subject_type: st, teaching_method: "", teaching_method_detail: "", eval_method_detail: "", ncs_units: [] };
      }
    }
  }
  if (nonNcsCurrent) subjects.push(nonNcsCurrent);

  /* ── Step C: 각 코드 항목에 교과목명 배정 ──
     우선순위:
     ① 인라인 이름(같은 줄 앞 텍스트)
     ② 직전 nameCand(8항목 내)
     ②b 직전 코드 항목과 인접(4항목 내)하면 교과목명 계승 — inline 병합셀 구조 처리
     ③ 직후 nameCand(15항목 내, 다음 코드 전)
     ④ fallback: unitName */
  const subjectGroupMap = new Map();
  const assignedNames = [];

  for (let k = 0; k < codeItems.length; k++) {
    const item = codeItems[k];

    let subjectName = item.inlineName;

    if (!subjectName) {
      // ② 직전 nameCand (가장 가까운 것, 8항목 내)
      for (let n = nameCands.length - 1; n >= 0; n--) {
        if (nameCands[n].ci < item.ci && item.ci - nameCands[n].ci <= 8) {
          subjectName = nameCands[n].name; break;
        }
        if (nameCands[n].ci < item.ci) break;
      }
    }

    // ②b 직전 코드 항목과 인접하면 교과목명 계승 (inline 병합셀: 이름이 첫 코드 줄에만 나오는 구조)
    if (!subjectName && k > 0 && item.ci - codeItems[k - 1].ci <= 4) {
      subjectName = assignedNames[k - 1];
    }

    if (!subjectName) {
      // ③ 직후 nameCand (15항목 내, 다음 코드 항목 이전)
      const nextCodeCi = k + 1 < codeItems.length ? codeItems[k + 1].ci : Infinity;
      for (const nc of nameCands) {
        if (nc.ci > item.ci && nc.ci < Math.min(item.ci + 15, nextCodeCi)) {
          subjectName = nc.name; break;
        }
      }
    }

    if (!subjectName) subjectName = item.unitName; // 최후 fallback
    assignedNames.push(subjectName);

    if (!subjectGroupMap.has(subjectName)) {
      const s = {
        round_num: subjects.length + 1, name: subjectName, is_ncs: true,
        ncs_unit_name: item.unitName, ncs_unit_code: item.code,
        eval_method: "", ncs_level: item.level, training_hours: item.hours,
        sort_order: subjects.length, subject_type: item.sType,
        teaching_method: "", teaching_method_detail: "", eval_method_detail: "",
        ncs_units: [],
      };
      subjectGroupMap.set(subjectName, s);
      subjects.push(s);
    }
    const s = subjectGroupMap.get(subjectName);
    s.ncs_units.push({ ncs_unit_name: item.unitName, ncs_unit_code: item.code, ncs_level: item.level, training_hours: item.hours, eval_method: "", sort_order: s.ncs_units.length });
  }

  // 다중 능력단위 교과목: training_hours = 합산
  for (const s of subjects) {
    if (s.ncs_units?.length > 1)
      s.training_hours = s.ncs_units.reduce((acc, u) => acc + (u.training_hours || 0), 0);
  }
  subjects.forEach((s, i) => { s.round_num = i + 1; s.sort_order = i; });

  /* Phase 2: 교수학습방법 매핑 */
  {
    const evalMethodRe = /(포트폴리오|문제해결시나리오|서술형시험|사례연구|평가자\s*질문|평가자\s*체크리스트|피평가자\s*체크리스트|일지\/저널|역할연기|구두발표|작업장\s*평가|작업장평가|지필평가|구술평가|관찰평가)\s*$/;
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
      const evalMethod = evalDetail.replace(/\s+/g, "").replace("작업장평가", "작업장평가");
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
      // 다중 능력단위: 각 unit에 개별 매핑
      if (sub.ncs_units?.length) {
        for (const unit of sub.ncs_units) {
          const key = unit.ncs_unit_name;
          const tm = teachMap[key] || teachMapNoSp[key.replace(/\s+/g, "")];
          if (tm) {
            unit.eval_method = tm.eval_method || "";
          }
        }
        // 교과목 대표값 = 첫 번째 능력단위 기준
        const first = sub.ncs_units[0];
        const tmFirst = teachMap[first.ncs_unit_name] || teachMapNoSp[first.ncs_unit_name.replace(/\s+/g, "")];
        if (tmFirst) {
          sub.teaching_method = tmFirst.teaching_method;
          sub.teaching_method_detail = tmFirst.teaching_method_detail;
          sub.eval_method = tmFirst.eval_method;
          sub.eval_method_detail = tmFirst.eval_method_detail;
        }
      } else {
        const key = sub.name || sub.ncs_unit_name;
        const tm = teachMap[key] || teachMapNoSp[key.replace(/\s+/g, "")];
        if (!tm) continue;
        Object.assign(sub, { teaching_method: tm.teaching_method, teaching_method_detail: tm.teaching_method_detail, eval_method: tm.eval_method, eval_method_detail: tm.eval_method_detail });
      }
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
