import { useEffect, useRef, useState } from "react";
import axios from "axios";

const api = axios.create({ baseURL: "http://localhost:4000/api" });

const TARGETS = [
  { key: "training_goals",     label: "훈련목표",       color: "#2f9e44", bg: "#ebfbee" },
  { key: "element_add",        label: "훈련요소 추가",   color: "#1971c2", bg: "#e7f5ff" },
  { key: "criteria_add",       label: "수행내용 추가",   color: "#7048e8", bg: "#f3f0ff" },
  { key: "eval_considerations",label: "평가 고려사항",   color: "#e67700", bg: "#fff9db" },
];

export default function PdfReviewModal({ file, subjectId, initialAssignments, onApply, onAutoParse, onReplacePdf, onClose }) {
  const [pdfUrl, setPdfUrl]     = useState("");
  const [pages, setPages]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [selection, setSelection] = useState("");
  const [activeTarget, setActiveTarget] = useState("training_goals");
  const [elementIdx, setElementIdx] = useState(() =>
    (initialAssignments?.elements?.length > 0) ? initialAssignments.elements.length - 1 : null
  );
  const [assignments, setAssignments] = useState(() => ({
    training_goals: initialAssignments?.training_goals || "",
    elements: initialAssignments?.elements || [],
    eval_considerations: initialAssignments?.eval_considerations || "",
  }));
  const [excludeInput, setExcludeInput] = useState("");
  const [excludedNums, setExcludedNums] = useState(new Set());
  const textRef = useRef(null);

  function parseExclude(str) {
    const nums = new Set();
    str.split(/[,，]/).forEach(part => {
      const range = part.trim().split(/[~\-–]/);
      if (range.length === 2) {
        const a = parseInt(range[0]), b = parseInt(range[1]);
        if (!isNaN(a) && !isNaN(b)) for (let i = a; i <= b; i++) nums.add(i);
      } else {
        const n = parseInt(part.trim());
        if (!isNaN(n)) nums.add(n);
      }
    });
    return nums;
  }

  function applyExclude() {
    setExcludedNums(parseExclude(excludeInput));
  }

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPdfUrl(url);

    const fd = new FormData();
    fd.append("pdf", file);
    api.post("/ncs-pdf-pages", fd, { headers: { "Content-Type": "multipart/form-data" } })
      .then(({ data }) => setPages(data.pages || []))
      .catch(() => setPages([]))
      .finally(() => setLoading(false));

    return () => URL.revokeObjectURL(url);
  }, [file]);

  /* 텍스트 패널에서 마우스업 시 선택 캡처 */
  function handleMouseUp() {
    const sel = window.getSelection();
    if (!sel) return;
    const text = sel.toString().trim();
    if (text && textRef.current?.contains(sel.anchorNode)) {
      setSelection(text);
    }
  }

  function addToField() {
    if (!selection) return;
    const s = selection;

    if (activeTarget === "training_goals") {
      setAssignments(p => ({ ...p, training_goals: p.training_goals ? p.training_goals + "\n" + s : s }));
    } else if (activeTarget === "element_add") {
      setAssignments(p => {
        const elems = [...p.elements, { name: s, criteria: "" }];
        setElementIdx(elems.length - 1); // 새 요소를 자동 선택
        return { ...p, elements: elems };
      });
      setActiveTarget("criteria_add"); // 다음 입력을 수행내용으로 자동 전환
    } else if (activeTarget === "criteria_add") {
      setAssignments(p => {
        if (!p.elements.length) return { ...p, elements: [{ name: "항목1", criteria: s }] };
        const elems = [...p.elements];
        const idx = elementIdx ?? elems.length - 1;
        elems[idx] = { ...elems[idx], criteria: elems[idx].criteria ? elems[idx].criteria + "\n" + s : s };
        return { ...p, elements: elems };
      });
    } else if (activeTarget === "eval_considerations") {
      setAssignments(p => ({ ...p, eval_considerations: p.eval_considerations ? p.eval_considerations + "\n" + s : s }));
    }

    setSelection("");
    window.getSelection()?.removeAllRanges();
  }

  function removeElement(i) {
    setAssignments(p => ({ ...p, elements: p.elements.filter((_, idx) => idx !== i) }));
    if (elementIdx === i) setElementIdx(null);
  }

  function clearField(key) {
    if (key === "elements") setAssignments(p => ({ ...p, elements: [] }));
    else setAssignments(p => ({ ...p, [key]: "" }));
  }

  const canApply = assignments.training_goals || assignments.elements.length || assignments.eval_considerations;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)", zIndex: 3000, display: "flex", alignItems: "stretch" }}>
      <div style={{ margin: "auto", background: "#fff", borderRadius: 10, width: "96vw", height: "94vh", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 8px 48px rgba(0,0,0,0.35)" }}>

        {/* ── 헤더 ── */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", background: "#1c1c2e", color: "#fff", flexShrink: 0 }}>
          <strong style={{ fontSize: 15 }}>PDF 뷰어 — 내용 선택 입력</strong>
          <span style={{ fontSize: 12, color: "#adb5bd" }}>{file?.name}</span>
          {subjectId && (
            <span style={{ fontSize: 11, color: "#74c0fc", background: "rgba(255,255,255,0.08)", padding: "2px 8px", borderRadius: 10 }}>
              저장됨
            </span>
          )}
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            {onReplacePdf && (
              <button onClick={onReplacePdf}
                style={{ padding: "5px 14px", fontSize: 12, background: "#c92a2a", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
                🗑 PDF 교체
              </button>
            )}
            {onAutoParse && (
              <button onClick={onAutoParse}
                style={{ padding: "5px 14px", fontSize: 12, background: "#364fc7", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>
                ⚡ 자동 파싱으로 채우기
              </button>
            )}
            <button onClick={onClose} style={{ background: "none", border: "1px solid #555", color: "#ccc", borderRadius: 6, padding: "4px 12px", cursor: "pointer", fontSize: 13 }}>닫기</button>
          </div>
        </div>

        {/* ── 본문: PDF(좌) + 텍스트(우) ── */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

          {/* 좌: PDF 뷰어 */}
          <div style={{ width: "44%", borderRight: "2px solid #343a40", background: "#525659", flexShrink: 0 }}>
            {pdfUrl ? (
              <object data={pdfUrl} type="application/pdf" style={{ width: "100%", height: "100%", display: "block" }}>
                <div style={{ color: "#ccc", padding: 24, fontSize: 13 }}>
                  PDF를 표시할 수 없습니다.<br />오른쪽 텍스트 패널을 이용해주세요.
                </div>
              </object>
            ) : (
              <div style={{ color: "#ccc", padding: 24 }}>PDF 로딩 중...</div>
            )}
          </div>

          {/* 우: 텍스트 + 선택 UI */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>

            {/* 선택 툴바 */}
            <div style={{ padding: "8px 12px", borderBottom: "1px solid #dee2e6", background: "#f1f3f5", flexShrink: 0 }}>
              <div style={{ fontSize: 11, color: "#666", marginBottom: 6 }}>
                ① 아래 텍스트에서 원하는 내용을 드래그 선택  ② 필드 버튼 선택 후 "추가" 클릭
              </div>
              <div style={{ display: "flex", gap: 5, flexWrap: "wrap", alignItems: "center" }}>
                {TARGETS.map(t => (
                  <button key={t.key} onClick={() => setActiveTarget(t.key)}
                    style={{
                      padding: "4px 10px", fontSize: 12, borderRadius: 20, cursor: "pointer",
                      border: `2px solid ${t.color}`,
                      background: activeTarget === t.key ? t.color : "#fff",
                      color: activeTarget === t.key ? "#fff" : t.color,
                      fontWeight: 600,
                    }}>
                    {t.label}
                  </button>
                ))}
                {/* 수행내용 대상 요소 선택 */}
                {activeTarget === "criteria_add" && assignments.elements.length > 0 && (
                  <select value={elementIdx ?? assignments.elements.length - 1}
                    onChange={e => setElementIdx(Number(e.target.value))}
                    style={{ fontSize: 12, padding: "3px 6px", borderRadius: 4, border: "1px solid #7048e8" }}>
                    {assignments.elements.map((el, i) => (
                      <option key={i} value={i}>{el.name.slice(0, 20)}</option>
                    ))}
                  </select>
                )}
                <button onClick={addToField} disabled={!selection}
                  style={{ marginLeft: "auto", padding: "5px 16px", fontSize: 12, fontWeight: 700, borderRadius: 6, border: "none", cursor: selection ? "pointer" : "default", background: selection ? "#4263eb" : "#ced4da", color: "#fff" }}>
                  추가 →
                </button>
              </div>
              {selection && (
                <div style={{ marginTop: 6, padding: "4px 10px", background: "#fff3bf", borderRadius: 4, fontSize: 12, color: "#5c4000", display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ flex: 1 }}>📌 선택됨: "{selection.length > 100 ? selection.slice(0, 100) + "..." : selection}"</span>
                  <button onClick={() => setSelection("")} style={{ fontSize: 11, padding: "1px 6px", border: "1px solid #bbb", borderRadius: 3, cursor: "pointer", background: "#fff" }}>✕</button>
                </div>
              )}
              {/* 제외 페이지 설정 */}
              <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11, color: "#555", whiteSpace: "nowrap" }}>제외 페이지:</span>
                <input
                  value={excludeInput}
                  onChange={e => setExcludeInput(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && applyExclude()}
                  placeholder="예: 1~12, 15, 20~22"
                  style={{ fontSize: 12, padding: "3px 8px", border: "1px solid #ced4da", borderRadius: 4, width: 180 }}
                />
                <button onClick={applyExclude}
                  style={{ fontSize: 11, padding: "3px 10px", background: "#495057", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}>
                  적용
                </button>
                {excludedNums.size > 0 && (
                  <>
                    <span style={{ fontSize: 11, color: "#e03131", fontWeight: 600 }}>{excludedNums.size}페이지 제외됨</span>
                    <button onClick={() => { setExcludedNums(new Set()); setExcludeInput(""); }}
                      style={{ fontSize: 11, padding: "2px 7px", border: "1px solid #bbb", borderRadius: 3, cursor: "pointer", background: "#fff", color: "#666" }}>
                      초기화
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 텍스트 스크롤 영역 */}
            <div ref={textRef} onMouseUp={handleMouseUp}
              style={{ flex: 1, overflowY: "auto", padding: "12px 16px", fontSize: 13, lineHeight: 1.8, userSelect: "text", cursor: "text", background: "#fff" }}>
              {loading ? (
                <p style={{ color: "#888", textAlign: "center", marginTop: 40 }}>텍스트 추출 중...</p>
              ) : pages.length === 0 ? (
                <p style={{ color: "#e03131" }}>텍스트를 추출할 수 없습니다.</p>
              ) : (
                pages.filter(p => !excludedNums.has(p.num)).map(p => (
                  <div key={p.num} style={{ marginBottom: 24 }}>
                    <div style={{ fontSize: 10, color: "#bbb", borderBottom: "1px solid #f1f3f5", marginBottom: 8, paddingBottom: 2, textAlign: "center" }}>
                      — {p.num} 페이지 —
                    </div>
                    <pre style={{ margin: 0, whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{p.text}</pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ── 하단: 수집 현황 + 적용 ── */}
        <div style={{ borderTop: "2px solid #dee2e6", padding: "10px 16px", background: "#f8f9fa", flexShrink: 0 }}>

          {/* 1행: 훈련목표 + 평가고려사항 */}
          <div style={{ display: "flex", gap: 12, marginBottom: 8 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2f9e44", marginBottom: 3, display: "flex", justifyContent: "space-between" }}>
                훈련목표
                {assignments.training_goals && <button onClick={() => clearField("training_goals")} style={{ fontSize: 10, color: "#999", background: "none", border: "none", cursor: "pointer" }}>초기화</button>}
              </div>
              <div style={{ fontSize: 12, color: assignments.training_goals ? "#222" : "#aaa", maxHeight: 52, overflowY: "auto", background: assignments.training_goals ? "#ebfbee" : "transparent", borderRadius: 4, padding: assignments.training_goals ? "4px 8px" : 0, whiteSpace: "pre-wrap" }}>
                {assignments.training_goals || "미설정"}
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#e67700", marginBottom: 3, display: "flex", justifyContent: "space-between" }}>
                평가 고려사항
                {assignments.eval_considerations && <button onClick={() => clearField("eval_considerations")} style={{ fontSize: 10, color: "#999", background: "none", border: "none", cursor: "pointer" }}>초기화</button>}
              </div>
              <div style={{ fontSize: 12, color: assignments.eval_considerations ? "#222" : "#aaa", maxHeight: 52, overflowY: "auto", background: assignments.eval_considerations ? "#fff9db" : "transparent", borderRadius: 4, padding: assignments.eval_considerations ? "4px 8px" : 0, whiteSpace: "pre-wrap" }}>
                {assignments.eval_considerations || "미설정"}
              </div>
            </div>
          </div>

          {/* 2행: 훈련요소 > 수행내용 계층 목록 */}
          <div style={{ borderTop: "1px solid #dee2e6", paddingTop: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#1971c2", marginBottom: 5, display: "flex", justifyContent: "space-between" }}>
              훈련요소 ({assignments.elements.length}개)
              {assignments.elements.length > 0 && <button onClick={() => clearField("elements")} style={{ fontSize: 10, color: "#999", background: "none", border: "none", cursor: "pointer" }}>초기화</button>}
            </div>
            {assignments.elements.length === 0 ? (
              <span style={{ fontSize: 12, color: "#aaa" }}>미설정</span>
            ) : (
              <div style={{ maxHeight: 120, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
                {assignments.elements.map((el, i) => (
                  <div key={i} style={{ borderLeft: `3px solid ${elementIdx === i ? "#1971c2" : "#a5d8ff"}`, paddingLeft: 8 }}>
                    {/* 훈련요소명 행 */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span
                        onClick={() => { setElementIdx(i); setActiveTarget("criteria_add"); }}
                        style={{ fontSize: 12, fontWeight: 700, color: elementIdx === i ? "#1971c2" : "#1864ab", cursor: "pointer", flex: 1 }}>
                        {i + 1}. {el.name}
                      </span>
                      <span onClick={() => removeElement(i)}
                        style={{ fontSize: 11, color: "#aaa", cursor: "pointer", padding: "0 4px" }}>×</span>
                    </div>
                    {/* 수행내용 서브항목 */}
                    <div style={{ marginTop: 2, paddingLeft: 12, fontSize: 11, color: el.criteria ? "#555" : "#bbb", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                      {el.criteria
                        ? el.criteria.split("\n").map((line, li) => (
                            <div key={li} style={{ display: "flex", gap: 4 }}>
                              <span style={{ color: "#7048e8", flexShrink: 0 }}>└</span>
                              <span>{line}</span>
                            </div>
                          ))
                        : <span style={{ fontStyle: "italic" }}>수행내용 없음</span>
                      }
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
            <button onClick={() => onApply(assignments)} disabled={!canApply}
              style={{ padding: "8px 28px", fontWeight: 700, fontSize: 14, background: canApply ? "#4263eb" : "#ced4da", color: "#fff", border: "none", borderRadius: 8, cursor: canApply ? "pointer" : "default" }}>
              양식에 적용
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
