import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import "./App.css";
import EvalOverview from "./EvalOverview";
import SubjectManager from "./SubjectManager";
import EvalReport from "./EvalReport";
import SubjectFormEditor from "./SubjectFormEditor";

const api = axios.create({
  baseURL: "http://localhost:4000/api"
});

const ROUNDS = [
  { num: 0, label: "사전평가" },
  { num: 1, label: "UI 구현" },
  { num: 2, label: "DB 프로그래밍" },
  { num: 3, label: "JavaScript 기초" },
  { num: 4, label: "Java 프로그래밍" },
  { num: 5, label: "Servlet & JSP" },
  { num: 6, label: "Spring Framework" },
  { num: 7, label: "실전 프로젝트 1" },
  { num: 8, label: "JavaScript 심화" },
  { num: 9, label: "프론트엔드 (Vue.js)" },
  { num: 10, label: "실전 프로젝트 2" }
];

const initialForm = {
  name: "",
  birthYear: 1990,
  preEvaluationScore: 0,
  completedTrainingCount: 0,
  educationLevel: "highschool",
  experienceYears: 0,
  aptitudeGood: false,
  employmentPlanLevel: "mid",
  majorKnowledgeLevel: "mid",
  motivationLevel: "mid",
  personalityLevel: "mid",
  adaptabilityLevel: "mid",
  willingnessLevel: "mid",
  bonusPoints: 0,
  notes: "",
  disqCourseDropout: false,
  disqDuplicateTraining: false,
  disqLaborOffice: false,
  disqMaladaptation: false,
  disqCurrentStudent: false,
  disqBusinessOwner: false,
  disqOther: false,
  disqOtherReason: "",
  reviewerName: "",
  trainingStatus: "훈련중",
  phone: "",
  email: "",
  schoolName: "",
  major: ""
};

function App() {
  const [activeMenu, setActiveMenu] = useState("list");
  const [trainees, setTrainees] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [viewingId, setViewingId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [xlsxUploading, setXlsxUploading] = useState(false);
  const xlsxInputRef = useRef(null);
  const [statusDraft, setStatusDraft] = useState(null);
  const [scores, setScores] = useState({});
  const [editingCell, setEditingCell] = useState(null);
  const [cellDraft, setCellDraft] = useState("");
  const [scoreModal, setScoreModal] = useState(null);
  const [modalForm, setModalForm] = useState({});
  const [instructors, setInstructors] = useState([]);
  const [instrForm, setInstrForm] = useState({ name: "", department: "", position: "", specialization: "", status: "ACTIVE", note: "" });
  const [editingInstrId, setEditingInstrId] = useState(null);

  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [courseForm, setCourseForm] = useState({ name: "", org_name: "", period_start: "", period_end: "", description: "" });
  const [editingCourseId, setEditingCourseId] = useState(null);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [editSubject, setEditSubject] = useState(null);
  const [courseDraft, setCourseDraft] = useState(null);
  const [hrdnetParsing, setHrdnetParsing] = useState(false);
  const [hrdnetPreview, setHrdnetPreview] = useState(null);   // { course, subjects, instructors, facilities, equipment, textbooks }
  const [hrdnetApplying, setHrdnetApplying] = useState(false);
  const [courseFacilities, setCourseFacilities] = useState([]);
  const [courseEquipment, setCourseEquipment] = useState([]);
  const [courseTextbooks, setCourseTextbooks] = useState([]);

  const viewingTrainee = useMemo(
    () => trainees.find((t) => t.id === viewingId) ?? null,
    [trainees, viewingId]
  );
  const isDisqualified = useMemo(() => {
    if (!statusDraft && !viewingTrainee) return false;
    const target = statusDraft ?? viewingTrainee;
    if (!target) return false;
    return Boolean(
      target.disqCourseDropout ||
        target.disqDuplicateTraining ||
        target.disqLaborOffice ||
        target.disqMaladaptation ||
        target.disqCurrentStudent ||
        target.disqBusinessOwner ||
        target.disqOther
    );
  }, [viewingTrainee, statusDraft]);

  function hasDisqualification(trainee) {
    return Boolean(
      trainee.disqCourseDropout ||
        trainee.disqDuplicateTraining ||
        trainee.disqLaborOffice ||
        trainee.disqMaladaptation ||
        trainee.disqCurrentStudent ||
        trainee.disqBusinessOwner ||
        trainee.disqOther
    );
  }

  const getScore = (traineeId, roundNum) => scores[traineeId]?.[roundNum]?.score ?? null;
  const getEntry = (traineeId, roundNum) => scores[traineeId]?.[roundNum] ?? null;

  function deriveAchievementLevel(score) {
    if (score == null) return null;
    if (score >= 90) return 5;
    if (score >= 80) return 4;
    if (score >= 70) return 3;
    if (score >= 60) return 2;
    return 1;
  }

  const LEVEL_LABEL = { 5: "매우우수", 4: "우수", 3: "보통", 2: "미흡", 1: "매우미흡" };
  const LEVEL_COLOR = { 5: "#1a7a1a", 4: "#2a6db5", 3: "#888", 2: "#c47a00", 1: "#b00020" };

  const gradeSummary = useMemo(() => {
    const summaries = {};
    trainees.forEach((t) => {
      const tScores = scores[t.id] ?? {};
      const vals = ROUNDS.slice(1).map((r) => tScores[r.num]?.score).filter((v) => v != null);
      const total = vals.reduce((a, b) => a + b, 0);
      const isDropout = t.trainingStatus === "중도탈락";
      summaries[t.id] = {
        total: vals.length > 0 ? total : null,
        avg: isDropout ? null : vals.length > 0 ? total / 10 : null,
        isDropout,
        rank: null
      };
    });
    const active = Object.entries(summaries)
      .filter(([, s]) => !s.isDropout && s.avg != null)
      .sort(([, a], [, b]) => b.avg - a.avg);
    active.forEach(([id], idx) => { summaries[id].rank = idx + 1; });
    return summaries;
  }, [trainees, scores]);

  async function fetchCourses() {
    try {
      const { data } = await api.get("/courses");
      setCourses(data);
    } catch (_) {}
  }

  async function saveCourse(e) {
    e.preventDefault();
    try {
      if (editingCourseId) {
        await api.put(`/courses/${editingCourseId}`, courseForm);
      } else {
        await api.post("/courses", courseForm);
      }
      setShowCourseForm(false);
      setEditingCourseId(null);
      setCourseForm({ name: "", org_name: "", period_start: "", period_end: "", description: "" });
      fetchCourses();
    } catch (_) {}
  }

  async function deleteCourse(id, name) {
    if (!window.confirm(`"${name}" 훈련과정을 삭제하시겠습니까?\n\n관련된 교과목, 훈련생, 교강사 등 모든 데이터가 함께 삭제됩니다.`)) return;
    try {
      await api.delete(`/courses/${id}`);
      if (selectedCourse?.id === id) setSelectedCourse(null);
      fetchCourses();
    } catch (err) {
      alert(err?.response?.data?.message || "과정 삭제에 실패했습니다.");
    }
  }

  async function handleHrdnetPdf(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setHrdnetParsing(true);
    setHrdnetPreview(null);
    try {
      const fd = new FormData();
      fd.append("pdf", file);
      const { data } = await api.post("/hrdnet-pdf-parse", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setHrdnetPreview(data);
    } catch (err) {
      alert("PDF 파싱 실패: " + (err.response?.data?.message || err.message));
    } finally {
      setHrdnetParsing(false);
    }
  }

  async function applyHrdnet() {
    if (!hrdnetPreview) return;
    setHrdnetApplying(true);
    try {
      const { data } = await api.post("/hrdnet-pdf-apply", {
        course:      hrdnetPreview.course,
        subjects:    hrdnetPreview.subjects,
        instructors: hrdnetPreview.instructors,
        facilities:  hrdnetPreview.facilities  || [],
        equipment:   hrdnetPreview.equipment   || [],
        textbooks:   hrdnetPreview.textbooks   || [],
      });
      setHrdnetPreview(null);
      await fetchCourses();
      const { data: fresh } = await api.get("/courses");
      const created = fresh.find(c => c.id === data.course_id);
      if (created) selectCourse(created);
    } catch (err) {
      alert("적용 실패: " + (err.response?.data?.message || err.message));
    } finally {
      setHrdnetApplying(false);
    }
  }

  async function fetchCourseFET(courseId) {
    const cid = courseId ?? selectedCourse?.id;
    if (!cid) return;
    try {
      const [fRes, eRes, tRes] = await Promise.all([
        api.get(`/facilities?course_id=${cid}`),
        api.get(`/equipment?course_id=${cid}`),
        api.get(`/textbooks?course_id=${cid}`),
      ]);
      setCourseFacilities(fRes.data || []);
      setCourseEquipment(eRes.data || []);
      setCourseTextbooks(tRes.data || []);
    } catch (_) {}
  }

  function selectCourse(course) {
    setSelectedCourse(course);
    setCourseDraft({ name: course.name, org_name: course.org_name || "", period_start: course.period_start || "", period_end: course.period_end || "", description: course.description || "" });
    setViewingId(null);
    setTrainees([]);
    setScores({});
    setInstructors([]);
    setCourseFacilities([]);
    setCourseEquipment([]);
    setCourseTextbooks([]);
    setEditSubject(null);
    setActiveMenu("list");
  }

  async function saveCourseDraft() {
    if (!selectedCourse || !courseDraft) return;
    try {
      await api.put(`/courses/${selectedCourse.id}`, courseDraft);
      const updated = { ...selectedCourse, ...courseDraft };
      setSelectedCourse(updated);
      fetchCourses();
      setMessage("과정 정보가 저장되었습니다.");
    } catch (_) {
      setMessage("과정 정보 저장에 실패했습니다.");
    }
  }

  async function fetchScores(courseId) {
    try {
      const cid = courseId ?? selectedCourse?.id;
      const { data } = await api.get(cid ? `/scores?course_id=${cid}` : "/scores");
      setScores(data);
    } catch (_) {}
  }


  async function fetchInstructors(courseId) {
    try {
      const cid = courseId ?? selectedCourse?.id;
      const { data } = await api.get(cid ? `/instructors?course_id=${cid}` : "/instructors");
      setInstructors(data);
    } catch (_) {}
  }

  async function saveInstructor(e) {
    e.preventDefault();
    try {
      const payload = { ...instrForm, course_id: selectedCourse?.id };
      if (editingInstrId) {
        await api.put(`/instructors/${editingInstrId}`, payload);
      } else {
        await api.post("/instructors", payload);
      }
      setEditingInstrId(null);
      setInstrForm({ name: "", department: "", position: "", specialization: "", status: "ACTIVE", note: "" });
      fetchInstructors();
    } catch (_) {}
  }

  async function deleteInstructor(id) {
    if (!window.confirm("교강사를 삭제하시겠습니까?")) return;
    try {
      await api.delete(`/instructors/${id}`);
      fetchInstructors();
    } catch (_) {}
  }

  function startEditInstructor(instr) {
    setEditingInstrId(instr.id);
    setInstrForm({ name: instr.name, department: instr.department, position: instr.position, specialization: instr.specialization, status: instr.status, note: instr.note });
  }

  async function fetchTrainees(courseId) {
    setLoading(true);
    try {
      const cid = courseId ?? selectedCourse?.id;
      const { data } = await api.get(cid ? `/trainees?course_id=${cid}` : "/trainees");
      setTrainees(data);
      if (!viewingId && data.length > 0) {
        setViewingId(data[0].id);
      }
    } catch (error) {
      setMessage(error.response?.data?.message ?? "목록 조회에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchCourses();
  }, []);

  useEffect(() => {
    if (selectedCourse) {
      fetchTrainees(selectedCourse.id);
      fetchScores(selectedCourse.id);
      fetchInstructors(selectedCourse.id);
      fetchCourseFET(selectedCourse.id);
    }
  }, [selectedCourse?.id]);

  useEffect(() => {
    if (!viewingTrainee) {
      setStatusDraft(null);
      return;
    }
    setStatusDraft({
      disqCourseDropout: Boolean(viewingTrainee.disqCourseDropout),
      disqDuplicateTraining: Boolean(viewingTrainee.disqDuplicateTraining),
      disqLaborOffice: Boolean(viewingTrainee.disqLaborOffice),
      disqMaladaptation: Boolean(viewingTrainee.disqMaladaptation),
      disqCurrentStudent: Boolean(viewingTrainee.disqCurrentStudent),
      disqBusinessOwner: Boolean(viewingTrainee.disqBusinessOwner),
      disqOther: Boolean(viewingTrainee.disqOther),
      disqOtherReason: viewingTrainee.disqOtherReason ?? "",
      reviewerName: viewingTrainee.reviewerName ?? ""
    });
  }, [viewingTrainee]);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function startEdit(trainee) {
    setActiveMenu("form");
    setEditingId(trainee.id);
    setViewingId(trainee.id);
    setForm({
      name: trainee.name,
      birthYear: trainee.birthYear,
      preEvaluationScore: trainee.preEvaluationScore,
      completedTrainingCount: trainee.completedTrainingCount,
      educationLevel: trainee.educationLevel,
      experienceYears: trainee.experienceYears,
      aptitudeGood: Boolean(trainee.aptitudeGood),
      employmentPlanLevel: trainee.employmentPlanLevel,
      majorKnowledgeLevel: trainee.majorKnowledgeLevel,
      motivationLevel: trainee.motivationLevel,
      personalityLevel: trainee.personalityLevel,
      adaptabilityLevel: trainee.adaptabilityLevel,
      willingnessLevel: trainee.willingnessLevel,
      bonusPoints: trainee.bonusPoints,
      notes: trainee.notes ?? "",
      disqCourseDropout: Boolean(trainee.disqCourseDropout),
      disqDuplicateTraining: Boolean(trainee.disqDuplicateTraining),
      disqLaborOffice: Boolean(trainee.disqLaborOffice),
      disqMaladaptation: Boolean(trainee.disqMaladaptation),
      disqCurrentStudent: Boolean(trainee.disqCurrentStudent),
      disqBusinessOwner: Boolean(trainee.disqBusinessOwner),
      disqOther: Boolean(trainee.disqOther),
      disqOtherReason: trainee.disqOtherReason ?? "",
      reviewerName: trainee.reviewerName ?? "",
      trainingStatus: trainee.trainingStatus ?? "훈련중",
      phone: trainee.phone ?? "",
      email: trainee.email ?? "",
      schoolName: trainee.schoolName ?? "",
      major: trainee.major ?? ""
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(initialForm);
    setActiveMenu("form");
  }

  function printStatusSheet() {
    if (!viewingTrainee) return;
    window.print();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    try {
      const payload = { ...form, course_id: selectedCourse?.id };
      if (editingId) {
        await api.put(`/trainees/${editingId}`, payload);
        setMessage("훈련생 정보가 수정되었습니다.");
      } else {
        await api.post("/trainees", payload);
        setMessage("훈련생이 등록되었습니다.");
      }
      resetForm();
      fetchTrainees();
    } catch (error) {
      setMessage(error.response?.data?.message ?? "저장에 실패했습니다.");
    }
  }

  function parseXlsxBirthYear(raw) {
    if (!raw) return 1990;
    const s = String(raw).replace(/\D/g, "");
    if (s.length < 6) return 1990;
    const yy = parseInt(s.slice(0, 2), 10);
    return yy <= 29 ? 2000 + yy : 1900 + yy;
  }

  function mapTrainingStatus(raw) {
    if (!raw) return "훈련중";
    if (raw.includes("중도탈락")) return "중도탈락";
    if (raw.includes("정상수료") || raw.includes("수료")) return "정상수료";
    return "훈련중";
  }

  function mapEducationLevel(raw) {
    if (!raw) return "highschool";
    if (raw.includes("대학원")) return "graduate";
    if (raw.includes("대학교") || raw.includes("대학") || raw.includes("학점은행")) return "university";
    if (raw.includes("고등학교") || raw.includes("고등")) return "highschool";
    return "highschool";
  }

  async function handleXlsxUpload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!selectedCourse) { alert("먼저 훈련과정을 선택하세요."); return; }

    setXlsxUploading(true);
    setMessage("");
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

      if (rows.length < 2) { alert("데이터가 없습니다."); return; }

      // 헤더 행에서 컬럼 인덱스 탐색
      const header = rows[0].map(h => String(h).trim());
      const ci = (keywords) => {
        for (const kw of keywords) {
          const idx = header.findIndex(h => h.includes(kw));
          if (idx >= 0) return idx;
        }
        return -1;
      };
      const iName   = ci(["이름", "성명"]);
      const iBirth  = ci(["생년월일", "생년"]);
      const iPhone  = ci(["전화", "연락처", "핸드폰"]);
      const iSchool = ci(["학교", "최종학교"]);
      const iMajor  = ci(["전공", "학과", "계열"]);
      const iStatus = ci(["교육상태", "훈련상태", "상태", "수료"]);

      const results = { ok: 0, skip: 0, errors: [] };
      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        const name = iName >= 0 ? String(row[iName] ?? "").trim() : "";
        if (!name) continue;

        const birthYear = iBirth >= 0 ? parseXlsxBirthYear(row[iBirth]) : 1990;
        const phone     = iPhone >= 0 ? String(row[iPhone] ?? "").trim() : "";
        const schoolRaw = iSchool >= 0 ? String(row[iSchool] ?? "").trim() : "";
        const major     = iMajor >= 0 ? String(row[iMajor] ?? "").trim() : "";
        const statusRaw = iStatus >= 0 ? String(row[iStatus] ?? "").trim() : "";

        const payload = {
          ...initialForm,
          name,
          birthYear,
          phone,
          schoolName: schoolRaw,
          major,
          trainingStatus: mapTrainingStatus(statusRaw),
          educationLevel: mapEducationLevel(schoolRaw),
          course_id: selectedCourse.id,
        };

        try {
          await api.post("/trainees", payload);
          results.ok++;
        } catch (err) {
          results.errors.push(`${name}: ${err.response?.data?.message ?? err.message}`);
          results.skip++;
        }
      }

      fetchTrainees();
      let msg = `엑셀 업로드 완료: ${results.ok}명 등록`;
      if (results.skip > 0) msg += `, ${results.skip}명 실패`;
      setMessage(msg);
      if (results.errors.length > 0) {
        console.warn("업로드 오류:", results.errors);
      }
    } catch (err) {
      setMessage("엑셀 파일 읽기에 실패했습니다: " + err.message);
    } finally {
      setXlsxUploading(false);
    }
  }

  async function handleDelete(id) {
    const ok = window.confirm("정말 삭제하시겠습니까?");
    if (!ok) return;
    setMessage("");
    try {
      await api.delete(`/trainees/${id}`);
      setMessage("훈련생이 삭제되었습니다.");
      if (editingId === id) resetForm();
      if (viewingId === id) setViewingId(null);
      fetchTrainees();
    } catch (error) {
      setMessage(error.response?.data?.message ?? "삭제에 실패했습니다.");
    }
  }

  function startCellEdit(traineeId, roundNum) {
    const current = scores[traineeId]?.[roundNum];
    setEditingCell({ traineeId, roundNum });
    setCellDraft(current?.score != null ? String(current.score) : "");
  }

  async function saveCellScore() {
    if (!editingCell) return;
    const { traineeId, roundNum } = editingCell;
    const prev = scores[traineeId]?.[roundNum] ?? {};
    setEditingCell(null);
    const scoreVal = cellDraft === "" ? null : Number(cellDraft);
    const payload = { ...prev, score: scoreVal };
    try {
      await api.put(`/scores/${traineeId}/${roundNum}`, payload);
      setScores((s) => ({
        ...s,
        [traineeId]: { ...(s[traineeId] ?? {}), [roundNum]: { ...prev, score: scoreVal } }
      }));
    } catch (_) {}
  }

  function openScoreModal(trainee, round) {
    const entry = getEntry(trainee.id, round.num) ?? {};
    setScoreModal({ trainee, round });
    setModalForm({
      score: entry.score != null ? String(entry.score) : "",
      regular_score: entry.regular_score != null ? String(entry.regular_score) : "",
      retest1_score: entry.retest1_score != null ? String(entry.retest1_score) : "",
      retest2_score: entry.retest2_score != null ? String(entry.retest2_score) : "",
      achievement_level: entry.achievement_level != null ? String(entry.achievement_level) : "",
      pass_fail: entry.pass_fail ?? "",
      instructor_comment: entry.instructor_comment ?? "",
      score_knowledge: entry.score_knowledge != null ? String(entry.score_knowledge) : "",
      score_skill: entry.score_skill != null ? String(entry.score_skill) : "",
      score_attitude: entry.score_attitude != null ? String(entry.score_attitude) : "",
      score_artifact: entry.score_artifact != null ? String(entry.score_artifact) : ""
    });
  }

  function closeScoreModal() {
    setScoreModal(null);
    setModalForm({});
  }

  function calcModalFinal() {
    const r2 = modalForm.retest2_score !== "" ? Number(modalForm.retest2_score) : null;
    const r1 = modalForm.retest1_score !== "" ? Number(modalForm.retest1_score) : null;
    const rg = modalForm.regular_score !== "" ? Number(modalForm.regular_score) : null;
    return r2 ?? r1 ?? rg ?? (modalForm.score !== "" ? Number(modalForm.score) : null);
  }

  async function saveScoreModal() {
    if (!scoreModal) return;
    const { trainee, round } = scoreModal;
    const finalScore = calcModalFinal();
    const autoLevel = deriveAchievementLevel(finalScore);
    const autoPassFail = finalScore == null ? null : finalScore >= 60 ? "Y" : "N";
    const payload = {
      score: finalScore,
      regular_score: modalForm.regular_score !== "" ? Number(modalForm.regular_score) : null,
      retest1_score: modalForm.retest1_score !== "" ? Number(modalForm.retest1_score) : null,
      retest2_score: modalForm.retest2_score !== "" ? Number(modalForm.retest2_score) : null,
      achievement_level: modalForm.achievement_level !== "" ? Number(modalForm.achievement_level) : autoLevel,
      pass_fail: modalForm.pass_fail !== "" ? modalForm.pass_fail : autoPassFail,
      instructor_comment: modalForm.instructor_comment,
      score_knowledge: modalForm.score_knowledge !== "" ? Number(modalForm.score_knowledge) : null,
      score_skill: modalForm.score_skill !== "" ? Number(modalForm.score_skill) : null,
      score_attitude: modalForm.score_attitude !== "" ? Number(modalForm.score_attitude) : null,
      score_artifact: modalForm.score_artifact !== "" ? Number(modalForm.score_artifact) : null
    };
    try {
      await api.put(`/scores/${trainee.id}/${round.num}`, payload);
      setScores((s) => ({
        ...s,
        [trainee.id]: { ...(s[trainee.id] ?? {}), [round.num]: payload }
      }));
      closeScoreModal();
    } catch (_) {}
  }

  function markClass(value, expected) {
    return value === expected ? "picked" : "";
  }

  function toggleCheckbox(key) {
    setForm((prev) => {
      const next = !prev[key];
      if (key === "disqOther" && !next) {
        return { ...prev, [key]: next, disqOtherReason: "" };
      }
      return { ...prev, [key]: next };
    });
  }

  function toPayload(trainee) {
    return {
      name: trainee.name,
      birthYear: trainee.birthYear,
      preEvaluationScore: trainee.preEvaluationScore,
      completedTrainingCount: trainee.completedTrainingCount,
      educationLevel: trainee.educationLevel,
      experienceYears: trainee.experienceYears,
      aptitudeGood: Boolean(trainee.aptitudeGood),
      employmentPlanLevel: trainee.employmentPlanLevel,
      majorKnowledgeLevel: trainee.majorKnowledgeLevel,
      motivationLevel: trainee.motivationLevel,
      personalityLevel: trainee.personalityLevel,
      adaptabilityLevel: trainee.adaptabilityLevel,
      willingnessLevel: trainee.willingnessLevel,
      bonusPoints: trainee.bonusPoints,
      notes: trainee.notes ?? "",
      disqCourseDropout: Boolean(trainee.disqCourseDropout),
      disqDuplicateTraining: Boolean(trainee.disqDuplicateTraining),
      disqLaborOffice: Boolean(trainee.disqLaborOffice),
      disqMaladaptation: Boolean(trainee.disqMaladaptation),
      disqCurrentStudent: Boolean(trainee.disqCurrentStudent),
      disqBusinessOwner: Boolean(trainee.disqBusinessOwner),
      disqOther: Boolean(trainee.disqOther),
      disqOtherReason: trainee.disqOtherReason ?? "",
      reviewerName: trainee.reviewerName ?? "",
      trainingStatus: trainee.trainingStatus ?? "훈련중",
      phone: trainee.phone ?? "",
      email: trainee.email ?? "",
      schoolName: trainee.schoolName ?? "",
      major: trainee.major ?? ""
    };
  }

  function updateStatusDraft(key, value) {
    setStatusDraft((prev) => {
      if (!prev) return prev;
      if (key === "disqOther" && !value) {
        return { ...prev, disqOther: false, disqOtherReason: "" };
      }
      return { ...prev, [key]: value };
    });
  }

  async function saveStatusSheet() {
    if (!viewingTrainee || !statusDraft) return;
    const next = {
      ...viewingTrainee,
      ...statusDraft
    };
    try {
      await api.put(`/trainees/${viewingTrainee.id}`, toPayload(next));
      setMessage("현황표 내용이 저장되었습니다.");
      fetchTrainees();
    } catch (error) {
      setMessage(error.response?.data?.message ?? "현황표 저장에 실패했습니다.");
    }
  }

  if (!selectedCourse) {
    return (
      <div className="page">
        <header>
          <h1>이수자 평가 시스템</h1>
          <p>훈련과정을 선택하여 관리를 시작하세요</p>
        </header>
        <div className="course-home">
          <div className="course-home-head">
            <h2>훈련과정 목록</h2>
            <div className="course-home-actions">
              <label className="btn-hrdnet-pdf" title="HRD-Net 통합심사 신청정보 PDF로 과정 자동 등록">
                {hrdnetParsing ? "분석 중..." : "HRD-Net PDF 가져오기"}
                <input type="file" accept=".pdf" hidden onChange={handleHrdnetPdf} disabled={hrdnetParsing} />
              </label>
              <button onClick={() => { setShowCourseForm(true); setEditingCourseId(null); setCourseForm({ name: "", org_name: "", period_start: "", period_end: "", description: "" }); }}>+ 새 훈련과정</button>
            </div>
          </div>

          {/* ── HRD-Net 미리보기 모달 ── */}
          {hrdnetPreview && (
            <div className="hrdnet-overlay" onClick={() => setHrdnetPreview(null)}>
              <div className="hrdnet-modal" onClick={e => e.stopPropagation()}>
                <h3>HRD-Net PDF 파싱 결과</h3>
                <p className="hrdnet-hint">아래 내용으로 과정이 생성됩니다. 확인 후 적용하세요.</p>
                {hrdnetPreview._debug_curriculum_lines?.length > 0 && (
                  <details style={{ marginBottom: 8 }}>
                    <summary style={{ fontSize: 12, color: "#868e96", cursor: "pointer" }}>
                      📋 교과편성연계표 원문 라인 보기 ({hrdnetPreview._debug_curriculum_lines.length}줄)
                    </summary>
                    <pre style={{ fontSize: 11, background: "#f8f9fa", padding: "8px 12px", borderRadius: 4, maxHeight: 200, overflowY: "auto", color: "#495057", marginTop: 4 }}>
                      {hrdnetPreview._debug_curriculum_lines.join("\n")}
                    </pre>
                  </details>
                )}

                <section>
                  <h4>과정 정보</h4>
                  <table className="hrdnet-table">
                    <tbody>
                      <tr><th>과정명</th><td>
                        <input value={hrdnetPreview.course.name}
                          onChange={e => setHrdnetPreview(p => ({ ...p, course: { ...p.course, name: e.target.value } }))} />
                      </td></tr>
                      <tr><th>운영기관</th><td>
                        <input value={hrdnetPreview.course.org_name}
                          onChange={e => setHrdnetPreview(p => ({ ...p, course: { ...p.course, org_name: e.target.value } }))} />
                      </td></tr>
                      <tr><th>설명</th><td>
                        <input value={hrdnetPreview.course.description}
                          onChange={e => setHrdnetPreview(p => ({ ...p, course: { ...p.course, description: e.target.value } }))} />
                      </td></tr>
                    </tbody>
                  </table>
                </section>

                <section>
                  <h4>
                    교과목
                    <span className="hrdnet-section-count">{hrdnetPreview.subjects.length}개</span>
                  </h4>
                  <div className="hrdnet-list">
                    {hrdnetPreview.subjects.map((s, i) => (
                      <div key={i} className="hrdnet-item" style={{ flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
                          <span className={`subject-type-badge badge-${s.subject_type || "ncs_major"}`}>
                            {{ ncs_major: "전공", ncs_liberal: "소양", non_ncs_theory: "비NCS이론", non_ncs_practice: "비NCS실기" }[s.subject_type] || "전공"}
                          </span>
                          <span className="hrdnet-item-name" style={{ fontWeight: 700 }}>{s.name}</span>
                          <span className="hrdnet-item-meta">
                            {s.training_hours > 0 && `총 ${s.training_hours}h`}
                            {s.teaching_method && ` | ${s.teaching_method}`}
                          </span>
                          <button className="hrdnet-remove" style={{ marginLeft: "auto" }} onClick={() =>
                            setHrdnetPreview(p => ({ ...p, subjects: p.subjects.filter((_, j) => j !== i) }))
                          }>×</button>
                        </div>
                        {/* 능력단위 서브 목록 */}
                        {s.ncs_units?.length > 0 ? (
                          <div style={{ paddingLeft: 16, display: "flex", flexDirection: "column", gap: 2 }}>
                            {s.ncs_units.map((u, ui) => (
                              <div key={ui} style={{ display: "flex", gap: 8, fontSize: 12, color: "#495057" }}>
                                <span style={{ color: "#adb5bd" }}>{ui + 1}.</span>
                                <span style={{ fontFamily: "monospace", color: "#868e96", fontSize: 11 }}>[{u.ncs_unit_code}]</span>
                                <span>{u.ncs_unit_name}</span>
                                <span style={{ color: "#1971c2" }}>수준{u.ncs_level}</span>
                                <span>{u.training_hours}h</span>
                                {u.eval_method && <span style={{ color: "#7048e8" }}>{u.eval_method}</span>}
                              </div>
                            ))}
                          </div>
                        ) : s.ncs_unit_code ? (
                          <div style={{ paddingLeft: 16, fontSize: 12, color: "#495057" }}>
                            <span style={{ fontFamily: "monospace", color: "#868e96" }}>[{s.ncs_unit_code}]</span>
                            {" "}{s.ncs_unit_name}
                            {s.ncs_level > 0 && ` 수준${s.ncs_level}`}
                            {s.training_hours > 0 && ` ${s.training_hours}h`}
                            {s.eval_method && ` ${s.eval_method}`}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>

                {hrdnetPreview.instructors?.length > 0 && (
                  <section>
                    <h4>훈련교·강사 <span className="hrdnet-section-count">{hrdnetPreview.instructors.length}명</span></h4>
                    <div className="hrdnet-list">
                      {hrdnetPreview.instructors.map((inst, i) => (
                        <div key={i} className="hrdnet-item">
                          <span className="hrdnet-item-name">{inst.name}</span>
                          <span className="hrdnet-item-meta">{inst.department} [{inst.specialization}] {inst.note}</span>
                          <button className="hrdnet-remove" onClick={() =>
                            setHrdnetPreview(p => ({ ...p, instructors: p.instructors.filter((_, j) => j !== i) }))
                          }>×</button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {hrdnetPreview.facilities?.length > 0 && (
                  <section>
                    <h4>훈련시설 <span className="hrdnet-section-count">{hrdnetPreview.facilities.length}개</span></h4>
                    <div className="hrdnet-list">
                      {hrdnetPreview.facilities.map((f, i) => (
                        <div key={i} className="hrdnet-item">
                          <span className="hrdnet-item-name">{f.name}</span>
                          <span className="hrdnet-item-meta">{f.facility_type} / {f.area}㎡ / {f.is_rented ? "임차" : "자가"}</span>
                          <button className="hrdnet-remove" onClick={() =>
                            setHrdnetPreview(p => ({ ...p, facilities: p.facilities.filter((_, j) => j !== i) }))
                          }>×</button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {hrdnetPreview.equipment?.length > 0 && (
                  <section>
                    <h4>훈련장비 <span className="hrdnet-section-count">{hrdnetPreview.equipment.length}종</span></h4>
                    <div>
                      {hrdnetPreview.equipment.map((e, i) => (
                        <div key={i} className="hrdnet-equip-item">
                          <span className="hrdnet-equip-num">{e.num}</span>
                          <span className={`hrdnet-equip-badge ${e.shared === "전용" ? "badge-private" : "badge-shared"}`}>{e.shared}</span>
                          <span className="hrdnet-equip-name">{e.name}</span>
                          <span className="hrdnet-equip-qty">{e.quantity != null ? `${e.quantity}개` : ""}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {hrdnetPreview.textbooks?.length > 0 && (
                  <section>
                    <h4>훈련교재 <span className="hrdnet-section-count">{hrdnetPreview.textbooks.length}권</span></h4>
                    <div>
                      {hrdnetPreview.textbooks.map((t, i) => (
                        <div key={i} className="hrdnet-book-item">
                          <span className="hrdnet-book-num">{t.num}</span>
                          <span className="hrdnet-book-type">{t.book_type}</span>
                          <div className="hrdnet-book-info">
                            <div className="hrdnet-book-title">{t.title}</div>
                            <div className="hrdnet-book-meta">{[t.author, t.publisher, t.publish_date].filter(Boolean).join(" · ")}</div>
                          </div>
                          <span className="hrdnet-book-price">{t.price > 0 ? `${t.price.toLocaleString()}원` : "무료"}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <div className="hrdnet-footer">
                  <button className="hrdnet-apply-btn" onClick={applyHrdnet} disabled={hrdnetApplying}>
                    {hrdnetApplying ? "적용 중..." : "과정 생성 및 적용"}
                  </button>
                  <button className="secondary" onClick={() => setHrdnetPreview(null)}>취소</button>
                </div>
              </div>
            </div>
          )}

          {showCourseForm && (
            <div className="course-form-box">
              <h3>{editingCourseId ? "훈련과정 수정" : "훈련과정 등록"}</h3>
              <form onSubmit={saveCourse} className="course-form-grid">
                <label>과정명 *<input required value={courseForm.name} onChange={e => setCourseForm(p => ({ ...p, name: e.target.value }))} /></label>
                <label>운영기관<input value={courseForm.org_name} onChange={e => setCourseForm(p => ({ ...p, org_name: e.target.value }))} /></label>
                <label>시작일<input type="date" value={courseForm.period_start} onChange={e => setCourseForm(p => ({ ...p, period_start: e.target.value }))} /></label>
                <label>종료일<input type="date" value={courseForm.period_end} onChange={e => setCourseForm(p => ({ ...p, period_end: e.target.value }))} /></label>
                <label className="full">설명<input value={courseForm.description} onChange={e => setCourseForm(p => ({ ...p, description: e.target.value }))} /></label>
                <div className="actions full">
                  <button type="submit">{editingCourseId ? "수정 저장" : "등록"}</button>
                  <button type="button" className="secondary" onClick={() => { setShowCourseForm(false); setEditingCourseId(null); }}>취소</button>
                </div>
              </form>
            </div>
          )}
          <div className="course-cards">
            {courses.length === 0 && !showCourseForm && (
              <p style={{ color: "#999", margin: "24px 0" }}>등록된 훈련과정이 없습니다. 새 훈련과정을 추가하거나 HRD-Net PDF를 가져오세요.</p>
            )}
            {courses.map(c => (
              <div key={c.id} className="course-card" onClick={() => selectCourse(c)}>
                <div className="course-card-name">{c.name}</div>
                {c.org_name && <div className="course-card-org">{c.org_name}</div>}
                {(c.period_start || c.period_end) && (
                  <div className="course-card-period">{c.period_start} ~ {c.period_end}</div>
                )}
                {c.description && <div className="course-card-desc">{c.description}</div>}
                <div className="course-card-actions" onClick={e => e.stopPropagation()}>
                  <button onClick={() => { setEditingCourseId(c.id); setCourseForm({ name: c.name, org_name: c.org_name || "", period_start: c.period_start || "", period_end: c.period_end || "", description: c.description || "" }); setShowCourseForm(true); }}>수정</button>
                  <button className="danger" onClick={() => deleteCourse(c.id, c.name)}>삭제</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header>
        <h1>이수자 평가 시스템</h1>
        <div className="course-bar no-print">
          <button className="course-back-btn" onClick={() => setSelectedCourse(null)}>← 과정 목록</button>
          <span className="course-bar-name">{selectedCourse.name}</span>
          {(selectedCourse.period_start || selectedCourse.period_end) && (
            <span className="course-bar-period">{selectedCourse.period_start} ~ {selectedCourse.period_end}</span>
          )}
        </div>
      </header>
      <nav className="top-menu no-print">
        <button
          className={activeMenu === "form" ? "active" : ""}
          onClick={() => setActiveMenu("form")}
        >
          훈련생 등록/수정
        </button>
        <button
          className={activeMenu === "list" ? "active" : ""}
          onClick={() => setActiveMenu("list")}
        >
          훈련생 목록
        </button>
        <button
          className={activeMenu === "status" ? "active" : ""}
          onClick={() => setActiveMenu("status")}
          disabled={!viewingTrainee}
        >
          현황표
        </button>
        <button
          className={activeMenu === "grades" ? "active" : ""}
          onClick={() => setActiveMenu("grades")}
        >
          종합성적표
        </button>
        <button
          className={activeMenu === "individual" ? "active" : ""}
          onClick={() => setActiveMenu("individual")}
        >
          개인성적
        </button>
        <button
          className={activeMenu === "instructors" ? "active" : ""}
          onClick={() => setActiveMenu("instructors")}
        >
          교강사 관리
        </button>
        <button
          className={activeMenu === "subjects" ? "active" : ""}
          onClick={() => setActiveMenu("subjects")}
        >
          교과목 관리
        </button>
        <button
          className={activeMenu === "report" ? "active" : ""}
          onClick={() => setActiveMenu("report")}
        >
          평가결과
        </button>
        <button
          className={activeMenu === "eval" ? "active" : ""}
          onClick={() => setActiveMenu("eval")}
        >
          평가개요서
        </button>
        <button
          className={activeMenu === "settings" ? "active" : ""}
          onClick={() => setActiveMenu("settings")}
        >
          과정 설정
        </button>
      </nav>

      {activeMenu === "form" && (
      <section className="panel">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>{editingId ? "훈련생 정보 수정" : "훈련생 정보 등록"}</h2>
          <label className="btn-xlsx-upload" title="엑셀 파일로 훈련생 일괄 등록 (헤더: 이름, 생년월일, 전화, 학교, 전공, 교육상태)">
            {xlsxUploading ? "업로드 중..." : "엑셀 업로드"}
            <input
              ref={xlsxInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              hidden
              onChange={handleXlsxUpload}
              disabled={xlsxUploading}
            />
          </label>
        </div>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            훈련생명
            <input
              required
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
            />
          </label>
          <label>
            출생연도
            <input
              type="number"
              min="1950"
              max="2010"
              value={form.birthYear}
              onChange={(e) => updateField("birthYear", Number(e.target.value))}
            />
          </label>
          <label>
            사전평가(0~30)
            <input
              type="number"
              min="0"
              max="30"
              value={form.preEvaluationScore}
              onChange={(e) =>
                updateField("preEvaluationScore", Number(e.target.value))
              }
            />
          </label>
          <label>
            수강횟수
            <input
              type="number"
              min="0"
              value={form.completedTrainingCount}
              onChange={(e) =>
                updateField("completedTrainingCount", Number(e.target.value))
              }
            />
          </label>
          <label>
            학력
            <select
              value={form.educationLevel}
              onChange={(e) => updateField("educationLevel", e.target.value)}
            >
              <option value="college">초대졸 이상</option>
              <option value="highschool">고졸</option>
              <option value="underHighschool">고졸 미만</option>
            </select>
          </label>
          <label>
            관련 경력(년)
            <input
              type="number"
              min="0"
              value={form.experienceYears}
              onChange={(e) => updateField("experienceYears", Number(e.target.value))}
            />
          </label>
          <label>
            적성검사(적합 여부)
            <select
              value={form.aptitudeGood ? "yes" : "no"}
              onChange={(e) => updateField("aptitudeGood", e.target.value === "yes")}
            >
              <option value="yes">적합</option>
              <option value="no">부적합</option>
            </select>
          </label>
          <label>
            취업의사
            <select
              value={form.employmentPlanLevel}
              onChange={(e) => updateField("employmentPlanLevel", e.target.value)}
            >
              <option value="high">상</option>
              <option value="mid">중</option>
              <option value="low">하</option>
            </select>
          </label>
          <label>
            전공지식
            <select
              value={form.majorKnowledgeLevel}
              onChange={(e) => updateField("majorKnowledgeLevel", e.target.value)}
            >
              <option value="high">상</option>
              <option value="mid">중</option>
              <option value="low">하</option>
            </select>
          </label>
          <label>
            훈련적응도
            <select
              value={form.adaptabilityLevel}
              onChange={(e) => updateField("adaptabilityLevel", e.target.value)}
            >
              <option value="high">상</option>
              <option value="mid">중</option>
              <option value="low">하</option>
            </select>
          </label>
          <label>
            인성평가
            <select
              value={form.personalityLevel}
              onChange={(e) => updateField("personalityLevel", e.target.value)}
            >
              <option value="high">상</option>
              <option value="mid">중</option>
              <option value="low">하</option>
            </select>
          </label>
          <label>
            훈련의의도
            <select
              value={form.willingnessLevel}
              onChange={(e) => updateField("willingnessLevel", e.target.value)}
            >
              <option value="high">상</option>
              <option value="mid">중</option>
              <option value="low">하</option>
            </select>
          </label>
          <label>
            훈련열의
            <select
              value={form.motivationLevel}
              onChange={(e) => updateField("motivationLevel", e.target.value)}
            >
              <option value="high">상</option>
              <option value="mid">중</option>
              <option value="low">하</option>
            </select>
          </label>
          <label>
            가산점(0~5)
            <input
              type="number"
              min="0"
              max="5"
              value={form.bonusPoints}
              onChange={(e) => updateField("bonusPoints", Number(e.target.value))}
            />
          </label>
          <label>
            연락처
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="010-0000-0000"
            />
          </label>
          <label>
            이메일
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="example@email.com"
            />
          </label>
          <label>
            출신학교
            <input
              value={form.schoolName}
              onChange={(e) => updateField("schoolName", e.target.value)}
            />
          </label>
          <label>
            전공
            <input
              value={form.major}
              onChange={(e) => updateField("major", e.target.value)}
            />
          </label>
          <label>
            훈련상태
            <select
              value={form.trainingStatus}
              onChange={(e) => updateField("trainingStatus", e.target.value)}
            >
              <option value="훈련중">훈련중</option>
              <option value="중도탈락">중도탈락</option>
            </select>
          </label>
          <label className="full">
            비고
            <textarea
              rows="2"
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </label>
          <div className="full disq-editor">
            <strong>훈련 부적격자 항목(체크 시 불합격)</strong>
            <div className="disq-item"><input type="checkbox" checked={form.disqCourseDropout} onChange={() => toggleCheckbox("disqCourseDropout")} /> <span>국가기간전략산업직종 훈련 미수자(중도탈락)</span></div>
            <div className="disq-item"><input type="checkbox" checked={form.disqDuplicateTraining} onChange={() => toggleCheckbox("disqDuplicateTraining")} /> <span>중복 훈련수강자</span></div>
            <div className="disq-item"><input type="checkbox" checked={form.disqLaborOffice} onChange={() => toggleCheckbox("disqLaborOffice")} /> <span>지방노동관서장이 부적격하다고 인정한 자</span></div>
            <div className="disq-item"><input type="checkbox" checked={form.disqMaladaptation} onChange={() => toggleCheckbox("disqMaladaptation")} /> <span>훈련부적응 해소 우려자</span></div>
            <div className="disq-item"><input type="checkbox" checked={form.disqCurrentStudent} onChange={() => toggleCheckbox("disqCurrentStudent")} /> <span>현재 고등학교 또는 전문대학 이상의 학교 재학중인 자</span></div>
            <div className="disq-item"><input type="checkbox" checked={form.disqBusinessOwner} onChange={() => toggleCheckbox("disqBusinessOwner")} /> <span>사업자등록증소지자(영세자영업자 제외)</span></div>
            <div className="disq-item other-row">
              <input type="checkbox" checked={form.disqOther} onChange={() => toggleCheckbox("disqOther")} /> 기타
              <input
                type="text"
                placeholder="기타 사유 입력"
                disabled={!form.disqOther}
                value={form.disqOtherReason}
                onChange={(e) => updateField("disqOtherReason", e.target.value)}
              />
            </div>
          </div>
          <div className="actions full">
            <button type="submit">{editingId ? "수정 저장" : "신규 등록"}</button>
            {editingId && (
              <button type="button" onClick={resetForm} className="secondary">
                수정 취소
              </button>
            )}
          </div>
          <label className="full">
            심사 담당(담당교사)
            <input
              value={form.reviewerName}
              onChange={(e) => updateField("reviewerName", e.target.value)}
              placeholder="담당교사 이름 입력"
            />
          </label>
        </form>
        {message && <p className="message">{message}</p>}
      </section>
      )}

      {activeMenu === "list" && (
      <section className="panel">
        <h2>선발 배점 결과</h2>
        {loading ? (
          <p>불러오는 중...</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>이름</th>
                <th>사전평가</th>
                <th>수강횟수</th>
                <th>나이</th>
                <th>학력</th>
                <th>경력</th>
                <th>적성</th>
                <th>취업</th>
                <th>전공</th>
                <th>훈련열의</th>
                <th>인성</th>
                <th>적응</th>
                <th>의도</th>
                <th>가산점</th>
                <th>총점</th>
                <th>부적격</th>
                <th>최종선발</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {trainees.map((t) => (
                <tr
                  key={t.id}
                  className={viewingId === t.id ? "active" : ""}
                  onClick={() => {
                    setViewingId(t.id);
                    setActiveMenu("status");
                  }}
                >
                  <td>{t.name}</td>
                  <td>{t.score.breakdown.preEvaluation}</td>
                  <td>{t.score.breakdown.completedTraining}</td>
                  <td>{t.score.breakdown.ageScore}</td>
                  <td>{t.score.breakdown.education}</td>
                  <td>{t.score.breakdown.experience}</td>
                  <td>{t.score.breakdown.aptitude}</td>
                  <td>{t.score.breakdown.employmentPlan}</td>
                  <td>{t.score.breakdown.majorKnowledge}</td>
                  <td>{t.score.breakdown.motivation}</td>
                  <td>{t.score.breakdown.personality}</td>
                  <td>{t.score.breakdown.adaptability}</td>
                  <td>{t.score.breakdown.willingness}</td>
                  <td>{t.score.breakdown.bonusPoints}</td>
                  <td>
                    <strong>{t.score.total}</strong>
                  </td>
                  <td>{hasDisqualification(t) ? "해당" : "-"}</td>
                  <td>
                    <strong className={hasDisqualification(t) ? "fail" : "pass"}>
                      {hasDisqualification(t) ? "불합격" : "합격"}
                    </strong>
                  </td>
                  <td className="manage">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        startEdit(t);
                      }}
                    >
                      수정
                    </button>
                    <button
                      className="danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(t.id);
                      }}
                    >
                      삭제
                    </button>
                  </td>
                </tr>
              ))}
              {trainees.length === 0 && (
                <tr>
                  <td colSpan="18">등록된 훈련생이 없습니다.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </section>
      )}

      {activeMenu === "status" && viewingTrainee && (
        <section className="panel status-sheet">
          <div className="status-head no-print">
            <h2>훈련생 현황표</h2>
            <div className="status-actions">
              <button onClick={saveStatusSheet}>현황표 저장</button>
              <button onClick={printStatusSheet}>PDF 프린트</button>
            </div>
          </div>
          <div className="print-sheet form-like">
            <table className="title-table">
              <tbody>
                <tr>
                  <td colSpan="2" className="main-title">훈련생모집 * 선발 배점표</td>
                </tr>
                <tr>
                  <td className="course-name">
                    <strong>과정명(훈련기간)</strong>
                    <div>{selectedCourse?.name}</div>
                    <div>{[selectedCourse?.period_start, selectedCourse?.period_end].filter(Boolean).join(" ~ ")}</div>
                  </td>
                  <td className="trainee-box">
                    <strong>훈련생명</strong>
                    <div className="trainee-name">{viewingTrainee.name}</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="score-form">
              <thead>
                <tr>
                  <th>문항</th>
                  <th>배점</th>
                  <th>세부항목</th>
                  <th>5점</th>
                  <th>3점</th>
                  <th>1점</th>
                  <th>점수</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>1</td><td>사전평가(30)</td><td>사전평가 시험점수 입력(30점 환산점수)</td>
                  <td colSpan="3"></td><td>{viewingTrainee.score.breakdown.preEvaluation}</td>
                </tr>
                <tr>
                  <td>2</td><td>수강횟수(5)</td><td>유사훈련과정 수강 이력</td>
                  <td className={markClass(viewingTrainee.score.breakdown.completedTraining, 5)}>이력있음</td>
                  <td></td>
                  <td className={markClass(viewingTrainee.score.breakdown.completedTraining, 1)}>이력없음</td>
                  <td>{viewingTrainee.score.breakdown.completedTraining}</td>
                </tr>
                <tr>
                  <td>3</td><td>연령(5)</td><td>40세 미만/40~50세/50세 초과</td>
                  <td className={markClass(viewingTrainee.score.breakdown.ageScore, 5)}>40세 미만</td>
                  <td className={markClass(viewingTrainee.score.breakdown.ageScore, 3)}>40세~50세</td>
                  <td className={markClass(viewingTrainee.score.breakdown.ageScore, 1)}>50세 초과</td>
                  <td>{viewingTrainee.score.breakdown.ageScore}</td>
                </tr>
                <tr>
                  <td>4</td><td>학력(5)</td><td>훈련분야 관련 학과</td>
                  <td className={markClass(viewingTrainee.score.breakdown.education, 5)}>초대졸 이상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.education, 3)}>고졸</td>
                  <td className={markClass(viewingTrainee.score.breakdown.education, 1)}>고졸 미만</td>
                  <td>{viewingTrainee.score.breakdown.education}</td>
                </tr>
                <tr>
                  <td>5</td><td>경력(5)</td><td>훈련분야 관련 경력</td>
                  <td className={markClass(viewingTrainee.score.breakdown.experience, 5)}>관련학과</td>
                  <td className={markClass(viewingTrainee.score.breakdown.experience, 3)}>관련분야 외 경력</td>
                  <td className={markClass(viewingTrainee.score.breakdown.experience, 1)}>경력없음</td>
                  <td>{viewingTrainee.score.breakdown.experience}</td>
                </tr>
                <tr>
                  <td>6</td><td>적성검사(20)</td><td>NCS 적성검사 환산 점수</td>
                  <td className={markClass(viewingTrainee.score.breakdown.aptitude, 10)}>적합</td>
                  <td></td>
                  <td className={markClass(viewingTrainee.score.breakdown.aptitude, 5)}>부적합</td>
                  <td>{viewingTrainee.score.breakdown.aptitude}</td>
                </tr>
                <tr>
                  <td>7</td><td>취업의사(5)</td><td>취업 계획 보유 여부</td>
                  <td className={markClass(viewingTrainee.score.breakdown.employmentPlan, 5)}>상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.employmentPlan, 3)}>중</td>
                  <td className={markClass(viewingTrainee.score.breakdown.employmentPlan, 1)}>하</td>
                  <td>{viewingTrainee.score.breakdown.employmentPlan}</td>
                </tr>
                <tr>
                  <td>8</td><td>전공지식(5)</td><td>관련 전공지식 정도</td>
                  <td className={markClass(viewingTrainee.score.breakdown.majorKnowledge, 5)}>상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.majorKnowledge, 3)}>중</td>
                  <td className={markClass(viewingTrainee.score.breakdown.majorKnowledge, 1)}>하</td>
                  <td>{viewingTrainee.score.breakdown.majorKnowledge}</td>
                </tr>
                <tr>
                  <td>9</td><td>훈련적응도(5)</td><td>훈련 참여 적응력</td>
                  <td className={markClass(viewingTrainee.score.breakdown.adaptability, 5)}>상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.adaptability, 3)}>중</td>
                  <td className={markClass(viewingTrainee.score.breakdown.adaptability, 1)}>하</td>
                  <td>{viewingTrainee.score.breakdown.adaptability}</td>
                </tr>
                <tr>
                  <td>10</td><td>인성평가(5)</td><td>신성실성, 대인관계, 적응력</td>
                  <td className={markClass(viewingTrainee.score.breakdown.personality, 5)}>상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.personality, 3)}>중</td>
                  <td className={markClass(viewingTrainee.score.breakdown.personality, 1)}>하</td>
                  <td>{viewingTrainee.score.breakdown.personality}</td>
                </tr>
                <tr>
                  <td>11</td><td>현장적응도(5)</td><td>훈련직종 적응능력</td>
                  <td className={markClass(viewingTrainee.score.breakdown.adaptability, 5)}>상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.adaptability, 3)}>중</td>
                  <td className={markClass(viewingTrainee.score.breakdown.adaptability, 1)}>하</td>
                  <td>{viewingTrainee.score.breakdown.adaptability}</td>
                </tr>
                <tr>
                  <td>12</td><td>훈련열의도(5)</td><td>훈련에 대한 의욕</td>
                  <td className={markClass(viewingTrainee.score.breakdown.willingness, 5)}>상</td>
                  <td className={markClass(viewingTrainee.score.breakdown.willingness, 3)}>중</td>
                  <td className={markClass(viewingTrainee.score.breakdown.willingness, 1)}>하</td>
                  <td>{viewingTrainee.score.breakdown.willingness}</td>
                </tr>
                <tr>
                  <td>13</td><td>가산점</td><td>면접 단계 적극성, 임상경력 등</td>
                  <td colSpan="3"></td><td>{viewingTrainee.score.breakdown.bonusPoints}</td>
                </tr>
                <tr className="total-row">
                  <td colSpan="6">총 점</td>
                  <td>{viewingTrainee.score.total}</td>
                </tr>
              </tbody>
            </table>

            <table className="remarks-form">
              <tbody>
                <tr>
                  <td className="remarks-label">비고(훈련부적격자)</td>
                  <td className="remarks-content">
                    <div className="disq-item"><input type="checkbox" checked={Boolean(statusDraft?.disqCourseDropout)} onChange={(e) => updateStatusDraft("disqCourseDropout", e.target.checked)} /> <span>국가기간전략산업직종 훈련 미수자(중도탈락)</span></div>
                    <div className="disq-item"><input type="checkbox" checked={Boolean(statusDraft?.disqDuplicateTraining)} onChange={(e) => updateStatusDraft("disqDuplicateTraining", e.target.checked)} /> <span>중복 훈련수강자</span></div>
                    <div className="disq-item"><input type="checkbox" checked={Boolean(statusDraft?.disqLaborOffice)} onChange={(e) => updateStatusDraft("disqLaborOffice", e.target.checked)} /> <span>지방노동관서장이 부적격하다고 인정한 자</span></div>
                    <div className="disq-item"><input type="checkbox" checked={Boolean(statusDraft?.disqMaladaptation)} onChange={(e) => updateStatusDraft("disqMaladaptation", e.target.checked)} /> <span>훈련부적응 해소 우려자</span></div>
                    <div className="disq-item"><input type="checkbox" checked={Boolean(statusDraft?.disqCurrentStudent)} onChange={(e) => updateStatusDraft("disqCurrentStudent", e.target.checked)} /> <span>현재 고등학교 또는 전문대학 이상의 학교 재학중인 자</span></div>
                    <div className="disq-item"><input type="checkbox" checked={Boolean(statusDraft?.disqBusinessOwner)} onChange={(e) => updateStatusDraft("disqBusinessOwner", e.target.checked)} /> <span>사업자등록증소지자(영세자영업자 제외)</span></div>
                    <div className="disq-item">
                      <input type="checkbox" checked={Boolean(statusDraft?.disqOther)} onChange={(e) => updateStatusDraft("disqOther", e.target.checked)} /> 기타:
                      <input
                        type="text"
                        value={statusDraft?.disqOtherReason || ""}
                        disabled={!Boolean(statusDraft?.disqOther)}
                        onChange={(e) => updateStatusDraft("disqOtherReason", e.target.value)}
                      />
                    </div>
                  </td>
                </tr>
                <tr>
                  <td>최종선발여부</td>
                  <td>{isDisqualified ? "□ 합격   ☑ 불합격" : "☑ 합격   □ 불합격"}</td>
                </tr>
                <tr>
                  <td>심사담당</td>
                  <td>
                    <input
                      className="reviewer-input no-print"
                      value={statusDraft?.reviewerName ?? viewingTrainee.reviewerName ?? ""}
                      onChange={(e) => setStatusDraft((prev) => ({ ...(prev ?? {}), reviewerName: e.target.value }))}
                      placeholder="담당교사 입력"
                    />
                    <span className="print-only">{statusDraft?.reviewerName ?? viewingTrainee.reviewerName ?? ""}</span>
                    &nbsp;(인)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
      {activeMenu === "grades" && (
        <section className="panel">
          <div className="grades-head no-print">
            <h2>종합성적표</h2>
            <p className="grades-hint">점수 셀을 클릭하면 직접 입력할 수 있습니다. Enter 또는 셀 밖 클릭 시 저장됩니다.</p>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="grade-table">
              <thead>
                <tr>
                  <th>차수</th>
                  <th>교과목</th>
                  {trainees.map((t) => (
                    <th key={t.id} className={t.trainingStatus === "중도탈락" ? "col-dropout" : ""}>
                      {t.name}
                      {t.trainingStatus === "중도탈락" && (
                        <span className="dropout-badge">탈락</span>
                      )}
                    </th>
                  ))}
                  <th className="col-avg">평균</th>
                </tr>
              </thead>
              <tbody>
                {ROUNDS.map((round) => {
                  const rowVals = trainees
                    .map((t) => scores[t.id]?.[round.num]?.score)
                    .filter((v) => v != null);
                  const rowAvg =
                    rowVals.length > 0
                      ? (rowVals.reduce((a, b) => a + b, 0) / rowVals.length).toFixed(2)
                      : "-";
                  return (
                    <tr key={round.num}>
                      <td className="col-round">{round.num}차</td>
                      <td className="col-subject">{round.label}</td>
                      {trainees.map((t) => {
                        const entry = getEntry(t.id, round.num);
                        const val = entry?.score;
                        const level = entry?.achievement_level ?? deriveAchievementLevel(val);
                        const pf = entry?.pass_fail ?? (val != null ? (val >= 60 ? "Y" : "N") : null);
                        return (
                          <td
                            key={t.id}
                            className={`score-cell${t.trainingStatus === "중도탈락" ? " col-dropout" : ""}`}
                            onClick={() => openScoreModal(t, round)}
                          >
                            {val != null ? (
                              <div className="cell-score-wrap">
                                <span className="cell-score-val">{val}</span>
                                <span className="level-badge" style={{ color: LEVEL_COLOR[level] }} title={LEVEL_LABEL[level]}>{level}</span>
                                {pf === "N" && <span className="fail-dot" title="미이수">!</span>}
                              </div>
                            ) : (
                              <span className="empty-score">-</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="col-avg">{rowAvg}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="grade-status-row">
                  <td colSpan="2">상태</td>
                  {trainees.map((t) => (
                    <td key={t.id} className={t.trainingStatus === "중도탈락" ? "fail" : "pass"}>
                      {t.trainingStatus}
                    </td>
                  ))}
                  <td></td>
                </tr>
                <tr className="grade-sum-row">
                  <td colSpan="2">총점</td>
                  {trainees.map((t) => {
                    const s = gradeSummary[t.id];
                    return (
                      <td key={t.id}>
                        {s?.total != null ? s.total.toFixed(2) : "-"}
                      </td>
                    );
                  })}
                  <td></td>
                </tr>
                <tr className="grade-avg-row">
                  <td colSpan="2">평균</td>
                  {trainees.map((t) => {
                    const s = gradeSummary[t.id];
                    return (
                      <td key={t.id}>
                        {s?.avg != null ? s.avg.toFixed(3) : "-"}
                      </td>
                    );
                  })}
                  <td></td>
                </tr>
                <tr className="grade-rank-row">
                  <td colSpan="2">순위</td>
                  {trainees.map((t) => {
                    const s = gradeSummary[t.id];
                    return <td key={t.id}>{s?.rank ?? "-"}</td>;
                  })}
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {activeMenu === "individual" && (
        <section className="panel">
          <h2>훈련생 개인성적</h2>
          {trainees.length === 0 ? (
            <p>등록된 훈련생이 없습니다.</p>
          ) : (
            <div className="individual-layout">
              <div className="individual-list">
                {trainees.map((t) => (
                  <button
                    key={t.id}
                    className={`individual-btn${viewingId === t.id ? " active" : ""}${t.trainingStatus === "중도탈락" ? " dropout-btn" : ""}`}
                    onClick={() => setViewingId(t.id)}
                  >
                    {t.name}
                    {t.trainingStatus === "중도탈락" && <span className="dropout-badge">탈락</span>}
                  </button>
                ))}
              </div>
              {viewingTrainee && (() => {
                const gs = gradeSummary[viewingTrainee.id];
                return (
                  <div className="individual-detail">
                    <div className="individual-header">
                      <strong>{viewingTrainee.name}</strong>
                      <span className={viewingTrainee.trainingStatus === "중도탈락" ? "fail" : "pass"}>
                        {viewingTrainee.trainingStatus}
                      </span>
                      {gs?.rank && <span className="rank-chip">{gs.rank}위</span>}
                    </div>
                    <table className="individual-table">
                      <thead>
                        <tr>
                          <th>차수</th>
                          <th>교과목</th>
                          <th>점수</th>
                          <th>성취수준</th>
                          <th>이수</th>
                          <th>지식</th>
                          <th>기술</th>
                          <th>태도</th>
                          <th>산출물</th>
                          <th>교수자 의견</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ROUNDS.map((round) => {
                          const entry = getEntry(viewingTrainee.id, round.num);
                          const val = entry?.score;
                          const level = entry?.achievement_level ?? deriveAchievementLevel(val);
                          const pf = entry?.pass_fail ?? (val != null ? (val >= 60 ? "Y" : "N") : null);
                          return (
                            <tr key={round.num} className={pf === "N" ? "row-fail" : ""}>
                              <td>{round.num}차</td>
                              <td className="col-subject">{round.label}</td>
                              <td><strong>{val ?? "-"}</strong></td>
                              <td>
                                {level != null ? (
                                  <span style={{ color: LEVEL_COLOR[level], fontWeight: 700 }}>
                                    {level} ({LEVEL_LABEL[level]})
                                  </span>
                                ) : "-"}
                              </td>
                              <td className={pf === "N" ? "fail" : pf === "Y" ? "pass" : ""}>
                                {pf === "Y" ? "이수" : pf === "N" ? "미이수" : "-"}
                              </td>
                              <td>{entry?.score_knowledge ?? "-"}</td>
                              <td>{entry?.score_skill ?? "-"}</td>
                              <td>{entry?.score_attitude ?? "-"}</td>
                              <td>{entry?.score_artifact ?? "-"}</td>
                              <td className="comment-cell">{entry?.instructor_comment || "-"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="grade-sum-row">
                          <td colSpan="2">총점 / 평균 / 석차</td>
                          <td colSpan="8">
                            <strong>{gs?.total != null ? gs.total.toFixed(2) : "-"}</strong>
                            {" / "}
                            <strong>{gs?.avg != null ? gs.avg.toFixed(3) : "-"}</strong>
                            {" / "}
                            <strong>{gs?.rank ?? "-"}위</strong>
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                );
              })()}
            </div>
          )}
        </section>
      )}

      {activeMenu === "instructors" && (
        <section className="panel">
          <h2>교강사 관리</h2>
          <form className="instr-form" onSubmit={saveInstructor}>
            <h3>{editingInstrId ? "교강사 수정" : "교강사 등록"}</h3>
            <div className="form-grid">
              <label>
                이름 *
                <input required value={instrForm.name} onChange={(e) => setInstrForm((p) => ({ ...p, name: e.target.value }))} />
              </label>
              <label>
                소속부서
                <input value={instrForm.department} onChange={(e) => setInstrForm((p) => ({ ...p, department: e.target.value }))} />
              </label>
              <label>
                직급
                <input value={instrForm.position} onChange={(e) => setInstrForm((p) => ({ ...p, position: e.target.value }))} />
              </label>
              <label>
                전공분야
                <input value={instrForm.specialization} onChange={(e) => setInstrForm((p) => ({ ...p, specialization: e.target.value }))} />
              </label>
              <label>
                상태
                <select value={instrForm.status} onChange={(e) => setInstrForm((p) => ({ ...p, status: e.target.value }))}>
                  <option value="ACTIVE">재직</option>
                  <option value="INACTIVE">휴직</option>
                  <option value="RETIRED">퇴직</option>
                </select>
              </label>
              <label className="full">
                비고
                <input value={instrForm.note} onChange={(e) => setInstrForm((p) => ({ ...p, note: e.target.value }))} />
              </label>
            </div>
            <div className="actions" style={{ marginTop: 8 }}>
              <button type="submit">{editingInstrId ? "수정 저장" : "등록"}</button>
              {editingInstrId && (
                <button type="button" className="secondary" onClick={() => { setEditingInstrId(null); setInstrForm({ name: "", department: "", position: "", specialization: "", status: "ACTIVE", note: "" }); }}>
                  취소
                </button>
              )}
            </div>
          </form>
          <table style={{ marginTop: 20 }}>
            <thead>
              <tr>
                <th>이름</th><th>소속부서</th><th>직급</th><th>전공분야</th><th>상태</th><th>비고</th><th>관리</th>
              </tr>
            </thead>
            <tbody>
              {instructors.map((instr) => (
                <tr key={instr.id}>
                  <td><strong>{instr.name}</strong></td>
                  <td>{instr.department}</td>
                  <td>{instr.position}</td>
                  <td>{instr.specialization}</td>
                  <td className={instr.status === "ACTIVE" ? "pass" : instr.status === "RETIRED" ? "fail" : ""}>
                    {instr.status === "ACTIVE" ? "재직" : instr.status === "INACTIVE" ? "휴직" : "퇴직"}
                  </td>
                  <td>{instr.note}</td>
                  <td className="manage">
                    <button onClick={() => startEditInstructor(instr)}>수정</button>
                    <button className="danger" onClick={() => deleteInstructor(instr.id)}>삭제</button>
                  </td>
                </tr>
              ))}
              {instructors.length === 0 && (
                <tr><td colSpan="7">등록된 교강사가 없습니다.</td></tr>
              )}
            </tbody>
          </table>
        </section>
      )}

      {activeMenu === "subjects" && (
        <section className="panel no-padding">
          <SubjectManager courseId={selectedCourse.id} />
        </section>
      )}

      {activeMenu === "report" && (
        <section className="panel no-padding">
          <EvalReport courseId={selectedCourse.id} />
        </section>
      )}

      {activeMenu === "eval" && (
        <section className="panel no-padding">
          {editSubject ? (
            <SubjectFormEditor
              subjectId={editSubject.id}
              subjectName={editSubject.name}
              onBack={() => setEditSubject(null)}
              courseId={selectedCourse.id}
            />
          ) : (
            <EvalOverview courseId={selectedCourse.id} onEditSubject={setEditSubject} />
          )}
        </section>
      )}

      {activeMenu === "settings" && (
        <section className="panel">
          <h2>과정 설정</h2>
          <div className="settings-grid">
            <label>
              과정명 *
              <input
                value={courseDraft?.name ?? ""}
                onChange={(e) => setCourseDraft((p) => ({ ...p, name: e.target.value }))}
              />
            </label>
            <label>
              운영기관
              <input
                value={courseDraft?.org_name ?? ""}
                onChange={(e) => setCourseDraft((p) => ({ ...p, org_name: e.target.value }))}
              />
            </label>
            <label>
              시작일
              <input
                type="date"
                value={courseDraft?.period_start ?? ""}
                onChange={(e) => setCourseDraft((p) => ({ ...p, period_start: e.target.value }))}
              />
            </label>
            <label>
              종료일
              <input
                type="date"
                value={courseDraft?.period_end ?? ""}
                onChange={(e) => setCourseDraft((p) => ({ ...p, period_end: e.target.value }))}
              />
            </label>
            <label className="full">
              설명
              <input
                value={courseDraft?.description ?? ""}
                onChange={(e) => setCourseDraft((p) => ({ ...p, description: e.target.value }))}
              />
            </label>
          </div>
          <div className="actions" style={{ marginTop: 12 }}>
            <button onClick={saveCourseDraft}>저장</button>
          </div>
          {message && <p className="message">{message}</p>}

          {/* ── 훈련시설 ── */}
          <div className="course-config-section">
            <h3>훈련시설 ({courseFacilities.length}개)</h3>
            {courseFacilities.length === 0 ? (
              <p className="config-section-empty">등록된 훈련시설이 없습니다. HRD-Net PDF로 가져오세요.</p>
            ) : (
              <table className="config-table">
                <thead>
                  <tr><th>#</th><th>시설종류</th><th>훈련시설명</th><th>면적(㎡)</th><th>1인당(㎡)</th><th>임차여부</th></tr>
                </thead>
                <tbody>
                  {courseFacilities.map(f => (
                    <tr key={f.id}>
                      <td className="num-cell">{f.num}</td>
                      <td>{f.facility_type}</td>
                      <td>{f.name}</td>
                      <td>{f.area}</td>
                      <td>{f.per_person_area}</td>
                      <td>{f.is_rented ? "임차" : "자가"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* ── 훈련장비 ── */}
          <div className="course-config-section">
            <h3>훈련장비 ({courseEquipment.length}종)</h3>
            {courseEquipment.length === 0 ? (
              <p className="config-section-empty">등록된 훈련장비가 없습니다. HRD-Net PDF로 가져오세요.</p>
            ) : (
              <table className="config-table">
                <thead>
                  <tr><th>#</th><th>구분</th><th>장비명</th><th>수량</th><th>설치장소</th></tr>
                </thead>
                <tbody>
                  {courseEquipment.map(e => (
                    <tr key={e.id}>
                      <td className="num-cell">{e.num}</td>
                      <td className="badge-cell">
                        <span className={`subject-type-badge ${e.shared === "전용" ? "badge-non_ncs_practice" : "badge-ncs_major"}`}>
                          {e.shared}
                        </span>
                      </td>
                      <td>{e.name}</td>
                      <td>{e.quantity != null ? `${e.quantity}개` : ""}</td>
                      <td style={{ color: "#666" }}>{e.location}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* ── 훈련교재 ── */}
          <div className="course-config-section">
            <h3>훈련교재 ({courseTextbooks.length}권)</h3>
            {courseTextbooks.length === 0 ? (
              <p className="config-section-empty">등록된 훈련교재가 없습니다. HRD-Net PDF로 가져오세요.</p>
            ) : (
              <table className="config-table">
                <thead>
                  <tr><th>#</th><th>구분</th><th>교재명</th><th>저자</th><th>출판사</th><th>발행일</th><th>가격</th></tr>
                </thead>
                <tbody>
                  {courseTextbooks.map(t => (
                    <tr key={t.id}>
                      <td className="num-cell">{t.num}</td>
                      <td style={{ color: "#666", fontSize: 11 }}>{t.book_type}</td>
                      <td>{t.title}</td>
                      <td style={{ color: "#555" }}>{t.author}</td>
                      <td style={{ color: "#555" }}>{t.publisher}</td>
                      <td style={{ color: "#555", whiteSpace: "nowrap" }}>{t.publish_date}</td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {t.price > 0 ? `${t.price.toLocaleString()}원` : "무료"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      )}

      {scoreModal && (
        <div className="modal-overlay" onClick={closeScoreModal}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>{scoreModal.trainee.name}</strong>
              <span className="modal-round">{scoreModal.round.num}차 · {scoreModal.round.label}</span>
              <button className="modal-close" onClick={closeScoreModal}>✕</button>
            </div>
            <div className="modal-body">
              <div className="modal-divider">재시험 점수 (정기 → 1차 → 2차 순으로 최종 적용)</div>
              <div className="modal-sub-row">
                <label>정기평가</label>
                <input type="number" step="0.1" min="0" max="100" value={modalForm.regular_score}
                  onChange={(e) => setModalForm((p) => ({ ...p, regular_score: e.target.value }))} autoFocus />
                <label>1차 재시험</label>
                <input type="number" step="0.1" min="0" max="100" value={modalForm.retest1_score}
                  onChange={(e) => setModalForm((p) => ({ ...p, retest1_score: e.target.value }))} />
              </div>
              <div className="modal-sub-row">
                <label>2차 재시험</label>
                <input type="number" step="0.1" min="0" max="100" value={modalForm.retest2_score}
                  onChange={(e) => setModalForm((p) => ({ ...p, retest2_score: e.target.value }))} />
                <label style={{color:"#1a7a1a",fontWeight:700}}>최종점수</label>
                <input type="number" readOnly style={{background:"#f0fff4",fontWeight:700}}
                  value={calcModalFinal() ?? ""} />
              </div>
              <div className="modal-row">
                <label>직접 입력 (위 항목 모두 비어있을 때 사용)</label>
                <input
                  type="number" step="0.1" min="0" max="100"
                  value={modalForm.score}
                  onChange={(e) => setModalForm((p) => ({ ...p, score: e.target.value }))}
                />
              </div>
              <div className="modal-row">
                <label>성취수준 (자동: {deriveAchievementLevel(modalForm.score !== "" ? Number(modalForm.score) : null) ?? "-"})</label>
                <select
                  value={modalForm.achievement_level}
                  onChange={(e) => setModalForm((p) => ({ ...p, achievement_level: e.target.value }))}
                >
                  <option value="">자동</option>
                  <option value="5">5 - 매우우수 (90~100)</option>
                  <option value="4">4 - 우수 (80~89)</option>
                  <option value="3">3 - 보통 (70~79)</option>
                  <option value="2">2 - 미흡 (60~69)</option>
                  <option value="1">1 - 매우미흡 (60미만)</option>
                </select>
              </div>
              <div className="modal-row">
                <label>이수여부</label>
                <select
                  value={modalForm.pass_fail}
                  onChange={(e) => setModalForm((p) => ({ ...p, pass_fail: e.target.value }))}
                >
                  <option value="">자동 (60점 기준)</option>
                  <option value="Y">Y - 이수</option>
                  <option value="N">N - 미이수</option>
                </select>
              </div>
              <div className="modal-divider">세부 배점</div>
              <div className="modal-sub-row">
                <label>지식(K)</label>
                <input type="number" step="0.1" min="0" value={modalForm.score_knowledge}
                  onChange={(e) => setModalForm((p) => ({ ...p, score_knowledge: e.target.value }))} />
                <label>기술(S)</label>
                <input type="number" step="0.1" min="0" value={modalForm.score_skill}
                  onChange={(e) => setModalForm((p) => ({ ...p, score_skill: e.target.value }))} />
              </div>
              <div className="modal-sub-row">
                <label>태도(A)</label>
                <input type="number" step="0.1" min="0" value={modalForm.score_attitude}
                  onChange={(e) => setModalForm((p) => ({ ...p, score_attitude: e.target.value }))} />
                <label>산출물(Q)</label>
                <input type="number" step="0.1" min="0" value={modalForm.score_artifact}
                  onChange={(e) => setModalForm((p) => ({ ...p, score_artifact: e.target.value }))} />
              </div>
              <div className="modal-row">
                <label>교수자 의견</label>
                <textarea rows="3" value={modalForm.instructor_comment}
                  onChange={(e) => setModalForm((p) => ({ ...p, instructor_comment: e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={saveScoreModal}>저장</button>
              <button className="secondary" onClick={closeScoreModal}>취소</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
