import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import "./EvalOverview.css";
import { NCS_EVAL_METHODS } from "./SubjectManager.jsx";
import RichEditor from "./RichEditor.jsx";
import AutoResizeTextarea from "./AutoResizeTextarea.jsx";

const api = axios.create({ baseURL: "/api" });

const LEVEL_LABEL = { 5: "매우우수", 4: "우수", 3: "보통", 2: "미흡", 1: "매우미흡" };

function deriveLevel(score) {
  if (score == null) return null;
  if (score >= 90) return 5;
  if (score >= 80) return 4;
  if (score >= 70) return 3;
  if (score >= 60) return 2;
  return 1;
}

const PAGE_OPTIONS = [
  { id: "p1_3", label: "1~3. 평가개요" },
  { id: "p4",   label: "4. 평가문항 개발" },
  { id: "p5",   label: "5. 평가기준 개발" },
  { id: "p6",   label: "6. 모범 수행결과" },
  { id: "p7",   label: "7. 평가 증빙자료" },
  { id: "p8",   label: "8. 훈련 성적표" },
  { id: "p9",   label: "9. 과제 채점표" },
  { id: "p10",  label: "종합성적표" },
  { id: "exam", label: "📝 답안 채점" },
];

const EDITABLE_PAGES = ["p1_3", "p4", "p5", "p6"];

function buildData(subject, f1, f2, f3, f4, f5c, f5i, f6) {
  const f2Elements = (f2 || []).map(item => item.element_name).filter(Boolean);
  const elements = f2Elements.length > 0
    ? f2Elements
    : (subject.elements || []).map(e => e.name || e);
  return {
    round_num: subject.round_num,
    subject_name: subject.name,
    exam_date: subject.exam_date || "",
    ncs_unit: subject.ncs_unit_name || "",
    training_goals: f1?.training_goals || "",
    equipment: f1?.equipment || "",
    evaluation_considerations: f1?.eval_considerations || "",
    main_areas: {
      knowledge: Boolean(f1?.area_knowledge),
      skill:     Boolean(f1?.area_skill),
      attitude:  Boolean(f1?.area_attitude),
    },
    performance_items: (f2?.length > 0 ? f2 : elements.map(e => ({ element_name: e, criteria: "" }))).map(item => ({
      element:  item.element_name,
      criteria: (item.criteria || "").split("\n"),
    })),
    evaluation_areas: (f3?.length > 0 ? f3 : elements.map(e => ({
      element_name: e, question_link: "", score_k: 0, score_s: 0, score_a: 0, score_q: 0, total_score: 0, question_count: 0, eval_method: "",
    }))).map(area => ({
      element:        area.element_name,
      link:           area.question_link || "",
      knowledge:      area.score_k || 0,
      skill:          area.score_s || 0,
      attitude:       area.score_a || 0,
      artifact:       area.score_q || 0,
      total:          area.total_score || 0,
      question_count: area.question_count || 0,
      method:         area.eval_method || "",
    })),
    eval_area_totals: {
      knowledge: (f3||[]).reduce((s,a)=>s+(a.score_k||0),0),
      skill:     (f3||[]).reduce((s,a)=>s+(a.score_s||0),0),
      attitude:  (f3||[]).reduce((s,a)=>s+(a.score_a||0),0),
      artifact:  (f3||[]).reduce((s,a)=>s+(a.score_q||0),0),
    },
    total_score: (f3||[]).reduce((s,a)=>s+(a.total_score||0),0),
    question_dev: {
      subject_name:      subject.name,
      training_elements: elements,
      method:            subject.eval_method || "",
      question_count:    (f5i||[]).length,
      time_hours:        `${subject.eval_hours || 2}시간`,
      score:             subject.max_score || 100,
      questions:         f4?.content || "별도첨부",
      q_items:           (f5i||[]).map(q => ({
        text:     q.question_text,
        criteria: q.criteria_range || "",
        score:    q.max_score || 0,
      })),
    },
    scoring_criteria: {
      score:             subject.max_score || 100,
      total:             subject.max_score || 100,
      record_method: {
        rating:    Boolean(f5c?.rm_rating),
        checklist: Boolean(f5c?.rm_checklist),
        behavior:  Boolean(f5c?.rm_behavior),
        anecdote:  Boolean(f5c?.rm_anecdote),
      },
      evaluation_notes:     (f5c?.eval_notes || "").split("\n"),
      achievement_criteria: f5c?.achievement_desc || "",
      artifact_score_max:   f5c?.max_artifact ?? 60,
      knowledge_max:        f5c?.max_knowledge ?? 10,
      skill_max:            f5c?.max_skill ?? 20,
      attitude_max:         f5c?.max_attitude ?? 10,
      questions: (f5i||[]).map(q => ({
        text:     q.question_text,
        criteria: q.criteria_range || "",
        score:    q.max_score || 0,
      })),
    },
    model_performance: {
      result:         f6?.result || "별도첨부",
      submission:     f6?.submission || "",
      storage_method: f6?.storage_url || "",
    },
    evidence: { examiner: subject.examiner || "" },
  };
}

/* ══════════════════════ Main Component ══════════════════════ */
export default function EvalOverview({ courseId, onEditSubject }) {
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState(null);
  const [selectedNcsUnitId, setSelectedNcsUnitId] = useState(null); // null = 교과목 전체
  const [expandedSubjectId, setExpandedSubjectId] = useState(null);
  const [activePage, setActivePage] = useState("p1_3");
  const [data, setData] = useState(null);
  const [loadingForms, setLoadingForms] = useState(false);
  const [trainees, setTrainees] = useState([]);
  const [scores, setScores] = useState({});
  const [selectedTrainee, setSelectedTrainee] = useState(null);

  const [rawSubject, setRawSubject] = useState(null);
  const [rawForms, setRawForms] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState({ text: "", ok: true });

  useEffect(() => {
    if (!courseId) return;
    setSubjects([]);
    setSelectedSubjectId(null);
    setSelectedNcsUnitId(null);
    setExpandedSubjectId(null);
    setData(null);
    setRawForms(null);
    setRawSubject(null);
    setIsEditing(false);
    setDraft(null);
    api.get(`/subjects?course_id=${courseId}`).then(r => {
      setSubjects(r.data);
      if (r.data[0]) {
        const first = r.data[0];
        setSelectedSubjectId(first.id);
        const units = first.ncs_units || [];
        if (units.length > 1) {
          setExpandedSubjectId(first.id);
          setSelectedNcsUnitId(units[0].id);
        } else {
          setSelectedNcsUnitId(null);
        }
      }
    }).catch(() => {});
    api.get(`/trainees?course_id=${courseId}`).then(r => {
      setTrainees(r.data);
      if (r.data[0]) setSelectedTrainee(r.data[0].id);
    }).catch(() => {});
    api.get(`/scores?course_id=${courseId}`).then(r => setScores(r.data)).catch(() => {});
  }, [courseId]);

  useEffect(() => {
    if (!selectedSubjectId) { setData(null); setRawForms(null); setRawSubject(null); return; }
    setLoadingForms(true);
    setIsEditing(false);
    setDraft(null);
    setSaveMsg({ text: "", ok: true });
    const sid = selectedSubjectId;
    const unitParam = selectedNcsUnitId ? `?unit=${selectedNcsUnitId}` : "";
    Promise.all([
      api.get(`/subjects/${sid}`),
      api.get(`/subjects/${sid}/form1${unitParam}`),
      api.get(`/subjects/${sid}/form2${unitParam}`),
      api.get(`/subjects/${sid}/form3${unitParam}`),
      api.get(`/subjects/${sid}/form4${unitParam}`),
      api.get(`/subjects/${sid}/form5${unitParam}`),
      api.get(`/subjects/${sid}/form6${unitParam}`),
    ]).then(([rs, r1, r2, r3, r4, r5, r6]) => {
      const f5 = r5.data;
      const sub = rs.data;
      // 특정 능력단위 선택 시 해당 unit 정보로 보완
      const unit = selectedNcsUnitId
        ? (sub.ncs_units || []).find(u => u.id === selectedNcsUnitId)
        : null;
      // 능력단위 표시: 선택 unit > 단일 unit > 비NCS 표기
      const displayUnit = unit || ((sub.ncs_units || []).length === 1 ? sub.ncs_units[0] : null);
      const displayName = displayUnit
        ? `${sub.name} (${displayUnit.ncs_unit_name})`
        : !sub.is_ncs
          ? `${sub.name} (비NCS)`
          : sub.name;
      const effectiveSub = {
        ...sub,
        name: displayName,
        ...(displayUnit ? {
          ncs_unit_name: displayUnit.ncs_unit_name,
          ncs_unit_code: displayUnit.ncs_unit_code,
          eval_method: displayUnit.eval_method || sub.eval_method,
        } : {}),
      };
      setRawSubject(effectiveSub);
      setRawForms({ f1: r1.data, f2: r2.data, f3: r3.data, f4: r4.data, f5c: f5.criteria, f5i: f5.items, f6: r6.data });
      setData(buildData(effectiveSub, r1.data, r2.data, r3.data, r4.data, f5.criteria, f5.items, r6.data));
    }).catch(() => { setData(null); })
    .finally(() => setLoadingForms(false));
  }, [selectedSubjectId, selectedNcsUnitId]);

  function startEditing() {
    if (!rawForms) return;
    const f5i = rawForms.f5i.map(r => ({ ...r }));
    const artifact = f5i.reduce((s, q) => s + (Number(q.max_score) || 0), 0);
    setDraft({
      f1:  { ...rawForms.f1 },
      f2:  rawForms.f2.map(r => ({ ...r })),
      f3:  rawForms.f3.map(r => ({ ...r })),
      f4:  { ...rawForms.f4 },
      f5c: { ...rawForms.f5c, max_artifact: artifact },
      f5i,
      f6:  { ...rawForms.f6 },
    });
    setIsEditing(true);
    setSaveMsg({ text: "", ok: true });
  }

  function cancelEditing() {
    setIsEditing(false);
    setDraft(null);
    setSaveMsg({ text: "", ok: true });
  }

  async function saveEditing() {
    if (!draft || !selectedSubjectId) return;
    setSaving(true);
    setSaveMsg({ text: "", ok: true });
    const unitParam = selectedNcsUnitId ? `?unit=${selectedNcsUnitId}` : "";
    try {
      await Promise.all([
        api.put(`/subjects/${selectedSubjectId}/form1${unitParam}`, draft.f1),
        api.put(`/subjects/${selectedSubjectId}/form2${unitParam}`, { items: draft.f2 }),
        api.put(`/subjects/${selectedSubjectId}/form3${unitParam}`, { items: draft.f3 }),
        api.put(`/subjects/${selectedSubjectId}/form4${unitParam}`, draft.f4),
        api.put(`/subjects/${selectedSubjectId}/form5${unitParam}`, { criteria: draft.f5c, items: draft.f5i }),
        api.put(`/subjects/${selectedSubjectId}/form6${unitParam}`, draft.f6),
      ]);
      setRawForms({ ...draft });
      setData(buildData(rawSubject, draft.f1, draft.f2, draft.f3, draft.f4, draft.f5c, draft.f5i, draft.f6));
      setIsEditing(false);
      setDraft(null);
      setSaveMsg({ text: "저장되었습니다.", ok: true });
    } catch {
      setSaveMsg({ text: "저장에 실패했습니다.", ok: false });
    } finally {
      setSaving(false);
    }
  }

  if (!courseId) return <p style={{ padding: 20, color: "#999" }}>훈련과정을 선택하세요.</p>;

  const selectedSubject = subjects.find(s => s.id === selectedSubjectId);
  const selectedUnit = selectedNcsUnitId && selectedSubject
    ? (selectedSubject.ncs_units || []).find(u => u.id === selectedNcsUnitId)
    : null;
  const canEdit = EDITABLE_PAGES.includes(activePage) && !!data;

  function selectSubject(sub) {
    const units = sub.ncs_units || [];
    if (units.length > 1) {
      setExpandedSubjectId(prev => prev === sub.id ? null : sub.id);
      setSelectedSubjectId(sub.id);
      setSelectedNcsUnitId(units[0].id);
    } else {
      setSelectedSubjectId(sub.id);
      setSelectedNcsUnitId(null);
      setExpandedSubjectId(null);
    }
  }

  function selectUnit(sub, unit) {
    setSelectedSubjectId(sub.id);
    setSelectedNcsUnitId(unit.id);
    setExpandedSubjectId(sub.id);
  }

  return (
    <div className="eval-overview-wrapper">

      {/* ── 왼쪽 사이드바: 교과목 트리 ── */}
      <div className="eval-sidebar no-print">
        <div className="eval-sidebar-section">교과목</div>
        {subjects.length === 0 && (
          <p style={{ fontSize: 12, color: "#999", padding: "4px 8px" }}>등록된 교과목이 없습니다.</p>
        )}
        {subjects.map(sub => {
          const units = sub.ncs_units || [];
          const hasMulti = units.length > 1;
          const isSubjActive = selectedSubjectId === sub.id;
          const isExpanded = expandedSubjectId === sub.id;
          return (
            <div key={sub.id}>
              <button
                className={`eval-sidebar-item ${isSubjActive && !selectedNcsUnitId ? "active" : isSubjActive ? "active-parent" : ""}`}
                onClick={() => selectSubject(sub)}
              >
                {hasMulti && (
                  <span style={{ fontSize: 10, opacity: 0.6, flexShrink: 0 }}>{isExpanded ? "▼" : "▶"}</span>
                )}
                <span style={{ flex: 1, wordBreak: "keep-all" }}>{sub.round_num}차 {sub.name}</span>
                {hasMulti && <span className="eval-sidebar-badge">{units.length}</span>}
              </button>
              {hasMulti && isExpanded && units.map(unit => (
                <button
                  key={unit.id}
                  className={`eval-sidebar-unit ${selectedNcsUnitId === unit.id ? "active" : ""}`}
                  onClick={() => selectUnit(sub, unit)}
                >
                  <span style={{ color: "inherit", opacity: 0.5, flexShrink: 0 }}>└</span>
                  <span style={{ flex: 1, wordBreak: "keep-all" }}>{unit.ncs_unit_name}</span>
                  {unit.eval_method && (
                    <span className="eval-sidebar-badge" style={{ color: selectedNcsUnitId === unit.id ? "white" : "#7048e8", background: selectedNcsUnitId === unit.id ? "rgba(255,255,255,0.25)" : "#ede9fe" }}>
                      {unit.eval_method}
                    </span>
                  )}
                </button>
              ))}
            </div>
          );
        })}

        {selectedSubject && onEditSubject && (
          <>
            <hr className="eval-sidebar-divider" />
            <button
              className="eval-sidebar-btn"
              style={{ color: "#1a7a1a", borderColor: "#1a7a1a" }}
              onClick={() => onEditSubject(selectedSubject)}
            >
              ✏ 이 교과목 편집
            </button>
          </>
        )}
      </div>

      {/* ── 오른쪽: 상단 탭바 + 내용 ── */}
      <div className="eval-main-area">
        {selectedSubject && (
          <div className="eval-topbar no-print">
            {/* 능력단위 정보 */}
            {selectedUnit && (
              <div className="eval-topbar-unit-info">
                <span style={{ fontWeight: 700, color: "#7048e8" }}>능력단위</span>
                <span style={{ fontWeight: 600 }}>{selectedUnit.ncs_unit_name}</span>
                <span style={{ color: "#adb5bd" }}>[{selectedUnit.ncs_unit_code}]</span>
                <span style={{ color: "#1971c2" }}>수준{selectedUnit.ncs_level}</span>
                <span style={{ color: "#495057" }}>{selectedUnit.training_hours}h</span>
              </div>
            )}

            {/* 문서 탭 + 액션 버튼 */}
            <div className="eval-topbar-row">
              <div className="eval-tab-btns">
                {PAGE_OPTIONS.map(p => (
                  <button
                    key={p.id}
                    className={activePage === p.id ? "active" : ""}
                    onClick={() => { setActivePage(p.id); if (isEditing) cancelEditing(); }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="eval-topbar-actions">
                {!isEditing ? (
                  <>
                    {canEdit && (
                      <button style={{ padding: "4px 10px", fontSize: 12, background: "#2563eb", color: "white", border: "none", borderRadius: 4, cursor: "pointer" }} onClick={startEditing}>
                        편집
                      </button>
                    )}
                    <button style={{ padding: "4px 10px", fontSize: 12, background: "#343a40", color: "white", border: "none", borderRadius: 4, cursor: "pointer" }} onClick={() => window.print()}>
                      출력
                    </button>
                  </>
                ) : (
                  <>
                    <button style={{ padding: "4px 10px", fontSize: 12, background: "#16a34a", color: "white", border: "none", borderRadius: 4, cursor: "pointer" }} onClick={saveEditing} disabled={saving}>
                      {saving ? "저장 중..." : "저장"}
                    </button>
                    <button style={{ padding: "4px 10px", fontSize: 12, background: "#6b7280", color: "white", border: "none", borderRadius: 4, cursor: "pointer" }} onClick={cancelEditing} disabled={saving}>
                      취소
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 저장 메시지 */}
            {saveMsg.text && (
              <div className="eval-save-msg" style={{ color: saveMsg.ok ? "#16a34a" : "#b00020" }}>
                {saveMsg.text}
              </div>
            )}

            {/* 훈련생 선택 (채점표 탭) */}
            {activePage === "p9" && (
              <div className="eval-topbar-row">
                <label style={{ fontSize: 12, fontWeight: 700 }}>훈련생</label>
                <select style={{ padding: "3px 8px", border: "1px solid #adb5bd", borderRadius: 4, fontSize: 12 }} value={selectedTrainee ?? ""} onChange={e => setSelectedTrainee(Number(e.target.value))}>
                  {trainees.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            )}
          </div>
        )}

        {/* 내용 영역 */}
        <div className="eval-content-area">
          {loadingForms ? (
            <p style={{ padding: 20 }}>양식 데이터 불러오는 중...</p>
          ) : !data ? (
            <p style={{ padding: 20, color: "#999" }}>
              {subjects.length === 0 ? "교과목을 먼저 등록하고 평가양식을 입력하세요." : "교과목을 선택하세요."}
            </p>
          ) : (
            <>
              {activePage === "p1_3" && <Pages1to3 data={data} isEditing={isEditing} draft={draft} setDraft={setDraft} />}
              {activePage === "p4"   && <Page4 data={data} isEditing={isEditing} draft={draft} setDraft={setDraft} />}
              {activePage === "p5"   && <Page5 data={data} isEditing={isEditing} draft={draft} setDraft={setDraft} />}
              {activePage === "p6"   && <Page6 data={data} isEditing={isEditing} draft={draft} setDraft={setDraft} />}
              {activePage === "p7"   && <Page7 data={data} />}
              {activePage === "p8"   && <Page8 data={data} trainees={trainees} scores={scores} />}
              {activePage === "p9"   && <Page9 data={data} trainees={trainees} scores={scores} selectedTraineeId={selectedTrainee} />}
              {activePage === "p10"  && <Page10 subjects={subjects} trainees={trainees} scores={scores} />}
              {activePage === "exam" && <ExamGrading subjectId={selectedSubjectId} ncsUnitId={selectedNcsUnitId} />}
            </>
          )}
        </div>
      </div>

    </div>
  );
}

/* ══════════════════════ 공통 헤더 블록 ══════════════════════ */
function HeaderBlock({ data, showExamInfo, examinee }) {
  const elems = data.question_dev.training_elements;
  const half = Math.ceil(elems.length / 2);
  const left = elems.slice(0, half);
  const right = elems.slice(half);
  const rows = Math.max(left.length, right.length, 1);

  return (
    <table className="eval-table qdev-table">
      <tbody>
        <tr>
          <td className="eval-label qdev-label">교과목명</td>
          <td colSpan="5" className="eval-content"><strong>{data.subject_name}</strong></td>
        </tr>
        <tr>
          <td className="eval-label qdev-label" rowSpan={rows}>훈련요소</td>
          <td colSpan="2" className="eval-content">{left[0] || ""}</td>
          <td colSpan="3" className="eval-content">{right[0] || ""}</td>
        </tr>
        {Array.from({ length: rows - 1 }).map((_, i) => (
          <tr key={i}>
            <td colSpan="2" className="eval-content">{left[i + 1] || ""}</td>
            <td colSpan="3" className="eval-content">{right[i + 1] || ""}</td>
          </tr>
        ))}
        <tr>
          <td className="eval-label qdev-label">평가방법</td>
          <td colSpan="5" className="eval-content">{data.question_dev.method}</td>
        </tr>
        <tr>
          <td className="eval-label qdev-label">평가문항수</td>
          <td className="eval-content center"><strong>{data.question_dev.question_count}</strong></td>
          <td className="eval-label">평가시간</td>
          <td className="eval-content center"><strong>{data.question_dev.time_hours}</strong></td>
          <td className="eval-label">평가점수</td>
          <td className="eval-content center"><strong>{showExamInfo ? data.scoring_criteria.score : data.question_dev.score}</strong></td>
        </tr>
        {showExamInfo && (
          <tr>
            <td className="eval-label qdev-label">평가일자</td>
            <td colSpan="1" className="eval-content">{data.exam_date}</td>
            <td className="eval-label">평가자</td>
            <td className="eval-content">{data.evidence.examiner}</td>
            <td className="eval-label"><strong>피평가자명</strong></td>
            <td className="eval-content center"><strong>{examinee || ""}</strong></td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/* ══════════════════════ F4 파일 헬퍼 ══════════════════════ */
function parseF4Content(raw) {
  if (!raw || raw === "별도첨부") return { mode: "attach", text: "별도첨부", urls: [] };
  try {
    const p = JSON.parse(raw);
    if (p.type === "attach") return { mode: "attach", text: "별도첨부", urls: p.urls || [] };
  } catch {}
  return { mode: "text", text: raw, urls: [] };
}
function serializeF4(mode, text, urls) {
  if (mode === "text") return text || "별도첨부";
  return urls.length > 0 ? JSON.stringify({ type: "attach", urls }) : "별도첨부";
}
function fileIcon(url) {
  if (/\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(url)) return "🖼";
  if (/\.pdf$/i.test(url)) return "📄";
  if (/\.(doc|docx)$/i.test(url)) return "📝";
  return "📎";
}
function fileName(url) { return decodeURIComponent(url.split("/").pop()); }

async function uploadAttachment(file) {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/upload-file", { method: "POST", body: fd });
  if (!res.ok) throw new Error("업로드 실패");
  const { url } = await res.json();
  return `${url}`;
}

/* 파일 프리뷰 모달 */
function FilePreviewModal({ url, onClose }) {
  const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp)$/i.test(url);
  const isPdf   = /\.pdf$/i.test(url);
  const name    = fileName(url);
  return (
    <div className="fp-overlay" onClick={onClose}>
      <div className="fp-modal" onClick={e => e.stopPropagation()}>
        <div className="fp-header">
          <span className="fp-name">{name}</span>
          <div style={{ display: "flex", gap: 6 }}>
            <a href={url} target="_blank" rel="noreferrer" className="fp-dl-btn" onClick={e => e.stopPropagation()}>↓ 다운로드</a>
            <button className="fp-close" onClick={onClose}>✕</button>
          </div>
        </div>
        <div className="fp-body">
          {isImage && <img src={url} alt={name} className="fp-img" />}
          {isPdf   && <iframe src={url} title={name} className="fp-iframe" />}
          {!isImage && !isPdf && (
            <div style={{ padding: 40, textAlign: "center", color: "#64748b" }}>
              <div style={{ fontSize: 48 }}>{fileIcon(url)}</div>
              <p style={{ marginTop: 12 }}>{name}</p>
              <p style={{ fontSize: 12 }}>미리보기를 지원하지 않는 파일입니다.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGES 1~3 ══════════════════════ */
function Pages1to3({ data, isEditing, draft, setDraft }) {

  function f1Set(key, val) {
    setDraft(p => ({ ...p, f1: { ...p.f1, [key]: val } }));
  }
  function f2UpdateRow(i, key, val) {
    setDraft(p => { const r = [...p.f2]; r[i] = { ...r[i], [key]: val }; return { ...p, f2: r }; });
  }
  function f2AddRow() {
    setDraft(p => ({ ...p, f2: [...p.f2, { element_name: "", criteria: "" }] }));
  }
  function f2DelRow(i) {
    setDraft(p => ({ ...p, f2: p.f2.filter((_, idx) => idx !== i) }));
  }
  function f3UpdateRow(i, key, val) {
    setDraft(p => { const r = [...p.f3]; r[i] = { ...r[i], [key]: val }; return { ...p, f3: r }; });
  }
  function f3AddRow() {
    setDraft(p => ({ ...p, f3: [...p.f3, { element_name: "", question_link: "", score_k: 0, score_s: 0, score_a: 0, score_q: 0, total_score: 0, question_count: 0, eval_method: "" }] }));
  }
  function f3DelRow(i) {
    setDraft(p => ({ ...p, f3: p.f3.filter((_, idx) => idx !== i) }));
  }

  const areas = isEditing
    ? { knowledge: Boolean(draft.f1.area_knowledge), skill: Boolean(draft.f1.area_skill), attitude: Boolean(draft.f1.area_attitude) }
    : data.main_areas;

  const f3 = isEditing ? draft.f3 : null;
  const f3TotK    = isEditing ? f3.reduce((s,a)=>s+(a.score_k||0),0)      : data.eval_area_totals.knowledge;
  const f3TotS    = isEditing ? f3.reduce((s,a)=>s+(a.score_s||0),0)      : data.eval_area_totals.skill;
  const f3TotA    = isEditing ? f3.reduce((s,a)=>s+(a.score_a||0),0)      : data.eval_area_totals.attitude;
  const f3TotQ    = isEditing ? f3.reduce((s,a)=>s+(a.score_q||0),0)      : data.eval_area_totals.artifact;
  const f3TotScore = isEditing ? f3.reduce((s,a)=>s+(a.total_score||0),0) : data.total_score;

  return (
    <div className="eval-sheet">
      {/* ── Page 1 ── */}
      <div className="eval-page">
        <h2 className="eval-main-title">교과목명 : <strong>{data.subject_name}</strong></h2>
        <h3 className="eval-section-title">1. 교과목 평가개요</h3>
        <table className="eval-table overview-table">
          <tbody>
            <tr><th className="eval-th-label">구분</th><th className="eval-th-content">내용</th></tr>
            <tr>
              <td className="eval-label">훈련목표</td>
              <td className="eval-content eval-pre">
                {isEditing
                  ? <textarea className="eo-edit-ta" rows={4} value={draft.f1.training_goals} onChange={e => f1Set("training_goals", e.target.value)} />
                  : data.training_goals}
              </td>
            </tr>
            <tr>
              <td className="eval-label">장비·재료</td>
              <td className="eval-content">
                {isEditing
                  ? <input className="eo-edit-input" value={draft.f1.equipment} onChange={e => f1Set("equipment", e.target.value)} />
                  : data.equipment}
              </td>
            </tr>
            <tr>
              <td className="eval-label">평가시<br />고려사항</td>
              <td className="eval-content eval-pre">
                {isEditing
                  ? <textarea className="eo-edit-ta" rows={3} value={draft.f1.eval_considerations} onChange={e => f1Set("eval_considerations", e.target.value)} />
                  : data.evaluation_considerations}
              </td>
            </tr>
            <tr>
              <td className="eval-label">주요 평가<br />영역</td>
              <td className="eval-content">
                <table className="eval-area-check-table"><tbody><tr>
                  {isEditing ? (
                    <>
                      <td className="eval-area-cell"><label><input type="checkbox" checked={Boolean(draft.f1.area_knowledge)} onChange={e => f1Set("area_knowledge", e.target.checked ? 1 : 0)} /> 지식</label></td>
                      <td className="eval-area-cell"><label><input type="checkbox" checked={Boolean(draft.f1.area_skill)}     onChange={e => f1Set("area_skill",     e.target.checked ? 1 : 0)} /> 기술</label></td>
                      <td className="eval-area-cell"><label><input type="checkbox" checked={Boolean(draft.f1.area_attitude)}  onChange={e => f1Set("area_attitude",  e.target.checked ? 1 : 0)} /> 태도</label></td>
                    </>
                  ) : (
                    <>
                      <td className="eval-area-cell">지식 {areas.knowledge ? "○" : ""}</td>
                      <td className="eval-area-cell">기술 {areas.skill ? "○" : ""}</td>
                      <td className="eval-area-cell">태도 {areas.attitude ? "○" : ""}</td>
                    </>
                  )}
                </tr></tbody></table>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── Page 2 & 3 ── */}
      <div className="eval-page page-break">
        <h3 className="eval-section-title">2. 교과목 수행 내용</h3>
        {isEditing && (
          <div className="eo-edit-toolbar no-print">
            <button className="eo-add-btn" onClick={f2AddRow}>+ 행 추가</button>
          </div>
        )}
        <table className="eval-table perf-table">
          <thead>
            <tr>
              <th className="col-element">훈련요소</th>
              <th>수행준거</th>
              {isEditing && <th className="no-print eo-del-col">삭제</th>}
            </tr>
          </thead>
          <tbody>
            {isEditing ? (
              draft.f2.length === 0
                ? <tr><td colSpan={3} className="center" style={{ color: "#999", padding: 12 }}>행 추가 버튼을 눌러 항목을 추가하세요.</td></tr>
                : draft.f2.map((row, idx) => (
                  <tr key={idx}>
                    <td className="eval-label col-element">
                      <input className="eo-edit-input" value={row.element_name} onChange={e => f2UpdateRow(idx, "element_name", e.target.value)} />
                    </td>
                    <td className="eval-content">
                      <textarea className="eo-edit-ta" rows={3} value={row.criteria} onChange={e => f2UpdateRow(idx, "criteria", e.target.value)} />
                    </td>
                    <td className="no-print center">
                      <button className="eo-del-btn" onClick={() => f2DelRow(idx)}>✕</button>
                    </td>
                  </tr>
                ))
            ) : (
              data.performance_items.map((item, idx) => (
                <tr key={idx}>
                  <td className="eval-label col-element">{item.element}</td>
                  <td className="eval-content eval-pre-line">{item.criteria.join("\n")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <h3 className="eval-section-title section-gap">3. 평가영역 및 문항</h3>
        {isEditing && (
          <div className="eo-edit-toolbar no-print">
            <button className="eo-add-btn" onClick={f3AddRow}>+ 행 추가</button>
          </div>
        )}
        <table className="eval-table area-table">
          <thead>
            <tr>
              <th rowSpan="2" className="col-element">훈련요소</th>
              <th colSpan="6" className="center-th">평가영역</th>
              <th rowSpan="2">문항수</th>
              <th rowSpan="2">평가<br />방법</th>
              {isEditing && <th rowSpan="2" className="no-print eo-del-col">삭제</th>}
            </tr>
            <tr>
              <th>출제문항<br />연계성</th><th>지식(K)</th><th>기술(S)</th>
              <th>수행관찰<br />태도(A)</th><th>산출물(Q)</th><th>항목 합계</th>
            </tr>
          </thead>
          <tbody>
            {isEditing ? (
              draft.f3.length === 0
                ? <tr><td colSpan={10} className="center" style={{ color: "#999", padding: 12 }}>행 추가 버튼을 눌러 항목을 추가하세요.</td></tr>
                : draft.f3.map((row, idx) => (
                  <tr key={idx}>
                    <td className="eval-label col-element">
                      <input className="eo-edit-input" value={row.element_name} onChange={e => f3UpdateRow(idx, "element_name", e.target.value)} />
                    </td>
                    <td className="center">
                      <input className="eo-edit-input" value={row.question_link} onChange={e => f3UpdateRow(idx, "question_link", e.target.value)} />
                    </td>
                    {[["score_k"],["score_s"],["score_a"],["score_q"],["total_score"]].map(([k]) => (
                      <td key={k} className="center">
                        <input className="eo-edit-num" type="number" value={row[k]} onChange={e => f3UpdateRow(idx, k, Number(e.target.value))} />
                      </td>
                    ))}
                    <td className="center">
                      <input className="eo-edit-num" type="number" value={row.question_count} onChange={e => f3UpdateRow(idx, "question_count", Number(e.target.value))} />
                    </td>
                    <td className="center">
                      <select className="eo-edit-input" value={row.eval_method} onChange={e => f3UpdateRow(idx, "eval_method", e.target.value)} style={{ fontSize: 11, width: "100%" }}>
                        <option value="">-- 선택 --</option>
                        {NCS_EVAL_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </td>
                    <td className="no-print center">
                      <button className="eo-del-btn" onClick={() => f3DelRow(idx)}>✕</button>
                    </td>
                  </tr>
                ))
            ) : (
              data.evaluation_areas.map((area, idx) => (
                <tr key={idx}>
                  <td className="eval-label col-element">{area.element}</td>
                  <td className="center">{area.link}</td>
                  <td className="center">{area.knowledge || ""}</td>
                  <td className="center">{area.skill || ""}</td>
                  <td className="center">{area.attitude || ""}</td>
                  <td className="center">{area.artifact || ""}</td>
                  <td className="center"><strong>{area.total || ""}</strong></td>
                  <td className="center">{area.question_count || ""}</td>
                  <td className="center">{area.method}</td>
                </tr>
              ))
            )}
            <tr className="totals-row">
              <td colSpan="2" className="center"><strong>영역합계:</strong></td>
              <td className="center"><strong>{f3TotK || ""}</strong></td>
              <td className="center"><strong>{f3TotS || ""}</strong></td>
              <td className="center"><strong>{f3TotA || ""}</strong></td>
              <td className="center"><strong>{f3TotQ || ""}</strong></td>
              <td colSpan="3"></td>
              {isEditing && <td className="no-print"></td>}
            </tr>
            <tr className="total-score-row">
              <td colSpan="5"></td>
              <td colSpan="2" className="center"><strong>총점 : {f3TotScore}</strong></td>
              <td colSpan="2"></td>
              {isEditing && <td className="no-print"></td>}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGE 4 ══════════════════════ */
function Page4({ data, isEditing, draft, setDraft }) {
  const [previewUrl, setPreviewUrl] = useState(null);
  const [uploading, setUploading]   = useState(false);
  const fileRef = useRef(null);

  const f4Raw    = isEditing ? draft.f4.content : data.question_dev.questions;
  const f4Parsed = parseF4Content(f4Raw);
  const qItems   = data.question_dev.q_items || [];

  async function handleFileAttach(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    try {
      const newUrls = await Promise.all(files.map(uploadAttachment));
      const merged = [...f4Parsed.urls, ...newUrls];
      setDraft(p => ({ ...p, f4: { ...p.f4, content: serializeF4("attach", "", merged) } }));
    } catch (err) {
      alert("파일 업로드 실패: " + err.message);
    } finally { setUploading(false); }
  }

  function removeAttachment(idx) {
    const urls = f4Parsed.urls.filter((_, i) => i !== idx);
    setDraft(p => ({ ...p, f4: { ...p.f4, content: serializeF4("attach", "", urls) } }));
  }

  return (
    <div className="eval-sheet">
      <div className="eval-page">
        <h3 className="eval-section-title">4. 평가문항 개발</h3>
        <table className="eval-table qdev-table">
          <tbody>
            <tr><td className="eval-label qdev-label">교과목명</td><td colSpan="5" className="eval-content"><strong>{data.question_dev.subject_name}</strong></td></tr>
            <TrainingElementsRows elements={data.question_dev.training_elements} />
            <tr><td className="eval-label qdev-label">평가방법</td><td colSpan="5" className="eval-content">{data.question_dev.method}</td></tr>
            <tr>
              <td className="eval-label qdev-label">평가문항수</td>
              <td className="eval-content center"><strong>{data.question_dev.question_count}</strong></td>
              <td className="eval-label">평가시간</td>
              <td className="eval-content center"><strong>{data.question_dev.time_hours}</strong></td>
              <td className="eval-label">평가점수</td>
              <td className="eval-content center"><strong>{data.question_dev.score}</strong></td>
            </tr>
            <tr>
              <td className="eval-label qdev-label" style={{ verticalAlign: "top", paddingTop: 8 }}>평가문항</td>
              <td colSpan="5" className="eval-content" style={{ verticalAlign: "top", padding: "8px 10px" }}>

                {/* ── Page 5 문항 자동 표시 ── */}
                {qItems.length > 0 ? (
                  <div>
                    {isEditing && (
                      <div className="q4-notice">※ 5.평가기준 개발 탭에서 입력한 문항이 자동 표시됩니다.</div>
                    )}
                    <ol className="q4-list">
                      {qItems.map((q, i) => (
                        <li key={i} className="q4-item">
                          <span className="eval-html-view" dangerouslySetInnerHTML={{ __html: q.text || "(내용 없음)" }} />
                          {(q.criteria || q.score > 0) && (
                            <div className="q4-meta">
                              {q.score > 0 && <span className="q4-score">[{q.score}점]</span>}
                              {q.criteria && (
                                <div className="q4-criteria-block">
                                  <span className="q4-criteria-label">채점기준</span>
                                  <ol className="q4-criteria-list">
                                    {q.criteria.split("\n").filter(l => l.trim()).map((line, li) => (
                                      <li key={li}>{line}</li>
                                    ))}
                                  </ol>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : isEditing ? (
                  <textarea
                    className="eo-edit-ta"
                    rows={6}
                    style={{ minHeight: 120 }}
                    placeholder='직접 입력 또는 아래 파일 첨부 (비워두면 "별도첨부"로 저장)'
                    value={f4Parsed.mode === "text" ? f4Parsed.text : ""}
                    onChange={e => {
                      const v = e.target.value;
                      setDraft(p => ({ ...p, f4: { ...p.f4, content: serializeF4("text", v, []) } }));
                    }}
                  />
                ) : (
                  f4Parsed.mode === "text"
                    ? <span className="eval-pre">{f4Parsed.text}</span>
                    : <span className="attach-note">별도첨부</span>
                )}

                {/* ── 첨부 파일 ── */}
                <div className="q4-attach-area">
                  {isEditing && (
                    <label className={`q4-upload-btn${uploading ? " disabled" : ""}`}>
                      {uploading ? "업로드 중..." : "📎 파일 첨부"}
                      <input ref={fileRef} type="file" multiple hidden
                        accept="image/*,.pdf,.doc,.docx,.hwp,.zip,.pptx,.xlsx"
                        onChange={handleFileAttach} disabled={uploading} />
                    </label>
                  )}
                  {f4Parsed.urls.length > 0 && (
                    <div className="q4-file-list">
                      {f4Parsed.urls.map((url, i) => (
                        <div key={i} className="q4-file-item">
                          <button className="q4-file-btn" onClick={() => setPreviewUrl(url)}>
                            {fileIcon(url)} <span>{fileName(url)}</span>
                          </button>
                          {isEditing && (
                            <button className="q4-file-del" onClick={() => removeAttachment(i)}>✕</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {previewUrl && <FilePreviewModal url={previewUrl} onClose={() => setPreviewUrl(null)} />}
    </div>
  );
}

function TrainingElementsRows({ elements }) {
  const half = Math.ceil(elements.length / 2);
  const left = elements.slice(0, half);
  const right = elements.slice(half);
  const rows = Math.max(left.length, right.length, 1);
  return (
    <>
      <tr>
        <td className="eval-label qdev-label" rowSpan={rows}>훈련요소</td>
        <td colSpan="2" className="eval-content">{left[0] || ""}</td>
        <td colSpan="3" className="eval-content">{right[0] || ""}</td>
      </tr>
      {Array.from({ length: rows - 1 }).map((_, i) => (
        <tr key={i}>
          <td colSpan="2" className="eval-content">{left[i + 1] || ""}</td>
          <td colSpan="3" className="eval-content">{right[i + 1] || ""}</td>
        </tr>
      ))}
    </>
  );
}

/* ══════════════════════ PAGE 5 ══════════════════════ */
function Page5({ data, isEditing, draft, setDraft }) {
  const sc = data.scoring_criteria;

  function f5cSet(key, val) {
    setDraft(p => ({ ...p, f5c: { ...p.f5c, [key]: val } }));
  }
  function f5iUpdateRow(i, key, val) {
    setDraft(p => {
      const r = [...p.f5i];
      r[i] = { ...r[i], [key]: val };
      const artifact = r.reduce((s, q) => s + (Number(q.max_score) || 0), 0);
      return { ...p, f5i: r, f5c: { ...p.f5c, max_artifact: artifact } };
    });
  }
  function f5iAddRow() {
    setDraft(p => {
      const f5i = [...p.f5i, { question_text: "", criteria_range: "", max_score: 0 }];
      const artifact = f5i.reduce((s, q) => s + (Number(q.max_score) || 0), 0);
      return { ...p, f5i, f5c: { ...p.f5c, max_artifact: artifact } };
    });
  }
  function f5iDelRow(i) {
    setDraft(p => {
      const f5i = p.f5i.filter((_, idx) => idx !== i);
      const artifact = f5i.reduce((s, q) => s + (Number(q.max_score) || 0), 0);
      return { ...p, f5i, f5c: { ...p.f5c, max_artifact: artifact } };
    });
  }

  const dF5c = isEditing ? draft.f5c : null;
  const questions = isEditing ? draft.f5i : sc.questions;

  // 산출물 = 평가문항 배점 합 (자동 계산)
  const maxArtifact  = isEditing
    ? draft.f5c.max_artifact
    : sc.questions.reduce((s, q) => s + (q.score || 0), 0);
  const maxKnowledge = isEditing ? draft.f5c.max_knowledge : sc.knowledge_max;
  const maxSkill     = isEditing ? draft.f5c.max_skill     : sc.skill_max;
  const maxAttitude  = isEditing ? draft.f5c.max_attitude  : sc.attitude_max;
  const total        = maxArtifact + maxKnowledge + maxSkill + maxAttitude;
  const totalOk      = total === 100;

  const colCount = isEditing ? 4 : 3;

  return (
    <div className="eval-sheet">
      <div className="eval-page">
        <h3 className="eval-section-title">5. 평가기준 개발</h3>
        <HeaderBlock data={data} showExamInfo={false} />

        {/* 평가 기록방법 */}
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ width: 90 }} rowSpan="2">평가 기록방법</td>
              <td className="center eval-th-sub">평정법</td>
              <td className="center eval-th-sub">체크리스트</td>
              <td className="center eval-th-sub">행동기록법</td>
              <td className="center eval-th-sub" colSpan="2">일화기록법</td>
              <td className="center eval-th-sub">비고</td>
            </tr>
            <tr>
              {isEditing ? (
                <>
                  {[["rm_rating"],["rm_checklist"],["rm_behavior"],["rm_anecdote"]].map(([k], ci) => (
                    <td key={k} className="center" colSpan={ci === 3 ? 2 : 1}>
                      <input type="checkbox" checked={Boolean(dF5c[k])} onChange={e => f5cSet(k, e.target.checked ? 1 : 0)} />
                    </td>
                  ))}
                  <td></td>
                </>
              ) : (
                <>
                  <td className="center">{sc.record_method.rating ? "√" : ""}</td>
                  <td className="center">{sc.record_method.checklist ? "√" : ""}</td>
                  <td className="center">{sc.record_method.behavior ? "√" : ""}</td>
                  <td className="center" colSpan="2">{sc.record_method.anecdote ? "√" : ""}</td>
                  <td></td>
                </>
              )}
            </tr>
          </tbody>
        </table>

        {isEditing && (
          <div className="eo-edit-toolbar no-print" style={{ marginTop: 6 }}>
            <button className="eo-add-btn" onClick={f5iAddRow}>+ 평가문항 추가</button>
          </div>
        )}

        {/* 채점기준 */}
        <table className="eval-table" style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th colSpan={colCount} className="center">채점기준</th>
            </tr>
            <tr>
              <th style={{ width: 40 }}>번호</th>
              <th>평가문항</th>
              <th style={{ width: 60 }}>배점</th>
              {isEditing && <th className="no-print eo-del-col">삭제</th>}
            </tr>
          </thead>
          <tbody>
            {questions.length === 0 && isEditing && (
              <tr><td colSpan={colCount} className="center" style={{ color: "#999", padding: 12 }}>평가문항 추가 버튼을 눌러 항목을 추가하세요.</td></tr>
            )}
            {questions.map((q, idx) => (
              <tr key={idx}>
                <td className="center">{idx + 1}</td>
                <td className="eval-content" style={{ padding: 0 }}>
                  {isEditing
                    ? <>
                        <RichEditor
                          value={q.question_text}
                          onChange={val => f5iUpdateRow(idx, "question_text", val)}
                        />
                        <div style={{ paddingTop: 5, paddingBottom: 5, borderTop: "1px solid #e2e8f0", background: "#f8fafc" }}>
                          <div style={{ fontSize: 12, color: "#475569", marginBottom: 4, paddingLeft: 8 }}>채점기준</div>
                          <AutoResizeTextarea
                            value={q.criteria_range}
                            onChange={e => f5iUpdateRow(idx, "criteria_range", e.target.value)}
                            style={{ width: "100%", padding: "3px 6px", border: "1px solid #cbd5e1", borderLeft: "none", borderRight: "none", borderRadius: 0, fontSize: 12, boxSizing: "border-box", minHeight: 56 }}
                          />
                        </div>
                      </>
                    : <div style={{ padding: "4px 8px" }}>
                        <span className="eval-html-view" dangerouslySetInnerHTML={{ __html: q.text || "" }} />
                        {q.criteria && (
                          <div className="q4-criteria-block">
                            <span className="q4-criteria-label">채점기준</span>
                            <ol className="q4-criteria-list">
                              {q.criteria.split("\n").filter(l => l.trim()).map((line, li) => (
                                <li key={li}>{line}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>}
                </td>
                <td className="center">
                  {isEditing
                    ? <input className="eo-edit-num" type="number" value={q.max_score} onChange={e => f5iUpdateRow(idx, "max_score", Number(e.target.value))} />
                    : (q.score ?? "")}
                </td>
                {isEditing && (
                  <td className="no-print center">
                    <button className="eo-del-btn" onClick={() => f5iDelRow(idx)}>✕</button>
                  </td>
                )}
              </tr>
            ))}
            <tr><td colSpan={colCount} style={{ height: 8 }}></td></tr>

            {/* 산출물: 평가문항 배점 합 — 자동 계산, 읽기 전용 */}
            <tr>
              <td className="eval-content right-align" colSpan="2">산출물 점수 (평가문항 배점 합) :</td>
              <td className="center">
                {isEditing
                  ? <span style={{ fontWeight: 700, color: "#c05820", fontSize: 13 }}>{maxArtifact}</span>
                  : maxArtifact}
              </td>
              {isEditing && <td className="no-print center" style={{ fontSize: 9, color: "#94a3b8" }}>자동</td>}
            </tr>

            {/* 지식 */}
            <tr>
              <td className="eval-content right-align" colSpan="2">지식 :</td>
              <td className="center">
                {isEditing
                  ? <input className="eo-edit-num" type="number" min={0} value={maxKnowledge} onChange={e => f5cSet("max_knowledge", Number(e.target.value))} />
                  : maxKnowledge}
              </td>
              {isEditing && <td className="no-print"></td>}
            </tr>

            {/* 기술 */}
            <tr>
              <td className="eval-content right-align" colSpan="2">기술 :</td>
              <td className="center">
                {isEditing
                  ? <input className="eo-edit-num" type="number" min={0} value={maxSkill} onChange={e => f5cSet("max_skill", Number(e.target.value))} />
                  : maxSkill}
              </td>
              {isEditing && <td className="no-print"></td>}
            </tr>

            {/* 태도 */}
            <tr>
              <td className="eval-content right-align" colSpan="2">태도 :</td>
              <td className="center">
                {isEditing
                  ? <input className="eo-edit-num" type="number" min={0} value={maxAttitude} onChange={e => f5cSet("max_attitude", Number(e.target.value))} />
                  : maxAttitude}
              </td>
              {isEditing && <td className="no-print"></td>}
            </tr>

            <tr><td colSpan={colCount} style={{ height: 8 }}></td></tr>

            {/* 합계 */}
            <tr>
              <td colSpan="2" className="center"><strong>합계</strong></td>
              <td className="center">
                <strong style={{ color: isEditing ? (totalOk ? "#1a7a1a" : "#b00020") : "#000" }}>
                  {total}
                </strong>
                {isEditing && !totalOk && (
                  <div style={{ fontSize: 9, color: "#b00020", marginTop: 2, whiteSpace: "nowrap" }}>
                    ※ {total > 100 ? `${total - 100}점 초과` : `${100 - total}점 부족`}
                  </div>
                )}
              </td>
              {isEditing && <td className="no-print"></td>}
            </tr>
          </tbody>
        </table>

        {/* 평가시 유의사항 */}
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ width: 90, verticalAlign: "top" }}>평가시 유의사항</td>
              <td className="eval-content eval-pre">
                {isEditing
                  ? <textarea className="eo-edit-ta" rows={3} value={draft.f5c.eval_notes} onChange={e => f5cSet("eval_notes", e.target.value)} />
                  : sc.evaluation_notes.join("\n")}
              </td>
            </tr>
          </tbody>
        </table>

        {/* 성취기준 */}
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ width: 90 }} rowSpan="3">성취기준</td>
              <td colSpan="6" className="eval-content">
                {isEditing
                  ? <input className="eo-edit-input" value={draft.f5c.achievement_desc} onChange={e => f5cSet("achievement_desc", e.target.value)} />
                  : sc.achievement_criteria}
              </td>
            </tr>
            <tr>
              <td className="eval-label center">점수구간</td>
              <td className="center">90~100점</td><td className="center">80~89점</td>
              <td className="center">70~79점</td><td className="center">60~69점</td>
              <td className="center">60점 미만</td>
            </tr>
            <tr>
              <td className="eval-label center">성취수준<br />환산</td>
              <td className="center"><strong>5</strong></td><td className="center"><strong>4</strong></td>
              <td className="center"><strong>3</strong></td><td className="center"><strong>2</strong></td>
              <td className="center"><strong>1</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGE 6 ══════════════════════ */
function Page6({ data, isEditing, draft, setDraft }) {
  const mp = data.model_performance;

  function f6Set(key, val) {
    setDraft(p => ({ ...p, f6: { ...p.f6, [key]: val } }));
  }

  return (
    <div className="eval-sheet">
      <div className="eval-page">
        <h3 className="eval-section-title">6. 모범 수행결과 개발</h3>
        <HeaderBlock data={data} showExamInfo={false} />
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ width: 90, height: 300, verticalAlign: "top" }}>결과</td>
              <td className="eval-content center attach-note-cell">
                {isEditing
                  ? <textarea className="eo-edit-ta" rows={10} style={{ minHeight: 180 }} value={draft.f6.result} onChange={e => f6Set("result", e.target.value)} />
                  : (mp.result === "별도첨부" ? <span className="attach-note">별도첨부</span> : mp.result)}
              </td>
            </tr>
            <tr>
              <td className="eval-label" rowSpan="2">과제물제출<br />및 보관</td>
              <td>
                <table className="eval-table inner-table"><tbody>
                  <tr>
                    <td className="eval-label" style={{ width: 90 }}>제출물</td>
                    <td className="eval-content">
                      {isEditing
                        ? <input className="eo-edit-input" value={draft.f6.submission} onChange={e => f6Set("submission", e.target.value)} />
                        : mp.submission}
                    </td>
                  </tr>
                </tbody></table>
              </td>
            </tr>
            <tr>
              <td>
                <table className="eval-table inner-table"><tbody>
                  <tr>
                    <td className="eval-label" style={{ width: 90 }}>평가자료<br />보관방법</td>
                    <td className="eval-content">
                      {isEditing
                        ? <input className="eo-edit-input" value={draft.f6.storage_url} onChange={e => f6Set("storage_url", e.target.value)} />
                        : mp.storage_method}
                    </td>
                  </tr>
                </tbody></table>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGE 7 ══════════════════════ */
function Page7({ data }) {
  return (
    <div className="eval-sheet">
      <div className="eval-page">
        <h3 className="eval-section-title">7. 평가 증빙자료(답안지)</h3>
        <HeaderBlock data={data} showExamInfo={true} />
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ height: 400, verticalAlign: "middle", textAlign: "center" }}>별도첨부</td>
              <td className="eval-content attach-note-cell center"><span className="attach-note">별도첨부</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGE 8 ══════════════════════ */
function Page8({ data, trainees, scores }) {
  const roundNum = data.round_num;
  return (
    <div className="eval-sheet">
      <div className="eval-page">
        <h3 className="eval-section-title">8. 훈련 성적표</h3>
        <HeaderBlock data={data} showExamInfo={true} />
        <table className="eval-table grade-sheet-table" style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <th style={{ width: 40 }}>번호</th>
              <th style={{ width: 70 }}>성명</th>
              <th>평가의견</th>
              <th style={{ width: 80 }}>능력단위<br />점수</th>
              <th style={{ width: 60 }}>성취수준</th>
              <th style={{ width: 70 }}>Pass/Fail</th>
            </tr>
          </thead>
          <tbody>
            {trainees.map((t, idx) => {
              const entry = scores[t.id]?.[roundNum];
              const sc = entry?.score;
              const lvl = entry?.achievement_level ?? deriveLevel(sc);
              const pf = entry?.pass_fail ?? (sc != null ? (sc >= 60 ? "PASS" : "FAIL") : "");
              return (
                <tr key={t.id} style={{ height: 32 }}>
                  <td className="center">{idx + 1}</td>
                  <td className="center">{t.name}</td>
                  <td className="eval-content">{entry?.instructor_comment || ""}</td>
                  <td className="center">{sc ?? ""}</td>
                  <td className="center">{lvl ?? ""}</td>
                  <td className={`center ${pf === "PASS" ? "pass" : pf === "FAIL" ? "fail" : ""}`}>{pf}</td>
                </tr>
              );
            })}
            {Array.from({ length: Math.max(0, 15 - trainees.length) }).map((_, i) => (
              <tr key={`e-${i}`} style={{ height: 28 }}><td></td><td></td><td></td><td></td><td></td><td></td></tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan="6" className="eval-label" style={{ textAlign: "left", paddingLeft: 8 }}>재평가 대상자</td></tr>
            <tr style={{ height: 36 }}><td colSpan="6" className="eval-content"></td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGE 9 ══════════════════════ */
function Page9({ data, trainees, scores, selectedTraineeId }) {
  const trainee = trainees.find(t => t.id === selectedTraineeId);
  const roundNum = data.round_num;
  const entry = scores[selectedTraineeId]?.[roundNum];
  const sc = data.scoring_criteria;
  const totalScore = entry?.score ?? "";

  return (
    <div className="eval-sheet">
      <div className="eval-page">
        <h3 className="eval-section-title">9. 과제 채점표</h3>
        <HeaderBlock data={data} showExamInfo={true} examinee={trainee?.name ?? ""} />
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ width: 90 }} rowSpan="2">평가 기록방법</td>
              <td className="center eval-th-sub">평정법</td>
              <td className="center eval-th-sub">체크리스트</td>
              <td className="center eval-th-sub">행동기록법</td>
              <td className="center eval-th-sub" colSpan="2">일화기록법</td>
              <td className="center eval-th-sub">비고</td>
            </tr>
            <tr>
              <td className="center">{sc.record_method.rating ? "√" : ""}</td>
              <td className="center">{sc.record_method.checklist ? "√" : ""}</td>
              <td className="center">{sc.record_method.behavior ? "√" : ""}</td>
              <td className="center" colSpan="2">{sc.record_method.anecdote ? "√" : ""}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <table className="eval-table" style={{ marginTop: 8 }}>
          <thead>
            <tr>
              <td className="eval-label" style={{ width: 90 }} rowSpan={sc.questions.length + 8}>채점기준</td>
              <th colSpan="4" className="center-th">평가문항</th>
              <th style={{ width: 60 }}>기준</th>
              <th style={{ width: 60 }} className="student-score-col">배점</th>
            </tr>
          </thead>
          <tbody>
            {sc.questions.map((q, idx) => (
              <tr key={idx}>
                <td className="eval-content" colSpan="4">{q.text}</td>
                <td className="center">{q.criteria}</td>
                <td className="center student-score">{q.score ?? ""}</td>
              </tr>
            ))}
            <tr><td colSpan="4"></td><td></td><td></td></tr>
            <tr><td colSpan="4" className="right-align">(배점 합 * 0.6)산출물 점수 :</td><td className="center">{sc.artifact_score_max}</td><td className="center student-score">{entry?.score_artifact ?? ""}</td></tr>
            <tr><td colSpan="4" className="right-align">지식 :</td><td className="center">{sc.knowledge_max}</td><td className="center student-score">{entry?.score_knowledge ?? ""}</td></tr>
            <tr><td colSpan="4" className="right-align">기술 :</td><td className="center">{sc.skill_max}</td><td className="center student-score">{entry?.score_skill ?? ""}</td></tr>
            <tr><td colSpan="4" className="right-align">태도 :</td><td className="center">{sc.attitude_max}</td><td className="center student-score">{entry?.score_attitude ?? ""}</td></tr>
            <tr><td colSpan="4"></td><td></td><td></td></tr>
            <tr><td colSpan="4" className="right-align"><strong>합계 :</strong></td><td></td><td className="center student-score"><strong>{totalScore}</strong></td></tr>
          </tbody>
        </table>
        <table className="eval-table" style={{ marginTop: 8 }}>
          <tbody>
            <tr>
              <td className="eval-label" style={{ width: 90, height: 80, verticalAlign: "top" }}>교수자 의견</td>
              <td className="eval-content">{entry?.instructor_comment || ""}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ══════════════════════ PAGE 10 ══════════════════════ */
function Page10({ subjects, trainees, scores }) {
  const gradeSummary = useMemo(() => {
    const summaries = {};
    trainees.forEach(t => {
      const tScores = scores[t.id] ?? {};
      const vals = subjects.map(s => tScores[s.round_num]?.score).filter(v => v != null);
      const total = vals.reduce((a, b) => a + b, 0);
      const isDropout = t.trainingStatus === "중도탈락";
      const n = subjects.length || 1;
      summaries[t.id] = {
        total: vals.length > 0 ? parseFloat(total.toFixed(2)) : null,
        avg:   isDropout ? null : vals.length > 0 ? parseFloat((total / n).toFixed(3)) : null,
        isDropout,
      };
    });
    const active = Object.entries(summaries)
      .filter(([, s]) => !s.isDropout && s.avg != null)
      .sort(([, a], [, b]) => b.avg - a.avg);
    active.forEach(([id], idx) => { summaries[id].rank = idx + 1; });
    return summaries;
  }, [trainees, scores, subjects]);

  return (
    <div className="eval-sheet comprehensive-sheet">
      <div className="eval-page">
        <div className="comp-header">
          <div className="comp-title">◐ 종 합 성 적 표 ◑</div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="eval-table comp-grade-table">
            <thead>
              <tr>
                <th>차수</th>
                <th>시험일자</th>
                <th>교과목</th>
                <th>NCS 능력단위</th>
                {trainees.map(t => (
                  <th key={t.id} className={t.trainingStatus === "중도탈락" ? "col-dropout" : ""}>
                    {t.name}
                    {t.trainingStatus === "중도탈락" && <span className="dropout-badge">탈</span>}
                  </th>
                ))}
                <th>교과 평균</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map(sub => {
                const rowVals = trainees.map(t => scores[t.id]?.[sub.round_num]?.score).filter(v => v != null);
                const avg = rowVals.length > 0 ? (rowVals.reduce((a,b)=>a+b,0)/rowVals.length).toFixed(1) : "-";
                return (
                  <tr key={sub.id}>
                    <td className="center">{sub.round_num}차</td>
                    <td className="center">{sub.exam_date || "-"}</td>
                    <td>{sub.name}</td>
                    <td className="center">{sub.ncs_unit_name || "-"}</td>
                    {trainees.map(t => {
                      const sc = scores[t.id]?.[sub.round_num]?.score;
                      return (
                        <td key={t.id} className={`center${t.trainingStatus==="중도탈락"?" col-dropout":""}`}>
                          {sc != null ? sc : (t.trainingStatus==="중도탈락" ? "결시" : "-")}
                        </td>
                      );
                    })}
                    <td className="center">{avg}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="grade-status-row">
                <td colSpan="4" className="center">상태</td>
                {trainees.map(t => (
                  <td key={t.id} className={`center ${t.trainingStatus==="중도탈락"?"fail":"pass"}`}>
                    {t.trainingStatus}
                  </td>
                ))}
                <td></td>
              </tr>
              <tr className="grade-sum-row">
                <td colSpan="4" className="center">총점</td>
                {trainees.map(t => { const s=gradeSummary[t.id]; return <td key={t.id} className="center">{s?.total??"-"}</td>; })}
                <td></td>
              </tr>
              <tr className="grade-avg-row">
                <td colSpan="4" className="center">평균점수</td>
                {trainees.map(t => { const s=gradeSummary[t.id]; return <td key={t.id} className="center">{s?.avg??"-"}</td>; })}
                <td></td>
              </tr>
              <tr className="grade-rank-row">
                <td colSpan="4" className="center">순위</td>
                {trainees.map(t => { const s=gradeSummary[t.id]; return <td key={t.id} className="center">{s?.rank??"-"}</td>; })}
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════ 답안 채점 (ExamGrading) ══════════════════════ */
function ExamGrading({ subjectId, ncsUnitId }) {
  const [examData, setExamData] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTrainee, setSelectedTrainee] = useState(null);
  const [scoreDraft, setScoreDraft] = useState({}); // { answerId: { score, comment } }
  const [saving, setSaving] = useState({});
  const [linkCopied, setLinkCopied] = useState(false);

  const ncsParam = ncsUnitId ? `?ncs=${ncsUnitId}` : "";
  const examUrl = `${window.location.origin}/exam/${subjectId}${ncsParam}`;

  useEffect(() => {
    if (!subjectId) return;
    setLoading(true);
    setSelectedTrainee(null);
    setScoreDraft({});
    Promise.all([
      api.get(`/exam/${subjectId}${ncsParam}`),
      api.get(`/exam/${subjectId}/submissions${ncsParam}`),
    ]).then(([re, rs]) => {
      setExamData(re.data);
      setSubmissions(rs.data);
      if (rs.data.length > 0) setSelectedTrainee(rs.data[0].trainee_id);
    }).catch(() => {})
    .finally(() => setLoading(false));
  }, [subjectId, ncsUnitId]);

  function copyLink() {
    navigator.clipboard.writeText(examUrl).then(() => {
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    });
  }

  async function saveScore(answerId) {
    const d = scoreDraft[answerId];
    if (!d) return;
    setSaving(prev => ({ ...prev, [answerId]: true }));
    try {
      await api.put(`/exam/answers/${answerId}/score`, { score: d.score, comment: d.comment });
      setSubmissions(prev => prev.map(t => ({
        ...t,
        answers: t.answers.map(a => a.id === answerId ? { ...a, score: d.score, comment: d.comment } : a),
      })));
      setScoreDraft(prev => { const n = { ...prev }; delete n[answerId]; return n; });
    } catch { alert("저장 실패"); }
    finally { setSaving(prev => ({ ...prev, [answerId]: false })); }
  }

  function initDraft(answerId, score, comment) {
    setScoreDraft(prev => ({
      ...prev,
      [answerId]: { score: score ?? "", comment: comment ?? "" },
    }));
  }

  if (!subjectId) return null;
  if (loading) return <p style={{ padding: 20 }}>불러오는 중...</p>;

  const questions = examData?.questions || [];
  const selected = submissions.find(t => t.trainee_id === selectedTrainee);

  return (
    <div className="eg-wrap">
      {/* 시험 링크 공유 */}
      <div className="eg-link-box">
        <div className="eg-link-label">시험 링크 (훈련생에게 공유)</div>
        <div className="eg-link-row">
          <span className="eg-link-url">{examUrl}</span>
          <button className={`eg-link-copy ${linkCopied ? "copied" : ""}`} onClick={copyLink}>
            {linkCopied ? "✔ 복사됨" : "링크 복사"}
          </button>
          <a className="eg-link-open" href={examUrl} target="_blank" rel="noreferrer">열기</a>
        </div>
      </div>

      {/* 제출 현황 */}
      <div className="eg-status-bar">
        <span className="eg-status-title">제출 현황</span>
        <span className="eg-status-count">
          {submissions.filter(t => t.submitted).length} / {submissions.length}명 제출
        </span>
        {submissions.length === 0 && (
          <span style={{ color: "#94a3b8", fontSize: 12, marginLeft: 8 }}>아직 제출된 답안이 없습니다.</span>
        )}
      </div>

      {submissions.length > 0 && (
        <div className="eg-main">
          {/* 훈련생 목록 탭 */}
          <div className="eg-trainee-list">
            {submissions.map(t => (
              <button
                key={t.trainee_id}
                className={`eg-trainee-btn ${selectedTrainee === t.trainee_id ? "active" : ""}`}
                onClick={() => setSelectedTrainee(t.trainee_id)}
              >
                <span className="eg-trainee-name">{t.trainee_name}</span>
                <span className={`eg-trainee-badge ${t.submitted ? "submitted" : "draft"}`}>
                  {t.submitted ? "제출" : "임시저장"}
                </span>
              </button>
            ))}
          </div>

          {/* 답안 채점 영역 */}
          {selected && (
            <div className="eg-answers">
              <div className="eg-answers-header">
                <strong>{selected.trainee_name}</strong>
                <span className={`eg-trainee-badge ${selected.submitted ? "submitted" : "draft"}`}>
                  {selected.submitted ? `제출 완료 ${selected.submitted_at}` : "임시저장"}
                </span>
              </div>

              {questions.map(q => {
                const ans = selected.answers.find(a => a.question_idx === q.idx);
                if (!ans) return (
                  <div key={q.idx} className="eg-answer-card">
                    <div className="eg-ans-q-header">
                      <span className="eg-ans-q-num">문항 {q.idx + 1}</span>
                      <span className="eg-ans-q-score">만점 {q.max_score}점</span>
                    </div>
                    <div className="eg-ans-q-text eval-html-view" dangerouslySetInnerHTML={{ __html: q.text }} />
                    <div className="eg-ans-empty">답안 없음</div>
                  </div>
                );
                const draft = scoreDraft[ans.id];
                const curScore = draft ? draft.score : (ans.score ?? "");
                const curComment = draft ? draft.comment : (ans.comment ?? "");
                const isDirty = Boolean(draft);
                return (
                  <div key={q.idx} className="eg-answer-card">
                    <div className="eg-ans-q-header">
                      <span className="eg-ans-q-num">문항 {q.idx + 1}</span>
                      <span className="eg-ans-q-score">만점 {q.max_score}점</span>
                    </div>
                    <div className="eg-ans-q-text eval-html-view" dangerouslySetInnerHTML={{ __html: q.text }} />
                    {q.criteria && (
                      <div className="eg-ans-criteria">채점기준: {q.criteria}</div>
                    )}

                    {/* 훈련생 답안 */}
                    <div className="eg-ans-label">답안</div>
                    {ans.answer_html
                      ? <div className="eg-ans-html eval-html-view" dangerouslySetInnerHTML={{ __html: ans.answer_html }} />
                      : <div className="eg-ans-empty">작성된 답안 없음</div>
                    }

                    {/* 첨부파일 */}
                    {ans.file_urls.length > 0 && (
                      <div className="eg-ans-files">
                        <span className="eg-ans-files-label">첨부파일</span>
                        {ans.file_urls.map(url => {
                          const ext = (url||"").split(".").pop().toLowerCase();
                          const isImg = ["jpg","jpeg","png","gif","webp","svg"].includes(ext);
                          const isPdf = ext === "pdf";
                          const raw = (url||"").split("/").pop();
                          const m = raw.match(/^att_\d+_(.+)$/);
                          const name = m ? m[1] : raw;
                          return (
                            <a
                              key={url}
                              className="eg-ans-file-btn"
                              href={`${url}`}
                              target="_blank"
                              rel="noreferrer"
                              download={!isImg && !isPdf}
                            >
                              {isImg ? "🖼" : isPdf ? "📄" : "📎"} {name}
                            </a>
                          );
                        })}
                      </div>
                    )}

                    {/* 채점 */}
                    <div className="eg-score-area">
                      <label className="eg-score-label">점수</label>
                      <input
                        className="eg-score-input"
                        type="number"
                        min="0"
                        max={q.max_score}
                        value={curScore}
                        onChange={e => initDraft(ans.id, e.target.value === "" ? null : Number(e.target.value), curComment)}
                        placeholder="점수"
                      />
                      <span className="eg-score-max">/ {q.max_score}</span>
                      <label className="eg-score-label" style={{ marginLeft: 12 }}>코멘트</label>
                      <input
                        className="eg-comment-input"
                        type="text"
                        value={curComment}
                        onChange={e => initDraft(ans.id, curScore === "" ? null : Number(curScore), e.target.value)}
                        placeholder="채점 코멘트 (선택)"
                      />
                      <button
                        className={`eg-save-btn ${isDirty ? "dirty" : ""}`}
                        disabled={!isDirty || saving[ans.id]}
                        onClick={() => saveScore(ans.id)}
                      >
                        {saving[ans.id] ? "저장 중..." : "저장"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
