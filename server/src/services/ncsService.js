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

/* ── PDF 텍스트 추출 ── */
export async function extractPdfText(pdfBuf) {
  const parser = new PDFParse({ data: pdfBuf });
  const result = await Promise.race([
    parser.getText(),
    new Promise((_, reject) => setTimeout(() => reject(new Error("PDF 파싱 타임아웃 (30초)")), 30000)),
  ]);
  return result.text || "";
}

/* ── NCS PDF 텍스트 파싱 ── */
export function parseNcsText(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const full = lines.join("\n");

  const between = (start, end) => {
    const si = full.indexOf(start);
    if (si === -1) return "";
    const ei = end ? full.indexOf(end, si + start.length) : full.length;
    return ei === -1 ? full.slice(si + start.length) : full.slice(si + start.length, ei);
  };
  const listItems = (section) =>
    section.split("\n")
      .map((l) => l.replace(/^[•·▪▸\-–—]\s*/, "").replace(/^\d+\.\s*/, "").trim())
      .filter((l) => l.length > 3);

  const unitNameLine = lines.find((l) => l.match(/능력단위\s*명칭|능력단위명/));
  const unitName = unitNameLine ? unitNameLine.replace(/능력단위\s*명칭?\s*[:：]?\s*/, "").trim() : "";
  const unitDefSection = between("능력단위 정의", "능력단위 요소");
  const unitDef = unitDefSection.trim().replace(/\s+/g, " ").slice(0, 800);

  const elementSection = between("능력단위 요소", "적용범위");
  const elements = [];
  const elRegex = /\d+[.\-]\d+\s+(.{3,40}하기)/g;
  let em;
  while ((em = elRegex.exec(elementSection || full)) !== null) {
    const name = em[1].trim();
    if (!elements.includes(name)) elements.push(name);
  }

  const form2Items = elements.map((elName) => {
    const elIdx = full.indexOf(elName);
    if (elIdx === -1) return { element_name: elName, criteria: "" };
    const block = full.slice(elIdx, elIdx + 2000);
    const criInBlock = (() => {
      const si = block.indexOf("수행준거");
      const ei = block.indexOf("지식", si);
      if (si === -1) return "";
      return ei === -1 ? block.slice(si + 4, si + 1000) : block.slice(si + 4, ei);
    })();
    const criLines = criInBlock.split("\n")
      .map((l) => l.replace(/^\d+\.\d+\.\d+\s*/, "").trim())
      .filter((l) => l.length > 5 && !l.match(/^[가-힣]{1,4}$/));
    return { element_name: elName, criteria: criLines.join("\n") };
  });

  const kSection = between("지식", "기술") || between("지식", "기능");
  const sSection = between("기술", "태도") || between("기능", "태도");
  const aSection = between("태도", "자료") || between("태도", "장비");
  const kItems = listItems(kSection);
  const sItems = listItems(sSection);
  const aItems = listItems(aSection);

  const equipSection = between("장비 및 도구", "평가지침") || between("장비 및 도구", "직업기초") || "";
  const equipment = listItems(equipSection).join("\n");

  const evalSection = between("평가지침", "직업기초능력") || between("평가지침", "개발") || "";
  const evalNotes = evalSection.trim().replace(/\s+/g, " ").slice(0, 1000);

  return {
    unit_name: unitName,
    elements,
    form1: { training_goals: unitDef, equipment, area_knowledge: 1, area_skill: 1, area_attitude: 1 },
    form2: form2Items,
    form3: elements.map((el) => ({
      element_name: el, question_link: "",
      score_k: Math.round(100 / Math.max(elements.length, 1) * 0.1),
      score_s: Math.round(100 / Math.max(elements.length, 1) * 0.6),
      score_a: Math.round(100 / Math.max(elements.length, 1) * 0.1),
      score_q: Math.round(100 / Math.max(elements.length, 1) * 0.2),
      total_score: Math.round(100 / Math.max(elements.length, 1)),
      question_count: 1, eval_method: "포트폴리오",
    })),
    form5_criteria: { eval_notes: evalNotes },
    knowledge_items: kItems,
    skill_items: sItems,
    attitude_items: aItems,
  };
}
