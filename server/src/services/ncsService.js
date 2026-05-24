import https from "https";
import http from "http";
import { URL } from "url";
import { load as cheerioLoad } from "cheerio";
import { PDFParse } from "pdf-parse";

export const NCS_M_ORIGIN = "https://m.ncs.go.kr";

/* ── 범용 HTTP(S) fetch ── */
export function fetchUrl(urlStr, opts = {}, _redirects = 0) {
  if (_redirects > 5) return Promise.reject(new Error("너무 많은 리다이렉트"));
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const lib = parsed.protocol === "https:" ? https : http;
    const bodyBuf = opts.body ? Buffer.from(opts.body, "utf-8") : null;
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120",
      "Accept-Language": "ko-KR,ko;q=0.9",
      Accept: opts.binary
        ? "application/pdf,application/octet-stream,*/*"
        : "text/html,application/xhtml+xml,*/*;q=0.8",
      ...(opts.headers || {}),
    };
    if (opts.cookies) headers["Cookie"] = opts.cookies;
    if (bodyBuf) headers["Content-Length"] = bodyBuf.length;
    const reqOpts = {
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: opts.method || "GET",
      headers,
      timeout: 20000,
    };
    const req = lib.request(reqOpts, (res) => {
      const setCookie = res.headers["set-cookie"];
      if (setCookie && opts.cookieJar) {
        setCookie.forEach((c) => {
          const kv = c.split(";")[0].trim();
          const eq = kv.indexOf("=");
          if (eq > 0) opts.cookieJar[kv.slice(0, eq)] = kv.slice(eq + 1);
        });
      }
      if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
        res.resume();
        const loc = res.headers.location;
        if (!loc) return reject(new Error("리다이렉트 위치 없음"));
        const next = loc.startsWith("http") ? loc : `${parsed.origin}${loc}`;
        const newCookies = opts.cookieJar
          ? Object.entries(opts.cookieJar).map(([k, v]) => `${k}=${v}`).join("; ")
          : opts.cookies;
        return fetchUrl(next, { ...opts, cookies: newCookies, body: undefined, method: "GET" }, _redirects + 1)
          .then(resolve)
          .catch(reject);
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const buf = Buffer.concat(chunks);
        resolve(opts.binary ? buf : buf.toString("utf-8"));
      });
      res.on("error", reject);
    });
    req.on("timeout", () => { req.destroy(); reject(new Error("HTTP 요청 타임아웃")); });
    req.on("error", reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

/* ── NCS 키워드 검색 ── */
export async function searchNcsUnits(query) {
  const cookieJar = {};
  await fetchUrl(`${NCS_M_ORIGIN}/mobile/index.do`, { cookieJar });
  const sessionCookie = Object.entries(cookieJar).map(([k, v]) => `${k}=${v}`).join("; ");

  const body = new URLSearchParams({
    searchKeyword: query,
    pageUseYn: "Y",
    pageIndex: "0",
    keywordSearchSday: "",
    keywordSearchEday: "",
  }).toString();

  const html = await fetchUrl(`${NCS_M_ORIGIN}/unity/th03/selectKeywordSearch.do`, {
    method: "POST",
    body,
    cookies: sessionCookie,
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: `${NCS_M_ORIGIN}/unity/th03/ncsSearchMain.do?tabNo=1`,
    },
  });

  const results = [];
  const fnViewRe = /fn_view\('([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'(true|false)'\)/g;
  const $ = cheerioLoad(html);
  const seen = new Set();

  $("[onclick]").each((_, el) => {
    const oc = $(el).attr("onclick") || "";
    fnViewRe.lastIndex = 0;
    let m;
    while ((m = fnViewRe.exec(oc)) !== null) {
      const key = `${m[7]}_${m[8]}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          dutySvcNo: m[1], ncsLclasCd: m[2], ncsMclasCd: m[3], ncsSclasCd: m[4],
          ncsSubdCd: m[5], ncsClCd: m[7], doCompeUnit: m[8],
          label: $(el).text().trim(),
        });
      }
    }
  });

  fnViewRe.lastIndex = 0;
  const allText = $.html();
  let m2;
  while ((m2 = fnViewRe.exec(allText)) !== null) {
    const key = `${m2[7]}_${m2[8]}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push({
        dutySvcNo: m2[1], ncsLclasCd: m2[2], ncsMclasCd: m2[3], ncsSclasCd: m2[4],
        ncsSubdCd: m2[5], ncsClCd: m2[7], doCompeUnit: m2[8],
        label: "",
      });
    }
  }
  return { results, sessionCookie };
}

export async function getNcsCompeUnits(dutySvcNo, ncsLclasCd, ncsMclasCd, ncsSclasCd, ncsSubdCd, cookies) {
  const url = `${NCS_M_ORIGIN}/unity/th03/getCompeUnit.do?dutySvcNo=${encodeURIComponent(dutySvcNo)}&ncsLclasCd=${ncsLclasCd}&ncsMclasCd=${ncsMclasCd}&ncsSclasCd=${ncsSclasCd}&ncsSubdCd=${ncsSubdCd}`;
  const json = await fetchUrl(url, { cookies });
  try { return JSON.parse(json).data || []; } catch { return []; }
}

export async function getNcsSubdList(ncsLclasCd, ncsMclasCd, ncsSclasCd, cookies) {
  const url = `${NCS_M_ORIGIN}/unity/th03/getSubdCd.do?ncsLclasCd=${ncsLclasCd}&ncsMclasCd=${ncsMclasCd}&ncsSclasCd=${ncsSclasCd}`;
  const json = await fetchUrl(url, { cookies });
  try { return JSON.parse(json).data || []; } catch { return []; }
}

export function parseNcsCode(raw) {
  const s = raw.trim();
  const isLM = /^LM/i.test(s);
  const digits = isLM ? s.slice(2) : s;
  const m = digits.match(/^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})_(\d{2}v\d+)$/);
  if (!m) return null;
  return {
    type: isLM ? "LM" : "NCS",
    ncsLclasCd: m[1], ncsMclasCd: m[2], ncsSclasCd: m[3],
    ncsSubdCd: m[4], unitSeq: m[5], version: m[6], baseCode: digits,
  };
}

export async function lookupByCode(parsed, cookies) {
  const subdList = await getNcsSubdList(parsed.ncsLclasCd, parsed.ncsMclasCd, parsed.ncsSclasCd, cookies);
  const subd = subdList.find((s) => s.ncsSubdCd === parsed.ncsSubdCd);
  if (!subd) return null;
  const units = await getNcsCompeUnits(subd.dutySvcNo, parsed.ncsLclasCd, parsed.ncsMclasCd, parsed.ncsSclasCd, parsed.ncsSubdCd, cookies);
  const unit = units.find((u) => u.ncsClCd === parsed.baseCode) || units.find((u) => u.ncsCompeUnitCd === parsed.unitSeq);
  if (!unit) return null;
  return { unit, subd };
}

/* ── PDF 페이지별 텍스트 추출 (뷰어용, 스킵 없음) ── */
export async function extractPdfPages(pdfBuf) {
  const parser = new PDFParse({ data: pdfBuf });
  const result = await Promise.race([
    parser.getText(),
    new Promise((_, reject) => setTimeout(() => reject(new Error("PDF 파싱 타임아웃")), 30000)),
  ]);
  return (result.pages || []).map((p) => ({ num: p.num, text: p.text || "" }));
}

/* ── PDF 텍스트 추출 ──
   skipFrontPages: true 일 때만 학습모듈 앞부분(표지~머리말) 스킵.
   HRD-Net 등 다른 PDF는 반드시 false(기본값)로 호출해야 1페이지 정보가 보임. */
export async function extractPdfText(pdfBuf, { skipFrontPages = false } = {}) {
  const parser = new PDFParse({ data: pdfBuf });
  const result = await Promise.race([
    parser.getText(),
    new Promise((_, reject) => setTimeout(() => reject(new Error("PDF 파싱 타임아웃 (30초)")), 30000)),
  ]);

  const pages = result.pages;
  if (!skipFrontPages || !pages?.length || pages.length <= 10) return result.text || "";

  /* 앞 15페이지에서 '차례' 페이지 탐색 */
  let startPage = 3;
  for (let i = 0; i < Math.min(pages.length, 15); i++) {
    if (/차\s*례/.test(pages[i].text || "")) {
      startPage = pages[i].num;
      break;
    }
  }

  return pages
    .filter((p) => p.num >= startPage)
    .map((p) => p.text)
    .join("\n\n");
}

/* ── NCS PDF 텍스트 파싱 ── */
export function parseNcsText(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const full = lines.join("\n");

  /* 구간 추출: 여러 후보 키워드를 순서대로 시도 */
  const between = (startCandidates, endCandidates) => {
    const starts = Array.isArray(startCandidates) ? startCandidates : [startCandidates];
    const ends   = Array.isArray(endCandidates)   ? endCandidates   : [endCandidates];

    let si = -1;
    let startLen = 0;
    for (const s of starts) {
      const pos = full.indexOf(s);
      if (pos !== -1 && (si === -1 || pos < si)) { si = pos; startLen = s.length; }
    }
    if (si === -1) return "";
    const afterSi = si + startLen;

    let ei = -1;
    for (const e of ends) {
      const pos = full.indexOf(e, afterSi);
      if (pos !== -1 && (ei === -1 || pos < ei)) ei = pos;
    }
    return ei === -1 ? full.slice(afterSi) : full.slice(afterSi, ei);
  };

  const listItems = (section) =>
    section.split("\n")
      .map((l) => l.replace(/^[•·▪▸○●\-–—]\s*/, "").replace(/^\d+\.\s*/, "").trim())
      .filter((l) => l.length > 3);

  /* ── 능력단위명 ── */
  const unitNameLine = lines.find((l) => /능력단위\s*명칭|능력단위명/.test(l));
  const unitName = unitNameLine
    ? unitNameLine.replace(/능력단위\s*명칭?\s*[:：]?\s*/, "").trim()
    : "";

  /* ── 내용체계 표 파싱 (학습모듈 PDF) ── */
  const extractContentStructure = () => {
    const section = between(
      ["내용 체계", "내용체계"],
      ["선수 학습", "선수학습", "학습 목표", "학습목표", "학습모듈 목표", "◆ 학습", "□ 학습", "학습하기"]
    );
    if (!section || section.length < 30) return [];

    const skipSet = new Set([
      "학습명", "학습 내용", "학습내용", "세부 내용", "세부내용",
      "기기", "장비", "공구", "기기(장비·공구)", "기기(장비 및 공구)",
      "시간", "시간(H)", "방법", "교수방법", "교수 방법",
    ]);
    const isTopicLine = (l) =>
      /^(?:학습\s+)?\d+-\d+\.\s+\S.+하기/.test(l) ||
      (/^\d+\.\s+\S.+하기$/.test(l) && l.length <= 60);

    const csItems = [];
    let curName = null;
    let curContent = [];

    for (const line of section.split("\n").map((l) => l.trim()).filter(Boolean)) {
      if (skipSet.has(line)) continue;
      if (isTopicLine(line)) {
        if (curName) csItems.push({ element_name: curName, criteria: curContent.join("\n") });
        curName = line.replace(/^학습\s+/, "").trim();
        curContent = [];
      } else if (curName) {
        if (/^\d{1,3}$/.test(line)) continue;
        curContent.push(line.replace(/^[•·▪▸○●\-–—]\s*/, ""));
      }
    }
    if (curName) csItems.push({ element_name: curName, criteria: curContent.join("\n") });
    return csItems;
  };

  const contentStructureItems = extractContentStructure();
  const isLearningModule = contentStructureItems.length > 0;

  /* ── 훈련목표 ──
     학습모듈 PDF: 학습모듈 목표 우선
     능력단위 기술서 PDF: 능력단위 정의 우선 */
  let unitDef;
  if (isLearningModule) {
    unitDef = between(
      ["학습모듈 목표", "학습 목표", "학습목표"],
      ["선수학습", "선수 학습", "내용 체계", "내용체계", "학습하기"]
    ).trim().replace(/\s+/g, " ").slice(0, 800);
    if (unitDef.length < 30) {
      unitDef = between(
        ["능력단위 정의", "능력단위정의"],
        ["능력단위 요소", "능력단위요소", "수행준거", "적용범위"]
      ).trim().replace(/\s+/g, " ").slice(0, 800);
    }
  } else {
    unitDef = between(
      ["능력단위 정의", "능력단위정의"],
      ["능력단위 요소", "능력단위요소", "수행준거", "적용범위"]
    ).trim().replace(/\s+/g, " ").slice(0, 800);
    if (unitDef.length < 30) {
      unitDef = between(
        ["학습모듈 목표", "학습 목표", "학습목표"],
        ["선수학습", "학습하기", "학습 내용", "수행 내용", "능력단위 요소"]
      ).trim().replace(/\s+/g, " ").slice(0, 800);
    }
  }

  /* ── 훈련요소 및 수행 내용 및 기준 ── */
  let elements;
  let form2Items;

  if (isLearningModule) {
    /* 학습모듈 PDF: 내용체계의 학습명(주제목)을 훈련요소로, 학습 내용을 수행 내용 및 기준으로 */
    elements = contentStructureItems.map((i) => i.element_name);
    form2Items = contentStructureItems;
  } else {
    /* 능력단위 기술서 PDF: 기존 방식 */
    const elementSection = between(
      ["능력단위 요소", "능력단위요소"],
      ["적용범위", "작업상황", "평가지침"]
    );
    const searchIn = elementSection || full;
    elements = [];

    /* 1차: 번호+이름 패턴 */
    const elRegexNumbered = /\d+[.\-]\d+(?:[.\-]\d+)*\.?\s{0,3}([^\n\r]{3,50}하기)/g;
    let em;
    while ((em = elRegexNumbered.exec(searchIn)) !== null) {
      const name = em[1].replace(/^\s+/, "").replace(/\s+$/, "");
      if (name.length >= 3 && !elements.includes(name)) elements.push(name);
    }

    /* 2차 폴백: 줄 전체가 "~하기"로 끝나는 짧은 줄 */
    if (elements.length === 0) {
      lines.forEach((line) => {
        const cleaned = line.replace(/^[\d.\-]+\.?\s+/, "").trim();
        if (cleaned.endsWith("하기") && cleaned.length >= 4 && cleaned.length <= 50) {
          if (!elements.includes(cleaned)) elements.push(cleaned);
        }
      });
    }

    form2Items = elements.map((elName) => {
      const elIdx = full.indexOf(elName);
      if (elIdx === -1) return { element_name: elName, criteria: "" };
      const block = full.slice(elIdx, elIdx + 2500);

      const si = block.indexOf("수행준거");
      if (si === -1) {
        const criRe = /\d+(?:\.\d+){2,4}\.?\s+([^\n\r]{5,200}(?:있다|한다|한다\.))/g;
        const criLines = [];
        let cm;
        while ((cm = criRe.exec(block)) !== null) criLines.push(cm[1].trim());
        return { element_name: elName, criteria: criLines.join("\n") };
      }

      const endKeywords = ["지식", "기술", "기능", "태도", "장비", "수행준거"];
      let ei = -1;
      for (const kw of endKeywords) {
        const pos = block.indexOf(kw, si + 5);
        if (pos !== -1 && (ei === -1 || pos < ei)) ei = pos;
      }
      const criRaw = ei === -1 ? block.slice(si + 4, si + 1500) : block.slice(si + 4, ei);

      const criLines = criRaw.split("\n")
        .map((l) => l.replace(/^\d+(?:\.\d+)*\.?\s*/, "").trim())
        .filter((l) => l.length > 5 && !/^[가-힣]{1,4}$/.test(l) && !/^[수지기태장평]/.test(l));

      return { element_name: elName, criteria: criLines.join("\n") };
    });
  }

  /* ── 지식·기술·태도 ── */
  const kSection = between(["지식"], ["기술", "기능"]);
  const sSection = between(["기술", "기능"], ["태도"]);
  const aSection = between(["태도"], ["자료", "장비", "적용"]);

  /* ── 장비 및 도구 ──
     반드시 "독립 행" 헤더 뒤의 짧은 항목만 추출한다.
     안내/설명 문장("있습니다", "활용", "제시하였") 제외. */
  const extractEquipment = () => {
    /* 독립 헤더 패턴 (줄 전체가 해당 텍스트인 경우) */
    const headerPatterns = [
      /^장비\s*및\s*도구$/m,
      /^기기\s*[（(]\s*장비\s*[·・]\s*공구\s*[）)]\s*$/m,
      /^기기\s*[（(]\s*장비\s*및\s*공구\s*[）)]\s*$/m,
      /^준비물$/m,
    ];

    for (const re of headerPatterns) {
      const m = re.exec(full);
      if (!m) continue;
      const afterHeader = full.slice(m.index + m[0].length);
      const items = [];
      for (const line of afterHeader.split("\n").slice(0, 40)) {
        const t = line.replace(/^[•·▪▸○●\-–—]\s*/, "").trim();
        if (!t) continue;
        /* 다음 섹션 헤더에서 중단 (짧은 한글 단어 또는 번호 패턴) */
        if (items.length > 0 && /^([가-힣]{2,10}|평가|지식|기술|태도|적용|직업)/.test(t) && t.length < 15) break;
        /* 설명 문장 건너뜀 */
        if (t.endsWith("있습니다.") || t.endsWith("있습니다")) continue;
        if (t.length > 60) continue;
        if (/활용할|제시하였|수행 내용|학습모듈/.test(t)) continue;
        items.push(t);
      }
      if (items.length > 0) return items.join("\n");
    }

    /* 폴백: 학습 내용 안의 기기 섹션들에서 짧은 항목 수집 */
    const gearRe = /기기\s*[（(]\s*장비\s*[·・]\s*공구\s*[）)]/g;
    const collected = [];
    let gm;
    while ((gm = gearRe.exec(full)) !== null) {
      const block = full.slice(gm.index + gm[0].length, gm.index + gm[0].length + 500);
      for (const line of block.split("\n").slice(0, 20)) {
        const t = line.replace(/^[•·▪▸○●\-–—]\s*/, "").trim();
        if (!t || t.length < 2 || t.length > 40) continue;
        if (t.endsWith("있습니다.") || t.endsWith("있습니다")) continue;
        if (/활용할|제시하였|수행 내용/.test(t)) continue;
        collected.push(t);
      }
    }
    return [...new Set(collected)].join("\n");
  };
  const equipment = extractEquipment();

  /* ── 평가 시 고려사항 ──
     1순위: 능력단위 기술서의 평가지침
     2순위: 학습모듈의 평가 섹션 */
  const evalSection = between(
    ["평가지침"],
    ["직업기초능력", "직업기초", "선수학습", "장비"]
  );
  let evalNotes = evalSection.trim().replace(/\s+/g, " ").slice(0, 1000);

  if (evalNotes.length < 20) {
    evalNotes = between(
      ["평가 시 고려사항", "평가시고려사항", "평가 유의사항", "평가유의사항"],
      ["평가 준비", "평가 실시", "다음 학습", "학습 정리"]
    ).trim().replace(/\s+/g, " ").slice(0, 1000);
  }

  /* ── 훈련요소 후보 전체 수집 (리뷰 모달용) ── */
  const candidateSet = new Set(elements);
  lines.forEach((line) => {
    const cleaned = line.replace(/^(?:학습\s+)?[\d.\-]+\.?\s+/, "").trim();
    if (cleaned.endsWith("하기") && cleaned.length >= 4 && cleaned.length <= 60)
      candidateSet.add(cleaned);
  });
  const candidates = [...candidateSet];

  const makeForm3Row = (el, total) => ({
    element_name: el,
    question_link: "",
    score_k:     Math.round(total * 0.1),
    score_s:     Math.round(total * 0.6),
    score_a:     Math.round(total * 0.1),
    score_q:     Math.round(total * 0.2),
    total_score: total,
    question_count: 1,
    eval_method: "포트폴리오",
  });

  return {
    unit_name: unitName,
    elements,
    candidates,
    form1: {
      training_goals: unitDef,
      equipment: equipment,
      eval_considerations: evalNotes,
      area_knowledge: 1,
      area_skill: 1,
      area_attitude: 1,
    },
    form2: form2Items,
    form3: elements.map((el) => makeForm3Row(el, Math.round(100 / Math.max(elements.length, 1)))),
    form5_criteria: { eval_notes: evalNotes },
    knowledge_items: listItems(kSection),
    skill_items:     listItems(sSection),
    attitude_items:  listItems(aSection),
  };
}
