import {
  searchNcsUnits,
  getNcsCompeUnits,
  parseNcsCode,
  lookupByCode,
  extractPdfText,
  extractPdfPages,
  parseNcsText,
  NCS_M_ORIGIN,
} from "../services/ncsService.js";
import { fetchUrl } from "../services/ncsService.js";

export async function searchNcs(req, res) {
  const { query } = req.body;
  if (!query?.trim()) return res.status(400).json({ message: "검색어를 입력하세요." });
  const { results } = await searchNcsUnits(query.trim());
  const units = results
    .filter((r) => r.doCompeUnit === "true")
    .slice(0, 20)
    .map((r) => ({
      ncsClCd: r.ncsClCd,
      dutySvcNo: r.dutySvcNo,
      ncsLclasCd: r.ncsLclasCd,
      ncsMclasCd: r.ncsMclasCd,
      ncsSclasCd: r.ncsSclasCd,
      ncsSubdCd: r.ncsSubdCd,
      label: r.label,
    }));
  res.json({ ok: true, units });
}

export async function parsePdf(req, res) {
  if (!req.file) return res.status(400).json({ message: "PDF 파일을 첨부하세요." });
  const pdfText = await extractPdfText(req.file.buffer, { skipFrontPages: true });
  if (!pdfText || pdfText.length < 50) {
    return res.status(422).json({ message: "PDF에서 텍스트를 추출할 수 없습니다. 스캔본이면 OCR이 필요합니다." });
  }
  const parsed = parseNcsText(pdfText);
  res.json({ ok: true, ...parsed });
}

export async function debugPdf(req, res) {
  if (!req.file) return res.status(400).json({ message: "PDF 파일을 첨부하세요." });
  const pdfText = await extractPdfText(req.file.buffer, { skipFrontPages: true });
  res.json({
    length: pdfText.length,
    preview: pdfText.slice(0, 3000),
    lines_sample: pdfText.split(/\r?\n/).filter(Boolean).slice(0, 80),
  });
}

export async function getPdfPages(req, res) {
  if (!req.file) return res.status(400).json({ message: "PDF 파일을 첨부하세요." });
  const pages = await extractPdfPages(req.file.buffer);
  res.json({ pages, totalPages: pages.length });
}

export async function autofill(req, res) {
  const { ncs_unit_code, ncs_unit_name } = req.body;
  const query = (ncs_unit_code || ncs_unit_name || "").trim();
  if (!query) return res.status(400).json({ message: "NCS 코드 또는 능력단위명을 입력하세요." });

  let resolvedUnit = null;
  let resolvedDutySvcNo = null;
  let sessionCookie = null;

  const parsed = parseNcsCode(query);
  if (parsed) {
    const cookieJar = {};
    await fetchUrl(`${NCS_M_ORIGIN}/mobile/index.do`, { cookieJar });
    sessionCookie = Object.entries(cookieJar).map(([k, v]) => `${k}=${v}`).join("; ");
    const found = await lookupByCode(parsed, sessionCookie);
    if (found) {
      resolvedUnit = found.unit;
      resolvedDutySvcNo = found.subd.dutySvcNo;
    }
  }

  if (!resolvedUnit) {
    const { results, sessionCookie: sc } = await searchNcsUnits(query);
    sessionCookie = sc;
    const unitResult = results.find((r) => r.doCompeUnit === "true") || results[0];
    if (!unitResult) {
      return res.status(404).json({
        message: `"${query}"에 해당하는 NCS 능력단위를 찾을 수 없습니다. 능력단위명을 더 구체적으로 입력하거나 PDF를 직접 업로드하세요.`,
      });
    }
    const units = await getNcsCompeUnits(
      unitResult.dutySvcNo, unitResult.ncsLclasCd, unitResult.ncsMclasCd,
      unitResult.ncsSclasCd, unitResult.ncsSubdCd, sessionCookie
    );
    resolvedUnit = units.find((u) => u.ncsClCd === unitResult.ncsClCd) || units[0] || unitResult;
    resolvedDutySvcNo = unitResult.dutySvcNo;
  }

  res.json({
    ok: true,
    unit_name: resolvedUnit?.compeUnitName || resolvedUnit?.label || query,
    ncsClCd: resolvedUnit?.ncsClCd,
    dutySvcNo: resolvedDutySvcNo,
    elements: [],
    form1: { training_goals: "", equipment: "", area_knowledge: 1, area_skill: 1, area_attitude: 1 },
    form2: [],
    form3: [],
    form5_criteria: { eval_notes: "" },
    _hint: "PDF를 직접 업로드하면 수행준거, 훈련목표 등 상세 내용이 자동으로 채워집니다.",
  });
}
