import { useEffect, useState } from "react";
import axios from "axios";
import evalData from "./evalOverviewData.json";
import SubjectFormEditor from "./SubjectFormEditor";

const api = axios.create({ baseURL: "http://localhost:4000/api" });

const EVAL_METHODS = ["포트폴리오", "지필평가", "작업장 평가", "구술평가", "관찰평가"];

const blankForm = {
  round_num: 1,
  name: "",
  is_ncs: false,
  ncs_unit_name: "",
  ncs_unit_code: "",
  eval_method: "포트폴리오",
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
  const [editingId, setEditingId] = useState(null); // null = list, "new" = new, number = edit subject info
  const [formSubject, setFormSubject] = useState(null); // { id, name } = open form editor
  const [form, setForm] = useState(blankForm);
  const [msg, setMsg] = useState("");
  const [importing, setImporting] = useState(false);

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
      eval_method: sub.eval_method || "포트폴리오",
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
      ) : (
        <table>
          <thead>
            <tr>
              <th style={{ width: 42 }}>차수</th>
              <th>교과목명</th>
              <th>평가방법</th>
              <th style={{ width: 50 }}>문항수</th>
              <th style={{ width: 80 }}>평가일</th>
              <th>평가자</th>
              <th style={{ width: 60 }}>NCS</th>
              <th style={{ width: 40 }}>색상</th>
              <th style={{ width: 110 }}>훈련요소</th>
              <th style={{ width: 90 }}>관리</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map(sub => (
              <tr key={sub.id} style={{ background: sub.row_color !== "#ffffff" ? sub.row_color + "44" : undefined }}>
                <td>{sub.round_num}차</td>
                <td style={{ textAlign: "left", fontWeight: 600 }}>{sub.name}</td>
                <td>{sub.eval_method}</td>
                <td>{sub.question_count || "-"}</td>
                <td style={{ fontSize: 12 }}>{sub.exam_date || "-"}</td>
                <td>{sub.examiner || "-"}</td>
                <td>{sub.is_ncs ? <span style={{ color: "#1a7a1a", fontWeight: 700 }}>●</span> : "-"}</td>
                <td>
                  <span style={{
                    display: "inline-block",
                    width: 18,
                    height: 18,
                    background: sub.row_color,
                    border: "1px solid #aaa",
                    borderRadius: 3,
                    verticalAlign: "middle"
                  }} />
                </td>
                <td style={{ fontSize: 12, color: "#555" }}>
                  {sub.elements?.length > 0
                    ? `${sub.elements.length}개`
                    : <span style={{ color: "#bbb" }}>없음</span>}
                </td>
                <td className="manage">
                  <button onClick={() => setFormSubject({ id: sub.id, name: sub.name, ncs_unit_code: sub.ncs_unit_code, ncs_unit_name: sub.ncs_unit_name })}>양식 편집</button>
                  <button onClick={() => startEdit(sub)}>수정</button>
                  <button className="danger" onClick={() => handleDelete(sub.id, sub.name)}>삭제</button>
                </td>
              </tr>
            ))}
            {subjects.length === 0 && (
              <tr><td colSpan="10">등록된 교과목이 없습니다.</td></tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
