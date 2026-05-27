import { useEffect, useRef, useState } from "react";
import axios from "axios";

const api = axios.create({ baseURL: "/api" });

export default function ChatPanel({ subjectName, currentState, courseId, onToolResult, onClose }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    setError("");

    const userMsg = { role: "user", content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setLoading(true);

    try {
      const { data } = await api.post("/chat", {
        messages: next,
        subjectName,
        currentState,
        courseId,
      });

      const assistantContent = data.content || [];
      setMessages(prev => [...prev, { role: "assistant", content: assistantContent }]);

      /* tool_use 블록 처리 */
      const toolCalls = assistantContent.filter(b => b.type === "tool_use");
      if (toolCalls.length > 0) {
        const results = {};
        for (const tc of toolCalls) {
          results[tc.name] = tc.input;
        }
        onToolResult(results);
      }
    } catch (e) {
      setError(e.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  }

  function renderContent(content) {
    if (typeof content === "string") return <p style={{ margin: 0 }}>{content}</p>;
    if (!Array.isArray(content)) return null;
    return content.map((block, i) => {
      if (block.type === "text") {
        return (
          <p key={i} style={{ margin: 0, whiteSpace: "pre-wrap" }}>{block.text}</p>
        );
      }
      if (block.type === "tool_use") {
        const label = {
          fill_form1:     "평가개요 채우기",
          fill_form2:     "수행내용 채우기",
          fill_eval_notes: "평가기준 채우기",
        }[block.name] || block.name;
        return (
          <div key={i} style={{ marginTop: 6, padding: "4px 10px", background: "#e8f4ff", borderLeft: "3px solid #4c9be8", borderRadius: 4, fontSize: 12 }}>
            🔧 <strong>{label}</strong> 적용됨
          </div>
        );
      }
      return null;
    });
  }

  return (
    <div style={{
      position: "fixed", right: 16, bottom: 16, width: 360,
      background: "#fff", border: "1px solid #dee2e6", borderRadius: 10,
      boxShadow: "0 4px 24px rgba(0,0,0,0.15)", display: "flex",
      flexDirection: "column", zIndex: 1500, maxHeight: "72vh",
    }}>
      {/* 헤더 */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", borderBottom: "1px solid #dee2e6", background: "#4263eb", color: "#fff", borderRadius: "10px 10px 0 0" }}>
        <span style={{ fontWeight: 600, fontSize: 14 }}>AI 양식 도우미</span>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", fontSize: 18, lineHeight: 1 }}>×</button>
      </div>

      {/* 메시지 영역 */}
      <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        {messages.length === 0 && (
          <div style={{ color: "#aaa", fontSize: 13, textAlign: "center", marginTop: 20 }}>
            <p>안녕하세요! 평가양식 작성을 도와드립니다.</p>
            <p style={{ marginTop: 8, fontSize: 12 }}>예시:<br />
              "훈련목표를 작성해줘"<br />
              "NCS 코드 1234로 훈련요소 채워줘"<br />
              "수행 내용을 정리해줘"
            </p>
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{
            alignSelf: msg.role === "user" ? "flex-end" : "flex-start",
            maxWidth: "85%",
            background: msg.role === "user" ? "#4263eb" : "#f1f3f5",
            color: msg.role === "user" ? "#fff" : "#222",
            borderRadius: msg.role === "user" ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
            padding: "8px 12px",
            fontSize: 13,
          }}>
            {renderContent(msg.content)}
          </div>
        ))}
        {loading && (
          <div style={{ alignSelf: "flex-start", color: "#888", fontSize: 13, padding: "6px 10px" }}>
            ···
          </div>
        )}
        {error && (
          <div style={{ color: "#e03131", fontSize: 12, padding: "4px 8px", background: "#fff5f5", borderRadius: 4 }}>
            {error}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* 입력 영역 */}
      <div style={{ display: "flex", gap: 6, padding: "8px 10px", borderTop: "1px solid #dee2e6" }}>
        <textarea
          rows={2}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="메시지 입력 (Enter 전송, Shift+Enter 줄바꿈)"
          style={{ flex: 1, resize: "none", border: "1px solid #ced4da", borderRadius: 6, padding: "6px 8px", fontSize: 13 }}
          disabled={loading}
        />
        <button onClick={send} disabled={loading || !input.trim()}
          style={{ padding: "0 14px", background: "#4263eb", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
          전송
        </button>
      </div>
    </div>
  );
}
