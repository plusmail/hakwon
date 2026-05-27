import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import RichEditor from "./RichEditor.jsx";
import "./ExamPage.css";

const api = axios.create({ baseURL: "/api" });

function fileIcon(url) {
  const ext = (url || "").split(".").pop().toLowerCase();
  if (["jpg","jpeg","png","gif","webp","svg"].includes(ext)) return "🖼";
  if (ext === "pdf") return "📄";
  if (["zip","tar","gz"].includes(ext)) return "🗜";
  return "📎";
}

function fileName(url) {
  const parts = (url || "").split("/");
  const raw = parts[parts.length - 1] || url;
  const m = raw.match(/^att_\d+_(.+)$/);
  return m ? m[1] : raw;
}

function FilePreview({ url, onClose }) {
  const ext = (url || "").split(".").pop().toLowerCase();
  const isImg = ["jpg","jpeg","png","gif","webp","svg"].includes(ext);
  const isPdf = ext === "pdf";
  return (
    <div className="ep-fp-overlay" onClick={onClose}>
      <div className="ep-fp-modal" onClick={e => e.stopPropagation()}>
        <div className="ep-fp-header">
          <span className="ep-fp-name">{fileName(url)}</span>
          <a className="ep-fp-dl" href={`${url}`} download target="_blank" rel="noreferrer">⬇ 다운로드</a>
          <button className="ep-fp-close" onClick={onClose}>✕</button>
        </div>
        <div className="ep-fp-body">
          {isImg && <img className="ep-fp-img" src={`${url}`} alt="" />}
          {isPdf && <iframe className="ep-fp-iframe" src={`${url}`} title="preview" />}
          {!isImg && !isPdf && <p style={{ padding: 24, color: "#64748b" }}>미리보기를 지원하지 않는 파일입니다.<br />다운로드 버튼을 이용하세요.</p>}
        </div>
      </div>
    </div>
  );
}

export default function ExamPage() {
  const { subjectId } = useParams();
  const [searchParams] = useSearchParams();
  const ncsUnitId = searchParams.get("ncs") || null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [examData, setExamData] = useState(null);

  const [selectedTrainee, setSelectedTrainee] = useState(null);
  const [traineeName, setTraineeName] = useState("");
  const [verifyName, setVerifyName] = useState("");
  const [verifyBirth, setVerifyBirth] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [started, setStarted] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // answers[questionIdx] = { answer_html, file_urls }
  const [answers, setAnswers] = useState({});
  const [uploadingIdx, setUploadingIdx] = useState(null);
  const fileRefs = useRef({});
  const [previewUrl, setPreviewUrl] = useState(null);
  const [autoSaving, setAutoSaving] = useState(false);
  const autoSaveTimer = useRef(null);

  useEffect(() => {
    const ncsParam = ncsUnitId ? `?ncs=${ncsUnitId}` : "";
    api.get(`/exam/${subjectId}${ncsParam}`)
      .then(r => {
        setExamData(r.data);
        const init = {};
        (r.data.questions || []).forEach(q => {
          init[q.idx] = { answer_html: "", file_urls: [] };
        });
        setAnswers(init);
      })
      .catch(e => setError(e.response?.data?.message || "문제를 불러오지 못했습니다."))
      .finally(() => setLoading(false));
  }, [subjectId, ncsUnitId]);

  function updateAnswer(idx, html) {
    setAnswers(prev => ({ ...prev, [idx]: { ...prev[idx], answer_html: html } }));
    scheduleAutoSave();
  }

  function scheduleAutoSave() {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    autoSaveTimer.current = setTimeout(() => doAutoSave(), 3000);
  }

  async function doAutoSave() {
    if (!selectedTrainee || submitted) return;
    setAutoSaving(true);
    try {
      await api.put(`/exam/${subjectId}/answers`, {
        trainee_id: selectedTrainee,
        ncs_unit_id: ncsUnitId ? Number(ncsUnitId) : 0,
        answers: Object.entries(answers).map(([idx, a]) => ({
          question_idx: Number(idx),
          answer_html: a.answer_html || "",
          file_urls: a.file_urls || [],
        })),
      });
    } catch {}
    finally { setAutoSaving(false); }
  }

  async function uploadFile(idx, file) {
    setUploadingIdx(idx);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await api.post("/upload-file", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setAnswers(prev => ({
        ...prev,
        [idx]: { ...prev[idx], file_urls: [...(prev[idx]?.file_urls || []), r.data.url] },
      }));
      scheduleAutoSave();
    } catch {
      alert("파일 업로드에 실패했습니다.");
    } finally {
      setUploadingIdx(null);
    }
  }

  function removeFile(idx, url) {
    setAnswers(prev => ({
      ...prev,
      [idx]: { ...prev[idx], file_urls: (prev[idx]?.file_urls || []).filter(u => u !== url) },
    }));
    scheduleAutoSave();
  }

  async function handleVerify(e) {
    e.preventDefault();
    setVerifyError("");
    setVerifying(true);
    try {
      const r = await api.post(`/exam/${subjectId}/verify`, {
        name: verifyName.trim(),
        birth_year: Number(verifyBirth),
      });
      setSelectedTrainee(r.data.trainee_id);
      setTraineeName(r.data.name);
    } catch (err) {
      setVerifyError(err.response?.data?.message || "본인 확인에 실패했습니다.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleSubmit() {
    if (!selectedTrainee) return;
    if (!window.confirm("답안을 최종 제출하시겠습니까?\n제출 후에는 수정할 수 없습니다.")) return;
    setSubmitting(true);
    try {
      // 저장 먼저
      await api.put(`/exam/${subjectId}/answers`, {
        trainee_id: selectedTrainee,
        ncs_unit_id: ncsUnitId ? Number(ncsUnitId) : 0,
        answers: Object.entries(answers).map(([idx, a]) => ({
          question_idx: Number(idx),
          answer_html: a.answer_html || "",
          file_urls: a.file_urls || [],
        })),
      });
      // 제출
      await api.post(`/exam/${subjectId}/submit`, {
        trainee_id: selectedTrainee,
        ncs_unit_id: ncsUnitId ? Number(ncsUnitId) : 0,
      });
      setSubmitted(true);
    } catch {
      alert("제출에 실패했습니다. 다시 시도해주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="ep-loading">문제지 불러오는 중...</div>;
  if (error) return <div className="ep-error">{error}</div>;
  if (!examData) return null;

  const { subject, questions, f4_content } = examData;

  /* ─── 제출 완료 화면 ─── */
  if (submitted) {
    return (
      <div className="ep-wrap">
        <div className="ep-submitted">
          <div className="ep-submitted-icon">✅</div>
          <h2>답안 제출 완료</h2>
          <p>답안이 성공적으로 제출되었습니다.</p>
          <p style={{ color: "#64748b", fontSize: 13 }}>{subject.name} · {subject.exam_date || ""}</p>
        </div>
      </div>
    );
  }

  /* ─── 본인 확인 화면 ─── */
  if (!selectedTrainee) {
    return (
      <div className="ep-wrap">
        <div className="ep-start-card">
          <div className="ep-start-header">
            <div className="ep-start-title">{subject.course_name}</div>
            <h2 className="ep-start-subject">{subject.name}</h2>
            {subject.exam_date && <div className="ep-start-date">평가일자: {subject.exam_date}</div>}
            <div className="ep-start-meta">
              <span>평가방법: {subject.eval_method}</span>
              <span>평가시간: {subject.eval_hours}시간</span>
              <span>만점: {subject.max_score}점</span>
            </div>
          </div>
          <form className="ep-start-body" onSubmit={handleVerify}>
            <label className="ep-start-label">이름</label>
            <input
              className="ep-start-input"
              type="text"
              placeholder="홍길동"
              value={verifyName}
              onChange={e => { setVerifyName(e.target.value); setVerifyError(""); }}
              autoComplete="off"
            />
            <label className="ep-start-label" style={{ marginTop: 12 }}>생년 (4자리)</label>
            <input
              className="ep-start-input"
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="예: 1990"
              value={verifyBirth}
              onChange={e => { setVerifyBirth(e.target.value.replace(/\D/g, "")); setVerifyError(""); }}
              autoComplete="off"
            />
            {verifyError && <p className="ep-verify-error">{verifyError}</p>}
            <button
              type="submit"
              className="ep-start-btn"
              disabled={verifying || !verifyName.trim() || verifyBirth.length !== 4}
            >
              {verifying ? "확인 중..." : "본인 확인"}
            </button>
          </form>
          <p className="ep-start-notice">이름과 생년(4자리)을 입력하여 본인을 확인하세요.</p>
        </div>
      </div>
    );
  }

  /* ─── 시험 시작 확인 화면 ─── */
  if (!started) {
    return (
      <div className="ep-wrap">
        <div className="ep-start-card">
          <div className="ep-start-header">
            <div className="ep-start-title">{subject.course_name}</div>
            <h2 className="ep-start-subject">{subject.name}</h2>
            {subject.exam_date && <div className="ep-start-date">평가일자: {subject.exam_date}</div>}
            <div className="ep-start-meta">
              <span>평가방법: {subject.eval_method}</span>
              <span>평가시간: {subject.eval_hours}시간</span>
              <span>만점: {subject.max_score}점</span>
            </div>
          </div>
          <div className="ep-start-body">
            <div className="ep-verify-ok">본인 확인 완료: <strong>{traineeName}</strong></div>
            <button className="ep-start-btn" onClick={() => setStarted(true)}>
              시험 시작
            </button>
          </div>
          <p className="ep-start-notice">본인이 맞으면 시험 시작 버튼을 누르세요.</p>
        </div>
      </div>
    );
  }
  const hasF4Attach = f4_content && f4_content !== "별도첨부" && (() => {
    try { const p = JSON.parse(f4_content); return p.type === "attach" && p.urls?.length > 0; } catch { return false; }
  })();
  const f4Urls = hasF4Attach ? (() => { try { return JSON.parse(f4_content).urls; } catch { return []; } })() : [];

  /* ─── 시험 화면 ─── */
  return (
    <div className="ep-wrap">
      {previewUrl && <FilePreview url={previewUrl} onClose={() => setPreviewUrl(null)} />}

      {/* 상단 헤더 */}
      <div className="ep-header">
        <div className="ep-header-left">
          <div className="ep-header-course">{subject.course_name}</div>
          <div className="ep-header-subject">{subject.name}</div>
        </div>
        <div className="ep-header-right">
          <span className="ep-header-trainee">수험자: <strong>{traineeName}</strong></span>
          {autoSaving && <span className="ep-autosave">저장 중...</span>}
        </div>
      </div>

      <div className="ep-body">
        {/* 문제지 파일 첨부 안내 */}
        {f4Urls.length > 0 && (
          <div className="ep-f4-attach">
            <div className="ep-f4-attach-title">📋 문제지 첨부파일</div>
            <div className="ep-f4-attach-files">
              {f4Urls.map(url => (
                <button key={url} className="ep-f4-file-btn" onClick={() => setPreviewUrl(url)}>
                  {fileIcon(url)} {fileName(url)}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 문항이 없는 경우 */}
        {questions.length === 0 && (
          <div className="ep-no-questions">
            <p>등록된 평가 문항이 없습니다.</p>
            <p style={{ fontSize: 12, color: "#94a3b8" }}>평가자가 문항을 등록해야 답안을 작성할 수 있습니다.</p>
          </div>
        )}

        {/* 문항 목록 */}
        {questions.map(q => {
          const ans = answers[q.idx] || { answer_html: "", file_urls: [] };
          return (
            <div key={q.idx} className="ep-question-card">
              <div className="ep-q-header">
                <span className="ep-q-num">문항 {q.idx + 1}</span>
                <span className="ep-q-score">{q.max_score}점</span>
              </div>
              <div
                className="ep-q-text eval-html-view"
                dangerouslySetInnerHTML={{ __html: q.text }}
              />
              {q.criteria && (
                <div className="ep-q-criteria">
                  <span className="ep-q-criteria-label">채점기준</span>
                  <span>{q.criteria}</span>
                </div>
              )}

              {/* 답안 작성 */}
              <div className="ep-q-answer-label">답안 작성</div>
              <RichEditor
                value={ans.answer_html}
                onChange={html => updateAnswer(q.idx, html)}
              />

              {/* 파일 첨부 */}
              <div className="ep-q-file-area">
                <div className="ep-q-file-row">
                  <span className="ep-q-file-label">파일 첨부</span>
                  <button
                    className="ep-q-upload-btn"
                    disabled={uploadingIdx === q.idx}
                    onClick={() => fileRefs.current[q.idx]?.click()}
                  >
                    {uploadingIdx === q.idx ? "업로드 중..." : "📎 파일 선택"}
                  </button>
                  <input
                    type="file"
                    hidden
                    ref={el => (fileRefs.current[q.idx] = el)}
                    onChange={e => {
                      const f = e.target.files[0];
                      if (f) uploadFile(q.idx, f);
                      e.target.value = "";
                    }}
                  />
                </div>
                {ans.file_urls.length > 0 && (
                  <div className="ep-q-file-list">
                    {ans.file_urls.map(url => (
                      <div key={url} className="ep-q-file-item">
                        <button className="ep-q-file-name-btn" onClick={() => setPreviewUrl(url)}>
                          {fileIcon(url)} {fileName(url)}
                        </button>
                        <button className="ep-q-file-del" onClick={() => removeFile(q.idx, url)} title="삭제">✕</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* 제출 버튼 */}
        {questions.length > 0 && (
          <div className="ep-submit-area">
            <button
              className="ep-submit-btn"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? "제출 중..." : "최종 제출"}
            </button>
            <p className="ep-submit-notice">제출 후에는 수정이 불가합니다. 답안을 충분히 검토한 후 제출하세요.</p>
          </div>
        )}
      </div>
    </div>
  );
}
