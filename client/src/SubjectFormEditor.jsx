import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import ChatPanel from "./ChatPanel.jsx";
import PdfReviewModal from "./PdfReviewModal.jsx";
import { NCS_EVAL_METHODS } from "./SubjectManager.jsx";
import RichEditor from "./RichEditor.jsx";
import AutoResizeTextarea from "./AutoResizeTextarea.jsx";

const api = axios.create({ baseURL: "/api" });

const TABS = [
  { id: "form1", label: "1. 평가개요" },
  { id: "form2", label: "2. 수행내용" },
  { id: "form3", label: "3. 평가영역" },
  { id: "form4", label: "4. 평가문항" },
  { id: "form5", label: "5. 평가기준" },
  { id: "form6", label: "6. 모범수행" },
  { id: "retests", label: "재시험 일정" },
  { id: "poor", label: "성적부진자" },
];

export default function SubjectFormEditor({ subjectId, subjectName, onBack, courseId, ncsUnitCode, ncsUnitName }) {
  const [activeTab, setActiveTab] = useState("form1");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ tab: "", text: "", ok: true });
  const [ncsLoading, setNcsLoading] = useState(false);
  const [ncsMsg, setNcsMsg] = useState("");
  const [pdfUploading, setPdfUploading] = useState(false);
  const [rawTextPreview, setRawTextPreview] = useState(null);
  const [pdfReview, setPdfReview] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [pdfViewerFile, setPdfViewerFile] = useState(null);
  const pdfViewerInputRef = useRef(null);

  const [f1, setF1] = useState({ training_goals: "", equipment: "", eval_considerations: "", area_knowledge: 0, area_skill: 1, area_attitude: 0 });
  const [f2, setF2] = useState([]);
  const [f3, setF3] = useState([]);
  const [f4, setF4] = useState({ content: "별도첨부" });
  const [f5c, setF5c] = useState({ rm_rating: 0, rm_checklist: 1, rm_behavior: 0, rm_anecdote: 0, eval_notes: "", achievement_desc: "", max_artifact: 60, max_knowledge: 10, max_skill: 20, max_attitude: 10 });
  const [f5i, setF5i] = useState([]);
  const [f6, setF6] = useState({ result: "별도첨부", submission: "", storage_url: "" });
  const [retests, setRetests] = useState([]);
  const [rtForm, setRtForm] = useState({ round_type: "1차재시", exam_date: "", exam_time: "", color: "#ffcccc", notes: "" });
  const [rtEditId, setRtEditId] = useState(null);
  const [poorPerfs, setPoorPerfs] = useState([]);
  const [trainees, setTrainees] = useState([]);
  const [registeredEquipment, setRegisteredEquipment] = useState([]);

  function ok(tab, text) { setMsg({ tab, text, ok: true }); }
  function err(tab, text) { setMsg({ tab, text, ok: false }); }

  useEffect(() => {
    if (!subjectId) return;
    setLoading(true);
    Promise.all([
      api.get(`/subjects/${subjectId}/form1`),
      api.get(`/subjects/${subjectId}/form2`),
      api.get(`/subjects/${subjectId}/form3`),
      api.get(`/subjects/${subjectId}/form4`),
      api.get(`/subjects/${subjectId}/form5`),
      api.get(`/subjects/${subjectId}/form6`),
      api.get(`/subjects/${subjectId}/retests`),
      api.get(`/subjects/${subjectId}/poor-performers`),
      api.get(courseId ? `/trainees?course_id=${courseId}` : "/trainees"),
      courseId ? api.get(`/equipment?course_id=${courseId}`) : Promise.resolve({ data: [] }),
    ]).then(([r1, r2, r3, r4, r5, r6, rr, pp, tr, eq]) => {
      setF1(r1.data);
      setF2(r2.data);
      setF3(r3.data);
      setF4(r4.data);
      if (r5.data.criteria) setF5c(r5.data.criteria);
      if (r5.data.items) setF5i(r5.data.items);
      setF6(r6.data);
      setRetests(rr.data);
      setPoorPerfs(pp.data);
      setTrainees(tr.data);
      setRegisteredEquipment(eq.data || []);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [subjectId]);

  async function saveF1() {
    try { await api.put(`/subjects/${subjectId}/form1`, f1); ok("form1", "저장되었습니다."); }
    catch { err("form1", "저장 실패"); }
  }
  async function saveF2() {
    try { await api.put(`/subjects/${subjectId}/form2`, { items: f2 }); ok("form2", "저장되었습니다."); }
    catch { err("form2", "저장 실패"); }
  }
  async function saveF3() {
    try { await api.put(`/subjects/${subjectId}/form3`, { items: f3 }); ok("form3", "저장되었습니다."); }
    catch { err("form3", "저장 실패"); }
  }
  async function saveF4() {
    try {
      await Promise.all([
        api.put(`/subjects/${subjectId}/form4`, f4),
        api.put(`/subjects/${subjectId}/form5`, { criteria: f5c, items: f5i }),
      ]);
      ok("form4", "저장되었습니다.");
    } catch { err("form4", "저장 실패"); }
  }
  async function saveF5() {
    try { await api.put(`/subjects/${subjectId}/form5`, { criteria: f5c, items: f5i }); ok("form5", "저장되었습니다."); }
    catch { err("form5", "저장 실패"); }
  }
  async function saveF6() {
    try { await api.put(`/subjects/${subjectId}/form6`, f6); ok("form6", "저장되었습니다."); }
    catch { err("form6", "저장 실패"); }
  }

  async function saveRetest(e) {
    e.preventDefault();
    try {
      if (rtEditId) { await api.put(`/retests/${rtEditId}`, rtForm); }
      else { await api.post(`/subjects/${subjectId}/retests`, rtForm); }
      const { data } = await api.get(`/subjects/${subjectId}/retests`);
      setRetests(data);
      setRtForm({ round_type: "1차재시", exam_date: "", exam_time: "", color: "#ffcccc", notes: "" });
      setRtEditId(null);
    } catch { err("retests", "저장 실패"); }
  }

  async function deleteRetest(id) {
    if (!window.confirm("삭제하시겠습니까?")) return;
    await api.delete(`/retests/${id}`);
    setRetests(r => r.filter(x => x.id !== id));
  }

  function startEditRetest(r) {
    setRtEditId(r.id);
    setRtForm({ round_type: r.round_type, exam_date: r.exam_date || "", exam_time: r.exam_time || "", color: r.color || "#ffcccc", notes: r.notes || "" });
  }

  function cancelEditRetest() {
    setRtEditId(null);
    setRtForm({ round_type: "1차재시", exam_date: "", exam_time: "", color: "#ffcccc", notes: "" });
  }

  async function savePoorPerf(traineeId, d) {
    try {
      await api.put(`/subjects/${subjectId}/poor-performers/${traineeId}`, d);
      const { data: pp } = await api.get(`/subjects/${subjectId}/poor-performers`);
      setPoorPerfs(pp);
    } catch {}
  }

  async function applyNcsData(d) {
    if (d.form1 && Object.values(d.form1).some(Boolean)) setF1(p => ({ ...p, ...d.form1 }));
    if (d.form2?.length) setF2(d.form2.map(item => ({ element_name: item.element_name || "", criteria: item.criteria || "" })));
    if (d.form3?.length) setF3(d.form3);
    if (d.form5_criteria?.eval_notes) setF5c(p => ({ ...p, eval_notes: d.form5_criteria.eval_notes }));
    if (d.elements?.length && subjectId) {
      try {
        await api.patch(`/subjects/${subjectId}/elements`, {
          elements: d.elements.map(name => ({ name })),
        });
      } catch {}
    }
  }

  async function runNcsAutofill() {
    const query = ncsUnitCode || ncsUnitName;
    if (!query) {
      setNcsMsg("교과목 기본 정보에서 NCS 능력단위 코드 또는 명칭을 먼저 입력하세요.");
      return;
    }
    if (!window.confirm(`"${query}"로 ncs.go.kr에서 데이터를 가져와 현재 양식을 덮어씁니다. 계속하시겠습니까?`)) return;
    setNcsLoading(true);
    setNcsMsg("NCS 데이터 검색 중... (10~30초 소요될 수 있습니다)");
    try {
      const res = await api.post("/ncs-autofill", { ncs_unit_code: ncsUnitCode, ncs_unit_name: ncsUnitName });
      const d = res.data;
      applyNcsData(d);
      const elemCount = d.elements?.length || 0;
      const hint = d._hint ? ` | ${d._hint}` : "";
      setNcsMsg(`완료: 능력단위 "${d.unit_name || query}" 검색됨. 훈련요소 ${elemCount}개${hint}`);
    } catch (e) {
      setNcsMsg(`오류: ${e.response?.data?.message || e.message}`);
    } finally {
      setNcsLoading(false);
    }
  }

  /* 선택입력 버튼 클릭 — 기존 업로드 PDF 확인 후 로드 또는 업로드 */
  async function handleOpenPdfViewer() {
    if (!subjectId) {
      setNcsMsg("교과목을 먼저 선택하세요.");
      return;
    }
    try {
      const res = await api.get(`/subjects/${subjectId}/pdf`, { responseType: "blob" });
      const file = new File([res.data], `subject_${subjectId}.pdf`, { type: "application/pdf" });
      setPdfViewerFile(file);
    } catch (e) {
      if (e.response?.status === 404) {
        // 업로드된 PDF 없음 → 파일 선택창 열기
        pdfViewerInputRef.current?.click();
      } else {
        setNcsMsg("PDF 로드 오류: " + (e.message || "알 수 없는 오류"));
      }
    }
  }

  /* 새 PDF 파일 선택 후 서버 업로드 → 뷰어 표시 */
  async function handlePdfViewerFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    if (!subjectId) { setPdfViewerFile(file); return; }
    try {
      const fd = new FormData();
      fd.append("pdf", file);
      await api.post(`/subjects/${subjectId}/pdf`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      setPdfViewerFile(file);
    } catch {
      setPdfViewerFile(file); // 업로드 실패해도 뷰어는 열기
    }
  }

  /* 기존 PDF 삭제 → 새 파일 선택창 */
  async function handleReplacePdf() {
    if (subjectId) {
      try { await api.delete(`/subjects/${subjectId}/pdf`); } catch {}
    }
    setPdfViewerFile(null);
    setTimeout(() => pdfViewerInputRef.current?.click(), 100);
  }

  /* PDF 파일 선택 → 뷰어 모달 표시 (자동파싱용 기존 유지) */
  function handlePdfFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setPdfViewerFile(file);
  }

  /* 뷰어 모달에서 "자동 파싱"을 선택한 경우 */
  async function handlePdfAutoParseFromViewer() {
    if (!pdfViewerFile) return;
    setPdfViewerFile(null);
    await runPdfUpload(pdfViewerFile);
  }

  /* 뷰어 모달에서 수동 선택 내용 적용 + 즉시 저장 */
  async function handlePdfViewerApply({ training_goals, elements, eval_considerations }) {
    if (!subjectId) {
      setNcsMsg("교과목이 선택되지 않아 저장할 수 없습니다.");
      return;
    }

    // 새 데이터 조립
    const newF1 = { ...f1 };
    if (training_goals) newF1.training_goals = training_goals;
    if (eval_considerations) newF1.eval_considerations = eval_considerations;

    const newF2 = elements.length
      ? elements.map(el => ({ element_name: el.name, criteria: el.criteria }))
      : null;

    const perScore = elements.length ? Math.round(100 / elements.length) : 0;
    const newF3 = elements.length
      ? elements.map(el => ({
          element_name: el.name, question_link: "",
          score_k: Math.round(perScore * 0.1), score_s: Math.round(perScore * 0.6),
          score_a: Math.round(perScore * 0.1), score_q: Math.round(perScore * 0.2),
          total_score: perScore, question_count: 1, eval_method: "",
        }))
      : null;

    // 상태 업데이트 (UI 반영)
    setF1(newF1);
    if (newF2) { setF2(newF2); setF3(newF3); }
    setPdfViewerFile(null);

    // API 저장 (새 데이터 직접 전달 — setState는 비동기라 클로저 사용 불가)
    setNcsMsg("저장 중...");
    try {
      await api.put(`/subjects/${subjectId}/form1`, newF1);
      if (newF2) {
        await api.put(`/subjects/${subjectId}/form2`, { items: newF2 });
        await api.put(`/subjects/${subjectId}/form3`, { items: newF3 });
        await api.patch(`/subjects/${subjectId}/elements`, { elements: elements.map(el => ({ name: el.name })) });
      }
      setNcsMsg(`저장 완료 — 훈련요소 ${elements.length}개, 수행내용 포함`);
    } catch (e) {
      setNcsMsg(`저장 오류: ${e.response?.data?.message || e.message}`);
    }
  }

  async function handlePdfUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    await runPdfUpload(file);
  }

  async function runPdfUpload(file) {
    if (!window.confirm(`"${file.name}" PDF를 업로드하여 양식을 자동으로 채웁니다. 계속하시겠습니까?`)) return;
    setPdfUploading(true);
    setNcsMsg("PDF 파싱 중...");
    setRawTextPreview(null);
    try {
      const form = new FormData();
      form.append("pdf", file);
      const res = await api.post("/ncs-pdf-parse", form, { headers: { "Content-Type": "multipart/form-data" } });
      const d = res.data;
      const candidates = d.candidates || d.elements || [];
      if (candidates.length > 0) {
        setPdfReview({ candidates, selected: new Set(d.elements || []), pendingData: d });
        setNcsMsg("PDF 파싱 완료. 아래에서 훈련요소를 확인하고 선택 후 적용하세요.");
      } else {
        /* 후보가 없으면 원본 텍스트 디버그 */
        try {
          const form2 = new FormData();
          form2.append("pdf", file);
          const dbg = await api.post("/ncs-pdf-debug", form2, { headers: { "Content-Type": "multipart/form-data" } });
          setRawTextPreview(dbg.data.preview);
        } catch {}
        setNcsMsg("PDF 파싱 완료: 훈련요소 후보를 찾지 못했습니다. 아래 원본 텍스트를 확인해 주세요.");
      }
    } catch (e) {
      setNcsMsg(`오류: ${e.response?.data?.message || e.message}`);
    } finally {
      setPdfUploading(false);
    }
  }

  function handleChatToolResult(results) {
    if (results.fill_form1) {
      const r = results.fill_form1;
      setF1(p => ({
        ...p,
        ...(r.training_goals    !== undefined && { training_goals:    r.training_goals }),
        ...(r.equipment         !== undefined && { equipment:         r.equipment }),
        ...(r.eval_considerations !== undefined && { eval_considerations: r.eval_considerations }),
      }));
    }
    if (results.fill_form2?.items?.length) {
      const items = results.fill_form2.items.map(i => ({ element_name: i.element_name || "", criteria: i.criteria || "" }));
      setF2(items);
      setF3(p => {
        const perScore = Math.round(100 / Math.max(items.length, 1));
        return items.map((item, i) => ({
          ...(p[i] || {}),
          element_name: item.element_name,
          score_k: Math.round(perScore * 0.1),
          score_s: Math.round(perScore * 0.6),
          score_a: Math.round(perScore * 0.1),
          score_q: Math.round(perScore * 0.2),
          total_score: perScore,
          question_count: p[i]?.question_count || 1,
          eval_method: p[i]?.eval_method || "",
          question_link: p[i]?.question_link || "",
        }));
      });
    }
    if (results.fill_eval_notes) {
      const r = results.fill_eval_notes;
      setF5c(p => ({
        ...p,
        ...(r.eval_notes       !== undefined && { eval_notes:       r.eval_notes }),
        ...(r.achievement_desc !== undefined && { achievement_desc: r.achievement_desc }),
      }));
    }
  }

  async function confirmPdfReview() {
    if (!pdfReview) return;
    const selected = [...pdfReview.selected];
    const d = pdfReview.pendingData;
    const form2Map = new Map((d.form2 || []).map(i => [i.element_name, i]));
    const perScore = Math.round(100 / Math.max(selected.length, 1));
    const modified = {
      ...d,
      elements: selected,
      form2: selected.map(name => form2Map.get(name) || { element_name: name, criteria: "" }),
      form3: selected.map(name => ({
        element_name: name, question_link: "",
        score_k: Math.round(perScore * 0.1), score_s: Math.round(perScore * 0.6),
        score_a: Math.round(perScore * 0.1), score_q: Math.round(perScore * 0.2),
        total_score: perScore, question_count: 1, eval_method: "",
      })),
    };
    await applyNcsData(modified);
    setPdfReview(null);
    setNcsMsg(`적용 완료: 훈련요소 ${selected.length}개 설정됨. 각 탭에서 확인 후 저장하세요.`);
  }

  const tabMsg = msg.tab === activeTab ? msg : null;

  function f2UpdateRow(i, key, val) {
    setF2(p => { const r = [...p]; r[i] = { ...r[i], [key]: val }; return r; });
    if (key === "element_name") {
      setF3(p => {
        if (i >= p.length) return p;
        const r = [...p]; r[i] = { ...r[i], element_name: val }; return r;
      });
    }
  }
  function f3UpdateRow(i, key, val) { setF3(p => { const r = [...p]; r[i] = { ...r[i], [key]: val }; return r; }); }
  function f5iUpdateRow(i, key, val) { setF5i(p => { const r = [...p]; r[i] = { ...r[i], [key]: val }; return r; }); }

  return (
    <div className="form-editor">

      {/* ─── 훈련요소 선택 모달 ─── */}
      {pdfReview && (
        <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.45)", zIndex:2000, display:"flex", alignItems:"center", justifyContent:"center" }}>
          <div style={{ background:"#fff", borderRadius:8, padding:24, width:"min(560px,92vw)", maxHeight:"82vh", display:"flex", flexDirection:"column", gap:12, boxShadow:"0 8px 32px rgba(0,0,0,0.2)" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <strong style={{ fontSize:16 }}>훈련요소 선택</strong>
              <button className="secondary" style={{ padding:"3px 10px" }} onClick={() => setPdfReview(null)}>✕ 닫기</button>
            </div>
            <p style={{ fontSize:13, color:"#555", margin:0 }}>
              PDF에서 감지된 후보 목록입니다. 자동 감지된 항목은 미리 선택되어 있습니다.
            </p>
            <div style={{ display:"flex", gap:8 }}>
              <button type="button" style={{ fontSize:12, padding:"3px 10px" }}
                onClick={() => setPdfReview(p => ({ ...p, selected: new Set(p.candidates) }))}>전체 선택</button>
              <button type="button" style={{ fontSize:12, padding:"3px 10px" }}
                onClick={() => setPdfReview(p => ({ ...p, selected: new Set() }))}>전체 해제</button>
              <span style={{ fontSize:12, color:"#888", alignSelf:"center" }}>
                {pdfReview.selected.size} / {pdfReview.candidates.length} 선택
              </span>
            </div>
            <div style={{ overflowY:"auto", flex:1, border:"1px solid #dee2e6", borderRadius:4 }}>
              {pdfReview.candidates.map((name, i) => {
                const checked = pdfReview.selected.has(name);
                const isAuto = (pdfReview.pendingData.elements || []).includes(name);
                return (
                  <label key={i} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 12px",
                    borderBottom:"1px solid #f1f3f5", cursor:"pointer",
                    background: checked ? "#f0f4ff" : "transparent" }}>
                    <input type="checkbox" checked={checked}
                      onChange={e => setPdfReview(p => {
                        const s = new Set(p.selected);
                        e.target.checked ? s.add(name) : s.delete(name);
                        return { ...p, selected: s };
                      })} />
                    <span style={{ fontSize:14, flex:1 }}>{name}</span>
                    {isAuto && <span style={{ fontSize:11, color:"#4263eb", background:"#e8edff", padding:"1px 6px", borderRadius:10 }}>자동감지</span>}
                  </label>
                );
              })}
            </div>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <button className="secondary" onClick={() => setPdfReview(null)}>취소</button>
              <button disabled={pdfReview.selected.size === 0} onClick={confirmPdfReview}>
                선택한 {pdfReview.selected.size}개 적용
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="fe-head">
        <button className="secondary" onClick={onBack}>← 목록</button>
        <strong className="fe-title">[{subjectName}] 평가양식 편집</strong>
        <button
          style={{ marginLeft: "auto", padding: "4px 12px", background: showChat ? "#364fc7" : "#4263eb", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 600 }}
          onClick={() => setShowChat(v => !v)}
          title="AI 도우미로 양식을 채울 수 있습니다"
        >
          {showChat ? "AI 닫기" : "✨ AI 도우미"}
        </button>
        <div className="fe-ncs-bar">
          {(ncsUnitCode || ncsUnitName) && (
            <>
              <span className="fe-ncs-label">NCS: {ncsUnitCode || ncsUnitName}</span>
              <button
                className="fe-ncs-btn"
                onClick={runNcsAutofill}
                disabled={ncsLoading || pdfUploading}
                title="ncs.go.kr에서 능력단위를 검색합니다"
              >
                {ncsLoading ? "검색 중..." : "NCS 검색"}
              </button>
            </>
          )}
          {/* PDF 뷰어 모달로 열기 */}
          <button
            className="fe-ncs-btn fe-pdf-btn"
            style={{ cursor: pdfUploading ? "wait" : "pointer" }}
            title="업로드된 PDF를 열거나 새 PDF를 업로드합니다"
            disabled={pdfUploading || ncsLoading}
            onClick={handleOpenPdfViewer}
          >
            📄 PDF 뷰어로 선택 입력
          </button>
          {/* hidden input — 새 PDF 업로드용 */}
          <input ref={pdfViewerInputRef} type="file" accept="application/pdf,.pdf"
            style={{ display: "none" }} onChange={handlePdfViewerFileSelect} />
          {/* 자동 파싱 (기존) */}
          <label
            className="fe-ncs-btn fe-pdf-btn"
            style={{ cursor: pdfUploading ? "wait" : "pointer", background: "#f1f3f5", color: "#495057" }}
            title="PDF를 자동으로 파싱하여 양식을 채웁니다"
          >
            {pdfUploading ? "파싱 중..." : "⚡ 자동 파싱"}
            <input type="file" accept="application/pdf,.pdf" style={{ display: "none" }}
              disabled={pdfUploading || ncsLoading} onChange={handlePdfUpload} />
          </label>
          {!(ncsUnitCode || ncsUnitName) && (
            <span className="fe-ncs-hint">교과목 기본정보에서 NCS 연계 설정 시 NCS 검색 가능</span>
          )}
        </div>
      </div>
      {ncsMsg && (
        <div className={`fe-ncs-msg ${ncsMsg.startsWith("오류") ? "fe-err" : ncsMsg.startsWith("완료") || ncsMsg.startsWith("PDF 완료") ? "fe-ok" : "fe-ncs-info"}`}>
          {ncsMsg}
        </div>
      )}
      {rawTextPreview && (
        <div style={{ margin: "8px 0", padding: "10px", background: "#f8f9fa", border: "1px solid #dee2e6", borderRadius: 4 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <strong style={{ fontSize: 13 }}>PDF 원본 텍스트 (첫 3000자) — 훈련요소 패턴 확인용</strong>
            <button style={{ padding: "2px 8px", fontSize: 12 }} onClick={() => setRawTextPreview(null)}>닫기</button>
          </div>
          <pre style={{ fontSize: 11, whiteSpace: "pre-wrap", maxHeight: 300, overflow: "auto", margin: 0, color: "#333" }}>
            {rawTextPreview}
          </pre>
        </div>
      )}

      <div className="fe-tabs">
        {TABS.map(t => (
          <button key={t.id} className={activeTab === t.id ? "active" : ""} onClick={() => setActiveTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? <p style={{ padding: 16 }}>불러오는 중...</p> : (
        <div className="fe-body">

          {/* ─── Form 1 ─── */}
          {activeTab === "form1" && (
            <div className="fe-section">
              <div className="fe-field"><label>훈련목표</label><textarea rows={4} value={f1.training_goals} onChange={e => setF1(p => ({ ...p, training_goals: e.target.value }))} /></div>
              <div className="fe-field">
                <label>훈련장비 및 도구</label>
                {registeredEquipment.length > 0 && (
                  <div style={{ marginBottom: 6, padding: "6px 8px", background: "#f0f4ff", border: "1px solid #c7d7ff", borderRadius: 4 }}>
                    <div style={{ fontSize: 12, color: "#3b5bdb", fontWeight: 600, marginBottom: 5 }}>
                      과정 등록 장비에서 선택 (클릭하면 추가됩니다)
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                      {registeredEquipment.map(eq => {
                        const alreadyAdded = (f1.equipment || "").split("\n").some(l => l.trim() === eq.name.trim());
                        return (
                          <button
                            key={eq.id}
                            type="button"
                            disabled={alreadyAdded}
                            style={{
                              fontSize: 12, padding: "3px 10px",
                              background: alreadyAdded ? "#e9ecef" : "#fff",
                              border: `1px solid ${alreadyAdded ? "#adb5bd" : "#4263eb"}`,
                              color: alreadyAdded ? "#868e96" : "#4263eb",
                              borderRadius: 12, cursor: alreadyAdded ? "default" : "pointer",
                            }}
                            onClick={() => {
                              const cur = (f1.equipment || "").trimEnd();
                              setF1(p => ({ ...p, equipment: cur ? cur + "\n" + eq.name : eq.name }));
                            }}
                          >
                            {alreadyAdded ? "✓ " : "+ "}{eq.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <textarea rows={3} value={f1.equipment} onChange={e => setF1(p => ({ ...p, equipment: e.target.value }))}
                  placeholder="장비명을 직접 입력하거나 위 목록에서 선택하세요" />
              </div>
              <div className="fe-field"><label>평가 시 고려사항</label><textarea rows={3} value={f1.eval_considerations} onChange={e => setF1(p => ({ ...p, eval_considerations: e.target.value }))} /></div>
              <div className="fe-field">
                <label>평가영역</label>
                <div style={{ display: "flex", gap: 20 }}>
                  {[["area_knowledge","지식(K)"],["area_skill","기술(S)"],["area_attitude","태도(A)"]].map(([k, lbl]) => (
                    <label key={k} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <input type="checkbox" checked={Boolean(f1[k])} onChange={e => setF1(p => ({ ...p, [k]: e.target.checked ? 1 : 0 }))} />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>
              {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
              <button onClick={saveF1}>저장</button>
            </div>
          )}

          {/* ─── Form 2 ─── */}
          {activeTab === "form2" && (
            <div className="fe-section">
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
                <button onClick={() => {
                  setF2(p => [...p, { element_name: "", criteria: "" }]);
                  setF3(p => [...p, { element_name: "", question_link: "", score_k: 0, score_s: 0, score_a: 0, score_q: 0, total_score: 0, question_count: 0, eval_method: "" }]);
                }}>+ 행 추가</button>
              </div>
              <table>
                <thead>
                  <tr><th style={{ width: 180 }}>훈련요소</th><th>수행 내용 및 기준</th><th style={{ width: 50 }}>삭제</th></tr>
                </thead>
                <tbody>
                  {f2.map((row, i) => (
                    <tr key={i}>
                      <td><input value={row.element_name} onChange={e => f2UpdateRow(i, "element_name", e.target.value)} style={{ width: "100%" }} /></td>
                      <td><textarea value={row.criteria} onChange={e => f2UpdateRow(i, "criteria", e.target.value)} rows={2} style={{ width: "100%" }} /></td>
                      <td><button className="danger" onClick={() => {
                        setF2(p => p.filter((_, idx) => idx !== i));
                        setF3(p => p.filter((_, idx) => idx !== i));
                      }}>✕</button></td>
                    </tr>
                  ))}
                  {f2.length === 0 && <tr><td colSpan={3}>항목이 없습니다.</td></tr>}
                </tbody>
              </table>
              {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
              <button onClick={saveF2} style={{ marginTop: 10 }}>저장</button>
            </div>
          )}

          {/* ─── Form 3 ─── */}
          {activeTab === "form3" && (
            <div className="fe-section">
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
                <button onClick={() => setF3(p => [...p, { element_name: "", question_link: "", score_k: 0, score_s: 0, score_a: 0, score_q: 0, total_score: 0, question_count: 0, eval_method: "" }])}>+ 행 추가</button>
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ minWidth: 840 }}>
                  <thead>
                    <tr>
                      <th>훈련요소</th><th>문항연계</th><th style={{ width: 58 }}>지식</th><th style={{ width: 58 }}>기술</th>
                      <th style={{ width: 58 }}>태도</th><th style={{ width: 58 }}>산출물</th><th style={{ width: 58 }}>합계</th>
                      <th style={{ width: 58 }}>문항수</th><th>평가방법</th><th style={{ width: 48 }}>삭제</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f3.map((row, i) => (
                      <tr key={i}>
                        <td><input value={row.element_name} onChange={e => f3UpdateRow(i, "element_name", e.target.value)} style={{ width: "100%" }} /></td>
                        <td><input value={row.question_link} onChange={e => f3UpdateRow(i, "question_link", e.target.value)} style={{ width: "100%" }} /></td>
                        {[["score_k"],["score_s"],["score_a"],["score_q"],["total_score"],["question_count"]].map(([k]) => (
                          <td key={k}><input type="number" value={row[k]} onChange={e => f3UpdateRow(i, k, Number(e.target.value))} style={{ width: 52 }} /></td>
                        ))}
                        <td>
                          <select value={row.eval_method} onChange={e => f3UpdateRow(i, "eval_method", e.target.value)} style={{ width: "100%", fontSize: 12 }}>
                            <option value="">-- 선택 --</option>
                            {NCS_EVAL_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                          </select>
                        </td>
                        <td><button className="danger" onClick={() => setF3(p => p.filter((_, idx) => idx !== i))}>✕</button></td>
                      </tr>
                    ))}
                    {f3.length === 0 && <tr><td colSpan={10}>항목이 없습니다.</td></tr>}
                  </tbody>
                </table>
              </div>
              {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
              <button onClick={saveF3} style={{ marginTop: 10 }}>저장</button>
            </div>
          )}

          {/* ─── Form 4 ─── */}
          {activeTab === "form4" && (
            <div className="fe-section">

              {/* 문항 목록 */}
              <div className="fe-field">
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                  <label style={{ margin: 0, fontWeight: 700, fontSize: 14 }}>평가문항 목록</label>
                  <button type="button" onClick={() => setF5i(p => [...p, { question_text: "", criteria_range: "", max_score: 0, sort_order: p.length }])}>
                    + 문항 추가
                  </button>
                  <span style={{ fontSize: 11.5, color: "#94a3b8", marginLeft: 4 }}>
                    총 {f5i.length}문항 · 배점 합계 {f5i.reduce((s, q) => s + (Number(q.max_score) || 0), 0)}점
                  </span>
                </div>

                {f5i.length === 0 && (
                  <p style={{ color: "#9ca3af", fontSize: 13, padding: "12px 0" }}>
                    문항이 없습니다. "+ 문항 추가" 버튼으로 추가하세요.
                  </p>
                )}

                {f5i.map((item, i) => (
                  <div key={i} className="fe-q-card">
                    <div className="fe-q-card-header">
                      <span className="fe-q-num">문항 {i + 1}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, margin: 0 }}>
                          배점
                          <input
                            type="number"
                            value={item.max_score}
                            onChange={e => f5iUpdateRow(i, "max_score", Number(e.target.value))}
                            style={{ width: 56, padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: 4, fontSize: 12, textAlign: "center" }}
                          />
                          점
                        </label>
                        <button
                          className="danger"
                          style={{ padding: "3px 8px", fontSize: 12 }}
                          onClick={() => setF5i(p => p.filter((_, idx) => idx !== i))}
                        >
                          ✕ 삭제
                        </button>
                      </div>
                    </div>
                    <div className="fe-q-card-body">
                      <RichEditor
                        value={item.question_text}
                        onChange={html => f5iUpdateRow(i, "question_text", html)}
                      />
                      <div style={{ padding: "6px 8px", borderTop: "1px solid #e2e8f0", background: "#f8fafc" }}>
                        <div style={{ fontSize: 12.5, color: "#475569", marginBottom: 4 }}>채점기준</div>
                        <AutoResizeTextarea
                          value={item.criteria_range}
                          onChange={e => f5iUpdateRow(i, "criteria_range", e.target.value)}
                          style={{ width: "100%", padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: 4, fontSize: 12, boxSizing: "border-box", minHeight: 56 }}
                          placeholder="예: A(90~100)..."
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* 첨부파일 옵션 */}
              <details style={{ marginTop: 12 }}>
                <summary style={{ cursor: "pointer", fontSize: 12.5, color: "#64748b", userSelect: "none" }}>
                  📎 별도 첨부파일 옵션 (문제지를 파일로 첨부할 경우)
                </summary>
                <div className="fe-field" style={{ marginTop: 8 }}>
                  <label style={{ fontSize: 12.5 }}>첨부 내용 (기본값: "별도첨부")</label>
                  <textarea
                    rows={3}
                    value={f4.content}
                    onChange={e => setF4(p => ({ ...p, content: e.target.value }))}
                    placeholder="별도첨부"
                    style={{ fontSize: 12 }}
                  />
                </div>
              </details>

              {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
              <button onClick={saveF4} style={{ marginTop: 12 }}>저장</button>
            </div>
          )}

          {/* ─── Form 5 ─── */}
          {activeTab === "form5" && (
            <div className="fe-section">
              <div className="fe-field">
                <label>기록방법</label>
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                  {[["rm_rating","평정척도법"],["rm_checklist","체크리스트법"],["rm_behavior","행동관찰법"],["rm_anecdote","일화기록법"]].map(([k, lbl]) => (
                    <label key={k} style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <input type="checkbox" checked={Boolean(f5c[k])} onChange={e => setF5c(p => ({ ...p, [k]: e.target.checked ? 1 : 0 }))} />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>
              <div className="fe-field"><label>평가 유의사항</label><textarea rows={3} value={f5c.eval_notes} onChange={e => setF5c(p => ({ ...p, eval_notes: e.target.value }))} /></div>
              <div className="fe-field"><label>성취수준 설명</label><textarea rows={3} value={f5c.achievement_desc} onChange={e => setF5c(p => ({ ...p, achievement_desc: e.target.value }))} /></div>
              <div className="fe-field">
                <label>배점 배분</label>
                <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                  {[["max_artifact","산출물"],["max_knowledge","지식"],["max_skill","기술"],["max_attitude","태도"]].map(([k, lbl]) => (
                    <label key={k} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {lbl}: <input type="number" value={f5c[k]} onChange={e => setF5c(p => ({ ...p, [k]: Number(e.target.value) }))} style={{ width: 60 }} />
                    </label>
                  ))}
                </div>
              </div>
              <div className="fe-field">
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                  <label style={{ margin: 0, fontWeight: 600 }}>평가 문항 목록</label>
                  <button type="button" onClick={() => setF5i(p => [...p, { question_text: "", criteria_range: "", max_score: 0, sort_order: p.length }])}>+ 문항 추가</button>
                  <span style={{ fontSize: 11.5, color: "#94a3b8" }}>
                    배점 합계 {f5i.reduce((s, q) => s + (Number(q.max_score) || 0), 0)}점
                  </span>
                </div>
                {f5i.map((item, i) => (
                  <div key={i} className="fe-q-card">
                    <div className="fe-q-card-header">
                      <span className="fe-q-num">문항 {i + 1}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12.5, margin: 0 }}>
                          배점
                          <input type="number" value={item.max_score} onChange={e => f5iUpdateRow(i, "max_score", Number(e.target.value))}
                            style={{ width: 56, padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: 4, fontSize: 12, textAlign: "center" }} />
                          점
                        </label>
                        <button className="danger" style={{ padding: "3px 8px", fontSize: 12 }} onClick={() => setF5i(p => p.filter((_, idx) => idx !== i))}>✕ 삭제</button>
                      </div>
                    </div>
                    <div className="fe-q-card-body">
                      <RichEditor value={item.question_text} onChange={html => f5iUpdateRow(i, "question_text", html)} />
                      <div style={{ padding: "6px 8px", borderTop: "1px solid #e2e8f0", background: "#f8fafc" }}>
                        <div style={{ fontSize: 12.5, color: "#475569", marginBottom: 4 }}>채점기준</div>
                        <AutoResizeTextarea
                          value={item.criteria_range}
                          onChange={e => f5iUpdateRow(i, "criteria_range", e.target.value)}
                          style={{ width: "100%", padding: "3px 6px", border: "1px solid #cbd5e1", borderRadius: 4, fontSize: 12, boxSizing: "border-box", minHeight: 56 }}
                          placeholder="예: A(90~100)..."
                        />
                      </div>
                    </div>
                  </div>
                ))}
                {f5i.length === 0 && <p style={{ color: "#9ca3af", fontSize: 13 }}>문항이 없습니다. "4. 평가문항" 탭 또는 위 "+ 문항 추가" 버튼을 이용하세요.</p>}
              </div>
              {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
              <button onClick={saveF5} style={{ marginTop: 10 }}>저장</button>
            </div>
          )}

          {/* ─── Form 6 ─── */}
          {activeTab === "form6" && (
            <div className="fe-section">
              <div className="fe-field">
                <label>모범 수행결과 (별도 첨부 시 "별도첨부" 입력)</label>
                <textarea rows={6} value={f6.result} onChange={e => setF6(p => ({ ...p, result: e.target.value }))} />
              </div>
              <div className="fe-field"><label>제출 방법</label><input value={f6.submission} onChange={e => setF6(p => ({ ...p, submission: e.target.value }))} /></div>
              <div className="fe-field"><label>저장 경로 / URL</label><input value={f6.storage_url} onChange={e => setF6(p => ({ ...p, storage_url: e.target.value }))} /></div>
              {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
              <button onClick={saveF6}>저장</button>
            </div>
          )}

          {/* ─── Retests ─── */}
          {activeTab === "retests" && (
            <div className="fe-section">
              <h4 style={{ marginBottom: 10 }}>{rtEditId ? "재시험 수정" : "재시험 일정 추가"}</h4>
              <form onSubmit={saveRetest}>
                <div className="fe-retest-form">
                  <label>구분
                    <select value={rtForm.round_type} onChange={e => setRtForm(p => ({ ...p, round_type: e.target.value }))}>
                      <option value="1차재시">1차재시</option>
                      <option value="2차재시">2차재시</option>
                      <option value="보강평가">보강평가</option>
                    </select>
                  </label>
                  <label>날짜 <input type="date" value={rtForm.exam_date} onChange={e => setRtForm(p => ({ ...p, exam_date: e.target.value }))} /></label>
                  <label>시간 <input type="time" value={rtForm.exam_time} onChange={e => setRtForm(p => ({ ...p, exam_time: e.target.value }))} /></label>
                  <label>색상 <input type="color" value={rtForm.color} onChange={e => setRtForm(p => ({ ...p, color: e.target.value }))} style={{ width: 40, height: 32, padding: 2, border: "1px solid #bbb", borderRadius: 4 }} /></label>
                  <label className="fe-full">비고 <input value={rtForm.notes} onChange={e => setRtForm(p => ({ ...p, notes: e.target.value }))} /></label>
                </div>
                {tabMsg && <p className={tabMsg.ok ? "fe-ok" : "fe-err"}>{tabMsg.text}</p>}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button type="submit">{rtEditId ? "수정 저장" : "추가"}</button>
                  {rtEditId && <button type="button" className="secondary" onClick={cancelEditRetest}>취소</button>}
                </div>
              </form>

              <h4 style={{ marginTop: 20, marginBottom: 8 }}>등록된 재시험 일정</h4>
              <table>
                <thead>
                  <tr><th>구분</th><th>날짜</th><th>시간</th><th>색상</th><th>비고</th><th>관리</th></tr>
                </thead>
                <tbody>
                  {retests.map(r => (
                    <tr key={r.id} style={{ background: r.color + "33" }}>
                      <td><strong>{r.round_type}</strong></td>
                      <td>{r.exam_date || "-"}</td>
                      <td>{r.exam_time || "-"}</td>
                      <td><span style={{ display: "inline-block", width: 18, height: 18, background: r.color, border: "1px solid #aaa", borderRadius: 3, verticalAlign: "middle" }} /></td>
                      <td>{r.notes || "-"}</td>
                      <td className="manage">
                        <button onClick={() => startEditRetest(r)}>수정</button>
                        <button className="danger" onClick={() => deleteRetest(r.id)}>삭제</button>
                      </td>
                    </tr>
                  ))}
                  {retests.length === 0 && <tr><td colSpan={6}>등록된 재시험 일정이 없습니다.</td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {/* ─── Poor performers ─── */}
          {activeTab === "poor" && (
            <PoorPerfsEditor trainees={trainees} performers={poorPerfs} onSave={savePoorPerf} />
          )}

        </div>
      )}

      {pdfViewerFile && (
        <PdfReviewModal
          file={pdfViewerFile}
          subjectId={subjectId}
          initialAssignments={{
            training_goals: f1.training_goals || "",
            elements: (f2 || []).map(el => ({ name: el.element_name || "", criteria: el.criteria || "" })),
            eval_considerations: f1.eval_considerations || "",
          }}
          onApply={handlePdfViewerApply}
          onAutoParse={handlePdfAutoParseFromViewer}
          onReplacePdf={handleReplacePdf}
          onClose={() => setPdfViewerFile(null)}
        />
      )}

      {showChat && (
        <ChatPanel
          subjectName={subjectName}
          currentState={{ form1: f1, form2: f2 }}
          courseId={courseId}
          onToolResult={handleChatToolResult}
          onClose={() => setShowChat(false)}
        />
      )}
    </div>
  );
}

function PoorPerfsEditor({ trainees, performers, onSave }) {
  const [drafts, setDrafts] = useState({});

  const perfMap = useMemo(() => {
    const m = {};
    performers.forEach(p => { m[p.trainee_id] = p; });
    return m;
  }, [performers]);

  function getDraft(tid) {
    return drafts[tid] ?? perfMap[tid] ?? { action_taken: "", remedial_date: "", remedial_notes: "" };
  }

  function update(tid, key, val) {
    setDrafts(p => ({ ...p, [tid]: { ...getDraft(tid), [key]: val } }));
  }

  async function save(tid) {
    await onSave(tid, getDraft(tid));
    setDrafts(p => { const n = { ...p }; delete n[tid]; return n; });
  }

  return (
    <div className="fe-section">
      <p style={{ fontSize: 13, color: "#666", marginBottom: 10 }}>교과목별 성적 부진자 조치 현황을 기록합니다.</p>
      <table>
        <thead>
          <tr><th>훈련생</th><th>상태</th><th>조치 내용</th><th style={{ width: 130 }}>보충교육일</th><th>비고</th><th style={{ width: 60 }}>저장</th></tr>
        </thead>
        <tbody>
          {trainees.map(t => {
            const d = getDraft(t.id);
            const dirty = Boolean(drafts[t.id]);
            return (
              <tr key={t.id} style={{ background: dirty ? "#fffbe6" : undefined }}>
                <td><strong>{t.name}</strong></td>
                <td className={t.trainingStatus === "중도탈락" ? "fail" : "pass"}>{t.trainingStatus}</td>
                <td><input value={d.action_taken} onChange={e => update(t.id, "action_taken", e.target.value)} style={{ width: "100%" }} /></td>
                <td><input type="date" value={d.remedial_date} onChange={e => update(t.id, "remedial_date", e.target.value)} /></td>
                <td><input value={d.remedial_notes} onChange={e => update(t.id, "remedial_notes", e.target.value)} style={{ width: "100%" }} /></td>
                <td><button onClick={() => save(t.id)}>저장</button></td>
              </tr>
            );
          })}
          {trainees.length === 0 && <tr><td colSpan={6}>훈련생이 없습니다.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
