import { useEffect, useMemo, useState } from "react";
import axios from "axios";

const api = axios.create({ baseURL: "http://localhost:4000/api" });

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
  { num: 10, label: "실전 프로젝트 2" },
];

export default function EvalReport({ courseId }) {
  const [trainees, setTrainees] = useState([]);
  const [scores, setScores] = useState({});
  const [subjects, setSubjects] = useState([]);
  const [poorPerfs, setPoorPerfs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    const q = courseId ? `?course_id=${courseId}` : "";
    Promise.all([
      api.get(`/trainees${q}`),
      api.get(`/scores${q}`),
      api.get(`/subjects${q}`),
    ]).then(async ([tr, sc, sj]) => {
      setTrainees(tr.data);
      setScores(sc.data);
      setSubjects(sj.data);

      // Fetch poor performers for each subject
      const allPoor = [];
      for (const sub of sj.data) {
        try {
          const { data } = await api.get(`/subjects/${sub.id}/poor-performers`);
          data.forEach(p => allPoor.push({ ...p, subject_name: sub.name, round_num: sub.round_num }));
        } catch {}
      }
      setPoorPerfs(allPoor);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [courseId]);

  const activeTrainees = useMemo(() => trainees.filter(t => t.trainingStatus !== "중도탈락"), [trainees]);

  const roundStats = useMemo(() => {
    return ROUNDS.map(round => {
      const vals = trainees
        .filter(t => t.trainingStatus !== "중도탈락")
        .map(t => scores[t.id]?.[round.num]?.score)
        .filter(v => v != null);
      if (!vals.length) return { ...round, count: 0, avg: null, min: null, max: null, passCount: 0, passRate: null };
      const sorted = [...vals].sort((a, b) => a - b);
      const sum = vals.reduce((a, b) => a + b, 0);
      const passCount = vals.filter(v => v >= 60).length;
      return {
        ...round,
        count: vals.length,
        avg: sum / vals.length,
        min: sorted[0],
        max: sorted[sorted.length - 1],
        passCount,
        passRate: (passCount / vals.length) * 100,
      };
    });
  }, [trainees, scores]);

  const overallStats = useMemo(() => {
    const active = activeTrainees;
    if (!active.length) return null;
    const avgs = active.map(t => {
      const vals = ROUNDS.slice(1).map(r => scores[t.id]?.[r.num]?.score).filter(v => v != null);
      if (!vals.length) return null;
      return vals.reduce((a, b) => a + b, 0) / 10;
    }).filter(v => v != null);
    if (!avgs.length) return null;
    const sorted = [...avgs].sort((a, b) => a - b);
    return {
      count: active.length,
      dropout: trainees.length - active.length,
      avgOfAvgs: avgs.reduce((a, b) => a + b, 0) / avgs.length,
      minAvg: sorted[0],
      maxAvg: sorted[sorted.length - 1],
    };
  }, [activeTrainees, trainees, scores]);

  const scoreDistribution = useMemo(() => {
    const bins = { "90~100": 0, "80~89": 0, "70~79": 0, "60~69": 0, "60미만": 0 };
    activeTrainees.forEach(t => {
      ROUNDS.slice(1).forEach(r => {
        const v = scores[t.id]?.[r.num]?.score;
        if (v == null) return;
        if (v >= 90) bins["90~100"]++;
        else if (v >= 80) bins["80~89"]++;
        else if (v >= 70) bins["70~79"]++;
        else if (v >= 60) bins["60~69"]++;
        else bins["60미만"]++;
      });
    });
    const total = Object.values(bins).reduce((a, b) => a + b, 0);
    return Object.entries(bins).map(([range, count]) => ({
      range,
      count,
      pct: total ? (count / total) * 100 : 0,
    }));
  }, [activeTrainees, scores]);

  if (loading) return <div style={{ padding: 20 }}>불러오는 중...</div>;

  return (
    <div className="report-wrap">
      <h2 className="report-title">평가결과 보고서</h2>

      {/* ─── 전체 현황 ─── */}
      <section className="report-section">
        <h3>전체 현황</h3>
        <div className="report-stat-cards">
          <div className="stat-card">
            <div className="stat-val">{trainees.length}</div>
            <div className="stat-lbl">총 훈련생</div>
          </div>
          <div className="stat-card stat-pass">
            <div className="stat-val">{activeTrainees.length}</div>
            <div className="stat-lbl">이수 예정</div>
          </div>
          <div className="stat-card stat-fail">
            <div className="stat-val">{trainees.length - activeTrainees.length}</div>
            <div className="stat-lbl">중도탈락</div>
          </div>
          {overallStats && (
            <>
              <div className="stat-card stat-avg">
                <div className="stat-val">{overallStats.avgOfAvgs.toFixed(2)}</div>
                <div className="stat-lbl">전체 평균</div>
              </div>
              <div className="stat-card">
                <div className="stat-val">{overallStats.minAvg.toFixed(1)}</div>
                <div className="stat-lbl">최저 평균</div>
              </div>
              <div className="stat-card">
                <div className="stat-val">{overallStats.maxAvg.toFixed(1)}</div>
                <div className="stat-lbl">최고 평균</div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* ─── 점수 분포 ─── */}
      <section className="report-section">
        <h3>점수 분포 (이수자 기준)</h3>
        <div className="dist-bars">
          {scoreDistribution.map(({ range, count, pct }) => (
            <div key={range} className="dist-row">
              <span className="dist-label">{range}</span>
              <div className="dist-bar-wrap">
                <div className="dist-bar" style={{ width: `${pct}%` }} />
              </div>
              <span className="dist-count">{count}건 ({pct.toFixed(1)}%)</span>
            </div>
          ))}
        </div>
      </section>

      {/* ─── 차수별 통계 ─── */}
      <section className="report-section">
        <h3>차수별 성적 통계</h3>
        <div style={{ overflowX: "auto" }}>
          <table className="report-table">
            <thead>
              <tr>
                <th>차수</th><th>교과목</th><th>응시수</th>
                <th>평균</th><th>최저</th><th>최고</th>
                <th>이수</th><th>미이수</th><th>이수율</th>
              </tr>
            </thead>
            <tbody>
              {roundStats.map(s => (
                <tr key={s.num} className={s.count === 0 ? "report-empty-row" : ""}>
                  <td>{s.num}차</td>
                  <td style={{ textAlign: "left" }}>{s.label}</td>
                  <td>{s.count || "-"}</td>
                  <td>{s.avg != null ? <strong>{s.avg.toFixed(1)}</strong> : "-"}</td>
                  <td style={{ color: s.min != null && s.min < 60 ? "#b00020" : undefined }}>{s.min ?? "-"}</td>
                  <td>{s.max ?? "-"}</td>
                  <td className="pass">{s.count > 0 ? s.passCount : "-"}</td>
                  <td className={s.count - s.passCount > 0 ? "fail" : ""}>{s.count > 0 ? s.count - s.passCount : "-"}</td>
                  <td>
                    {s.passRate != null ? (
                      <span style={{ color: s.passRate < 70 ? "#b00020" : s.passRate >= 90 ? "#1a7a1a" : undefined, fontWeight: 600 }}>
                        {s.passRate.toFixed(0)}%
                      </span>
                    ) : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ─── 훈련생별 요약 ─── */}
      <section className="report-section">
        <h3>훈련생별 성적 요약</h3>
        <div style={{ overflowX: "auto" }}>
          <table className="report-table">
            <thead>
              <tr>
                <th>훈련생</th><th>상태</th>
                {ROUNDS.slice(1).map(r => <th key={r.num} style={{ fontSize: 11, minWidth: 46 }}>{r.num}차</th>)}
                <th>총점</th><th>평균</th>
              </tr>
            </thead>
            <tbody>
              {trainees.map(t => {
                const tScores = ROUNDS.slice(1).map(r => scores[t.id]?.[r.num]?.score ?? null);
                const valid = tScores.filter(v => v != null);
                const total = valid.length ? valid.reduce((a, b) => a + b, 0) : null;
                const avg = t.trainingStatus !== "중도탈락" && valid.length ? total / 10 : null;
                return (
                  <tr key={t.id} className={t.trainingStatus === "중도탈락" ? "report-dropout-row" : ""}>
                    <td><strong>{t.name}</strong></td>
                    <td className={t.trainingStatus === "중도탈락" ? "fail" : "pass"}>{t.trainingStatus}</td>
                    {tScores.map((v, i) => (
                      <td key={i} style={{ fontSize: 12, color: v != null && v < 60 ? "#b00020" : undefined }}>
                        {v ?? <span style={{ color: "#ccc" }}>-</span>}
                      </td>
                    ))}
                    <td><strong>{total != null ? total.toFixed(1) : "-"}</strong></td>
                    <td><strong>{avg != null ? avg.toFixed(2) : "-"}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* ─── 성적 부진자 조치 현황 ─── */}
      <section className="report-section">
        <h3>성적 부진자 조치 현황</h3>
        {poorPerfs.length === 0 ? (
          <p style={{ color: "#999", fontSize: 13 }}>등록된 성적 부진자 조치 내역이 없습니다.</p>
        ) : (
          <table className="report-table">
            <thead>
              <tr><th>훈련생</th><th>교과목</th><th>조치 내용</th><th>보충교육일</th><th>비고</th></tr>
            </thead>
            <tbody>
              {poorPerfs.map((p, i) => (
                <tr key={i}>
                  <td><strong>{p.trainee_name}</strong></td>
                  <td>{p.round_num}차 {p.subject_name}</td>
                  <td>{p.action_taken || "-"}</td>
                  <td>{p.remedial_date || "-"}</td>
                  <td>{p.remedial_notes || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
