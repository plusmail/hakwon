import { useEffect, useRef, useState } from "react";
import axios from "axios";
import evalData from "./evalOverviewData.json";
import SubjectFormEditor from "./SubjectFormEditor";

const api = axios.create({ baseURL: "http://localhost:4000/api" });

export const NCS_EVAL_METHODS = [
  "포트폴리오",
  "문제해결시나리오",
  "서술형시험",
  "사례연구",
  "평가자 질문",
  "평가자 체크리스트",
  "피평가자 체크리스트",
  "일지/저널",
  "역할연기",
  "구두발표",
  "작업장평가",
];
const EVAL_METHODS = NCS_EVAL_METHODS;

const blankForm = {
  round_num: 1,
  name: "",
  is_ncs: false,
  ncs_unit_name: "",
  ncs_unit_code: "",
  eval_method: "",
  question_count: 0,
  eval_hours: 2,
  max_score: 100,
  exam_date: "",
  examiner: "",
  row_color: "#ffffff",
  sort_order: 0,
  elements: []
};

export default function SubjectManager({ courseId }) {
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formSubject, setFormSubject] = useState(null);
  const [form, setForm] = useState(blankForm);
  const [msg, setMsg] = useState("");
  const [importing, setImporting] = useState(false);
  const [expandedIds, setExpandedIds] = useState(new Set());
  const dragIdx = useRef(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);

  async function fetchSubjects() {
    setLoading(true);
    try {
      const url = courseId ? `/subjects?course_id=${courseId}` : "/subjects";
      const { data } = await api.get(url);
      setSubjects(data);
    } catch (_) {}
    finally { setLoading(false); }
  }

  useEffect(() => { fetchSubjects(); }, [courseId]);

  function startNew() {
    setEditingId("new");
    setForm({ ...blankForm, sort_order: subjects.length });
    setMsg("");
  }

  function startEdit(sub) {
    setEditingId(sub.id);
    setForm({
      round_num: sub.round_num,
      name: sub.name,
      is_ncs: Boolean(sub.is_ncs),
      ncs_unit_name: sub.ncs_unit_name || "",
      ncs_unit_code: sub.ncs_unit_code || "",
      eval_method: sub.eval_method || "",
      question_count: sub.question_count || 0,
      eval_hours: sub.eval_hours || 2,
      max_score: sub.max_score || 100,
      exam_date: sub.exam_date || "",
      examiner: sub.examiner || "",
      row_color: sub.row_color || "#ffffff",
      sort_order: sub.sort_order || 0,
      elements: (sub.elements || []).map(e => e.name || e)
    });
    setMsg("");
  }

  function cancelEdit() {
    setEditingId(null);
    setMsg("");
  }

  function setField(key, val) {
    setForm(p => ({ ...p, [key]: val }));
  }

  function addElement() {
    setForm(p => ({ ...p, elements: [...p.elements, ""] }));
  }

  function updateElement(i, val) {
    setForm(p => {
      const els = [...p.elements];
      els[i] = val;
      return { ...p, elements: els };
    });
  }

  function removeElement(i) {
    setForm(p => ({ ...p, elements: p.elements.filter((_, idx) => idx !== i) }));
  }

  async function handleSave(e) {
    e.preventDefault();
    setMsg("");
    const payload = {
      ...form,
      is_ncs: form.is_ncs ? 1 : 0,
      elements: form.elements.filter(el => el.trim()).map(name => ({ name })),
      course_id: courseId
    };
    try {
      if (editingId === "new") {
        await api.post("/subjects", payload);
        setMsg("교과목이 등록되었습니다.");
      } else {
        await api.put(`/subjects/${editingId}`, payload);
        setMsg("교과목이 수정되었습니다.");
      }
      fetchSubjects();
      setEditingId(null);
    } catch (err) {
      setMsg(err.response?.data?.message || "저장에 실패했습니다.");
    }
  }

  async function handleDelete(id, name) {
    if (!window.confirm(`"${name}" 교과목을 삭제하시겠습니까?`)) return;
    try {
      await api.delete(`/subjects/${id}`);
      fetchSubjects();
    } catch (err) {
      setMsg(err.response?.data?.message || "삭제에 실패했습니다.");
    }
  }

  function toggleExpand(id) {
    setExpandedIds(p => {
      const next = new Set(p);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function handleDragStart(idx) {
    dragIdx.current = idx;
  }

  function handleDragOver(e, idx) {
    e.preventDefault();
    if (dragIdx.current === null || dragIdx.current === idx) return;
    setDragOverIdx(idx);
    setSubjects(prev => {
      const arr = [...prev];
      const [moved] = arr.splice(dragIdx.current, 1);
      arr.splice(idx, 0, moved);
      dragIdx.current = idx;
      return arr;
    });
  }

  async function handleDragEnd() {
    setDragOverIdx(null);
    dragIdx.current = null;
    try {
      await api.patch("/subjects/reorder", {
        items: subjects.map((s, i) => ({ id: s.id, sort_order: i })),
      });
    } catch {}
  }

  async function importFromExcel() {
    if (!window.confirm(`엑셀 파싱 데이터에서 ${evalData.length}개 교과목을 가져오시겠습니까?\n기존 교과목이 있으면 중복 추가될 수 있습니다.`)) return;
    setImporting(true);
    try {
      const payload = evalData.map(d => ({
        round_num: d.round_num,
        name: d.subject_name,
        is_ncs: 0,
        ncs_unit: d.ncs_unit || "",
        eval_method: "포트폴리오",
        question_count: d.scoring_criteria?.questions?.length || 0,
        eval_hours: 2,
        max_score: 100,
        exam_date: d.exam_date || "",
        examiner: "",
        sort_order: d.round_num,
        course_id: courseId,
        form1: {
          training_goals: d.training_goals || "",
          equipment: d.equipment || "",
          eval_considerations: d.evaluation_considerations || "",
          area_knowledge: 0,
          area_skill: 1,
          area_attitude: 0
        }
      }));
      const { data } = await api.post("/subjects/import-from-excel", { subjects: payload });
      setMsg(`${data.created}개 교과목을 가져왔습니다.`);
      fetchSubjects();
    } catch (err) {
      setMsg(err.response?.data?.message || "가져오기에 실패했습니다.");
    }
    setImporting(false);
  }

  if (formSubject) {
    return (
      <SubjectFormEditor
        subjectId={formSubject.id}
        subjectName={formSubject.name}
        ncsUnitCode={formSubject.ncs_unit_code}
        ncsUnitName={formSubject.ncs_unit_name}
        onBack={() => setFormSubject(null)}
        courseId={courseId}
      />
    );
  }

  if (editingId !== null) {
    return (
      <div className="subj-editor">
        <div className="subj-editor-head">
          <h3>{editingId === "new" ? "교과목 등록" : "교과목 수정"}</h3>
          <button type="button" className="secondary" onClick={cancelEdit}>← 목록으로</button>
        </div>
        <form onSubmit={handleSave}>
          <div className="subj-form-grid">
            <label>
              차수
              <input type="number" min="0" value={form.round_num}
                onChange={e => setField("round_num", Number(e.target.value))} />
            </label>
            <label className="subj-col-wide">
              교과목명 *
              <input required value={form.name}
                onChange={e => setField("name", e.target.value)} />
            </label>
            <label>
              평가방법
              <select value={form.eval_method} onChange={e => setField("eval_method", e.target.value)}>
                <option value="">-- 선택 --</option>
                {EVAL_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
            <label>
              문항수
              <input type="number" min="0" value={form.question_count}
                onChange={e => setField("question_count", Number(e.target.value))} />
            </label>
            <label>
              평가시간(시)
              <input type="number" min="0" step="0.5" value={form.eval_hours}
                onChange={e => setField("eval_hours", Number(e.target.value))} />
            </label>
            <label>
              만점
              <input type="number" min="0" value={form.max_score}
                onChange={e => setField("max_score", Number(e.target.value))} />
            </label>
            <label>
              평가일
              <input type="date" value={form.exam_date}
                onChange={e => setField("exam_date", e.target.value)} />
            </label>
            <label>
              평가자
              <input value={form.examiner}
                onChange={e => setField("examiner", e.target.value)} />
            </label>
            <label>
              정렬순서
              <input type="number" min="0" value={form.sort_order}
                onChange={e => setField("sort_order", Number(e.target.value))} />
            </label>
            <label>
              행 색상
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="color" value={form.row_color}
                  onChange={e => setField("row_color", e.target.value)}
                  style={{ width: 40, height: 34, padding: 2, border: "1px solid #bbb", borderRadius: 4 }} />
                <span style={{ fontSize: 12, color: "#666" }}>{form.row_color}</span>
              </div>
            </label>
          </div>

          <div className="subj-ncs-row">
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
              <input type="checkbox" checked={form.is_ncs}
                onChange={e => setField("is_ncs", e.target.checked)} />
              NCS 능력단위 연계
            </label>
            {form.is_ncs && (
              <div className="subj-form-grid" style={{ marginTop: 8 }}>
                <label className="subj-col-wide">
                  NCS 능력단위명
                  <input value={form.ncs_unit_name}
                    onChange={e => setField("ncs_unit_name", e.target.value)} />
                </label>
                <label>
                  NCS 능력단위코드
                  <input value={form.ncs_unit_code}
                    onChange={e => setField("ncs_unit_code", e.target.value)} />
                </label>
              </div>
            )}
          </div>

          <div className="subj-elements-section">
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <strong>훈련요소 목록</strong>
              <button type="button" onClick={addElement} style={{ padding: "2px 10px", fontSize: 12 }}>+ 추가</button>
            </div>
            {form.elements.length === 0 && (
              <p style={{ color: "#999", fontSize: 13 }}>훈련요소가 없습니다.</p>
            )}
            {form.elements.map((el, i) => (
              <div key={i} className="subj-element-row">
                <span style={{ fontSize: 12, color: "#888", minWidth: 20 }}>{i + 1}.</span>
                <input
                  value={el}
                  onChange={e => updateElement(i, e.target.value)}
                  placeholder="훈련요소명 입력"
                />
                <button type="button" className="danger" onClick={() => removeElement(i)}
                  style={{ padding: "2px 8px", fontSize: 12 }}>✕</button>
              </div>
            ))}
          </div>

          {msg && <p style={{ color: msg.includes("실패") ? "#b00020" : "#0b6b17", marginTop: 8 }}>{msg}</p>}

          <div className="actions" style={{ marginTop: 14 }}>
            <button type="submit">{editingId === "new" ? "등록" : "수정 저장"}</button>
            <button type="button" className="secondary" onClick={cancelEdit}>취소</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="subj-manager">
      <div className="subj-list-head">
        <h3>교과목 관리</h3>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={startNew}>+ 새 교과목</button>
          <button
            className="secondary"
            onClick={importFromExcel}
            disabled={importing}
            title="evalOverviewData.json 데이터에서 교과목 자동 생성"
          >
            {importing ? "가져오는 중..." : "엑셀 데이터 가져오기"}
          </button>
        </div>
      </div>

      {msg && <p style={{ color: msg.includes("실패") ? "#b00020" : "#0b6b17", marginBottom: 8 }}>{msg}</p>}

      {loading ? (
        <p>불러오는 중...</p>
      ) : subjects.length === 0 ? (
        <p style={{ color: "#aaa", padding: "20px 0" }}>등록된 교과목이 없습니다.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {subjects.map((sub, idx) => {
            const expanded = expandedIds.has(sub.id);
            const isDragging = dragOverIdx === idx;
            return (
              <div
                key={sub.id}
                draggable
                onDragStart={() => handleDragStart(idx)}
                onDragOver={e => handleDragOver(e, idx)}
                onDragEnd={handleDragEnd}
                style={{
                  border: `2px solid ${isDragging ? "#4263eb" : "#dee2e6"}`,
                  borderRadius: 8,
                  background: sub.row_color !== "#ffffff" ? sub.row_color + "22" : "#fff",
                  overflow: "hidden",
                  boxShadow: isDragging ? "0 4px 16px rgba(66,99,235,0.25)" : "0 1px 3px rgba(0,0,0,0.06)",
                  opacity: dragIdx.current === idx ? 0.5 : 1,
                  transition: "box-shadow 0.15s",
                }}
              >
                {/* ── 교과목 헤더 행 ── */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px" }}>
                  {/* 드래그 핸들 */}
                  <span
                    title="드래그하여 순서 변경"
                    style={{ cursor: "grab", fontSize: 16, color: "#adb5bd", flexShrink: 0, lineHeight: 1, userSelect: "none" }}
                  >⠿</span>

                  {/* 순서번호 */}
                  <span style={{ fontSize: 12, color: "#868e96", minWidth: 28, textAlign: "center", background: "#f1f3f5", borderRadius: 12, padding: "1px 6px" }}>
                    {idx + 1}
                  </span>

                  {/* 차수 */}
                  <span style={{ fontSize: 12, color: "#495057", minWidth: 28, flexShrink: 0 }}>{sub.round_num}차</span>

                  {/* 색상 바 */}
                  <span style={{ width: 6, height: 32, background: sub.row_color, borderRadius: 3, flexShrink: 0, border: "1px solid #dee2e6" }} />

                  {/* 교과목명 */}
                  <span style={{ fontWeight: 700, fontSize: 14, flex: 1, color: "#212529", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {sub.name}
                  </span>

                  {/* 평가방법 */}
                  {sub.eval_method && (
                    <span style={{ fontSize: 11, padding: "2px 8px", background: "#e7f5ff", color: "#1971c2", borderRadius: 12, flexShrink: 0 }}>
                      {sub.eval_method}
                    </span>
                  )}

                  {/* 평가일 */}
                  {sub.exam_date && (
                    <span style={{ fontSize: 11, color: "#868e96", flexShrink: 0 }}>{sub.exam_date}</span>
                  )}

                  {/* 평가자 */}
                  {sub.examiner && (
                    <span style={{ fontSize: 11, color: "#495057", flexShrink: 0 }}>{sub.examiner}</span>
                  )}

                  {/* NCS 뱃지 */}
                  {sub.is_ncs ? (
                    <span style={{ fontSize: 10, padding: "1px 6px", background: "#ebfbee", color: "#2f9e44", borderRadius: 10, fontWeight: 700, flexShrink: 0 }}>NCS</span>
                  ) : null}

                  {/* 펼치기 버튼 */}
                  <button
                    onClick={() => toggleExpand(sub.id)}
                    style={{ background: "none", border: "none", cursor: "pointer", fontSize: 13, color: "#868e96", padding: "2px 4px", flexShrink: 0 }}
                    title="능력단위 및 훈련요소 보기"
                  >
                    {expanded ? "▲" : "▼"}
                  </button>

                  {/* 관리 버튼 */}
                  <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                    <button style={{ fontSize: 12, padding: "3px 8px" }}
                      onClick={() => setFormSubject({ id: sub.id, name: sub.name, ncs_unit_code: sub.ncs_unit_code, ncs_unit_name: sub.ncs_unit_name })}>
                      양식편집
                    </button>
                    <button style={{ fontSize: 12, padding: "3px 8px" }} onClick={() => startEdit(sub)}>수정</button>
                    <button className="danger" style={{ fontSize: 12, padding: "3px 8px" }} onClick={() => handleDelete(sub.id, sub.name)}>삭제</button>
                  </div>
                </div>

                {/* ── 능력단위 서브 패널 ── */}
                {expanded && (
                  <div style={{ borderTop: "1px solid #f1f3f5", background: "#f8f9fa", padding: "8px 16px 10px 52px" }}>
                    {/* 능력단위 — ncs_units 다중 지원 */}
                    <div style={{ marginBottom: 6 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#1971c2", marginBottom: 4, display: "block" }}>능력단위</span>
                      {sub.ncs_units?.length > 0 ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                          {sub.ncs_units.map((u, ui) => (
                            <div key={ui} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                              <span style={{ color: "#868e96", minWidth: 16 }}>{ui + 1}.</span>
                              <span style={{ color: "#adb5bd", fontSize: 11, fontFamily: "monospace" }}>[{u.ncs_unit_code}]</span>
                              <span style={{ color: "#212529", fontWeight: 600 }}>{u.ncs_unit_name}</span>
                              <span style={{ fontSize: 11, padding: "1px 6px", background: "#e8f4fd", color: "#1864ab", borderRadius: 10 }}>수준 {u.ncs_level}</span>
                              <span style={{ fontSize: 11, color: "#495057" }}>{u.training_hours}h</span>
                              {u.eval_method && (
                                <span style={{ fontSize: 11, padding: "1px 6px", background: "#f3f0ff", color: "#7048e8", borderRadius: 10 }}>{u.eval_method}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : sub.ncs_unit_name ? (
                        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                          <span style={{ color: "#adb5bd", fontSize: 11, fontFamily: "monospace" }}>[{sub.ncs_unit_code}]</span>
                          <span style={{ color: "#212529" }}>{sub.ncs_unit_name}</span>
                          {sub.ncs_level > 0 && <span style={{ fontSize: 11, padding: "1px 6px", background: "#e8f4fd", color: "#1864ab", borderRadius: 10 }}>수준 {sub.ncs_level}</span>}
                        </div>
                      ) : (
                        <span style={{ fontSize: 12, color: "#aaa" }}>미설정</span>
                      )}
                    </div>

                    {/* 훈련요소 */}
                    <div>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "#7048e8", marginRight: 8 }}>훈련요소</span>
                      {sub.elements?.length > 0 ? (
                        <span style={{ fontSize: 12, color: "#495057" }}>
                          {sub.elements.map((el, i) => (
                            <span key={i}>
                              <span style={{ color: "#7048e8", marginRight: 2 }}>{i + 1}.</span>
                              {el.name || el}
                              {i < sub.elements.length - 1 && <span style={{ color: "#ccc", margin: "0 6px" }}>|</span>}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span style={{ fontSize: 12, color: "#aaa" }}>없음</span>
                      )}
                    </div>

                    {/* 추가 정보 */}
                    <div style={{ marginTop: 6, display: "flex", gap: 16, fontSize: 11, color: "#868e96" }}>
                      {sub.question_count > 0 && <span>문항수: {sub.question_count}</span>}
                      {sub.eval_hours > 0 && <span>평가시간: {sub.eval_hours}시간</span>}
                      {sub.max_score > 0 && <span>만점: {sub.max_score}점</span>}
                      {sub.ncs_level > 0 && <span>수준: {sub.ncs_level}</span>}
                      {sub.training_hours > 0 && <span>훈련시간: {sub.training_hours}h</span>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
