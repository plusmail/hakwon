import { GoogleGenerativeAI } from "@google/generative-ai";
import { prisma } from "../lib/db.js";

const DB_TOOL_NAMES = new Set(["get_trainees", "get_subjects", "get_scores", "get_poor_performers"]);

const TOOLS = [{
  functionDeclarations: [
    {
      name: "get_trainees",
      description: "훈련생 목록과 평가 점수를 조회합니다. 성적 분석, 수료 요건 확인, 부진자 파악에 활용하세요.",
      parameters: {
        type: "OBJECT",
        properties: {
          course_id: { type: "NUMBER", description: "과정 ID (생략 시 전체)" },
        },
      },
    },
    {
      name: "get_subjects",
      description: "교과목 목록을 조회합니다. 과목명, 평가방법, 배점, 시험일을 확인할 수 있습니다.",
      parameters: {
        type: "OBJECT",
        properties: {
          course_id: { type: "NUMBER", description: "과정 ID (생략 시 전체)" },
        },
      },
    },
    {
      name: "get_scores",
      description: "평가 점수를 조회합니다. 특정 훈련생의 전체 성적을 확인할 때 사용하세요.",
      parameters: {
        type: "OBJECT",
        properties: {
          trainee_id: { type: "NUMBER", description: "훈련생 ID (생략 시 전체)" },
        },
      },
    },
    {
      name: "get_poor_performers",
      description: "성적 부진으로 등록된 훈련생 목록과 조치 내역을 조회합니다.",
      parameters: {
        type: "OBJECT",
        properties: {},
      },
    },
    {
      name: "fill_form1",
      description: "평가개요(Form1) 항목을 채웁니다. 훈련목표, 훈련장비 및 도구, 평가 시 고려사항.",
      parameters: {
        type: "OBJECT",
        properties: {
          training_goals:      { type: "STRING", description: "훈련목표 텍스트" },
          equipment:           { type: "STRING", description: "훈련장비 및 도구 (줄바꿈으로 구분)" },
          eval_considerations: { type: "STRING", description: "평가 시 고려사항" },
        },
      },
    },
    {
      name: "fill_form2",
      description: "수행내용(Form2) 훈련요소와 수행 내용 및 기준을 채웁니다.",
      parameters: {
        type: "OBJECT",
        properties: {
          items: {
            type: "ARRAY",
            description: "훈련요소 목록",
            items: {
              type: "OBJECT",
              properties: {
                element_name: { type: "STRING", description: "훈련요소 이름" },
                criteria:     { type: "STRING", description: "수행 내용 및 기준" },
              },
            },
          },
        },
        required: ["items"],
      },
    },
    {
      name: "fill_eval_notes",
      description: "평가기준(Form5) 평가 유의사항과 성취수준 설명을 채웁니다.",
      parameters: {
        type: "OBJECT",
        properties: {
          eval_notes:       { type: "STRING", description: "평가 유의사항" },
          achievement_desc: { type: "STRING", description: "성취수준 설명" },
        },
      },
    },
  ],
}];

async function executeDbTool(name, args) {
  switch (name) {
    case "get_trainees": {
      const where = args.course_id ? { course_id: Number(args.course_id) } : {};
      const rows = await prisma.trainees.findMany({
        where,
        include: { exam_scores: true },
        take: 100,
        orderBy: { name: "asc" },
      });
      return rows.map(t => ({
        id: t.id,
        name: t.name,
        birthYear: t.birthYear,
        trainingStatus: t.trainingStatus,
        exam_scores: t.exam_scores.map(s => ({
          round_num: s.round_num,
          score: s.score,
          pass_fail: s.pass_fail,
          achievement_level: s.achievement_level,
        })),
      }));
    }
    case "get_subjects": {
      const where = args.course_id ? { course_id: Number(args.course_id) } : {};
      const rows = await prisma.subjects.findMany({
        where,
        orderBy: { sort_order: "asc" },
      });
      return rows.map(s => ({
        id: s.id,
        name: s.name,
        round_num: s.round_num,
        eval_method: s.eval_method,
        max_score: s.max_score,
        exam_date: s.exam_date,
      }));
    }
    case "get_scores": {
      const where = args.trainee_id ? { trainee_id: Number(args.trainee_id) } : {};
      const rows = await prisma.exam_scores.findMany({
        where,
        include: { trainees: { select: { name: true } } },
      });
      return rows.map(s => ({
        trainee_name: s.trainees.name,
        round_num: s.round_num,
        score: s.score,
        pass_fail: s.pass_fail,
        achievement_level: s.achievement_level,
        instructor_comment: s.instructor_comment,
      }));
    }
    case "get_poor_performers": {
      const rows = await prisma.poor_performers.findMany({
        include: {
          trainees: { select: { name: true } },
          subjects:  { select: { name: true } },
        },
      });
      return rows.map(p => ({
        trainee_name: p.trainees.name,
        subject_name: p.subjects.name,
        action_taken: p.action_taken,
        remedial_date: p.remedial_date,
        remedial_notes: p.remedial_notes,
      }));
    }
    default:
      return { error: `알 수 없는 도구: ${name}` };
  }
}

/* Anthropic 메시지 형식 → Gemini history 형식 변환 */
function toGeminiHistory(messages) {
  const history = [];
  for (const msg of messages) {
    const role = msg.role === "assistant" ? "model" : "user";
    let text = "";
    if (typeof msg.content === "string") {
      text = msg.content;
    } else if (Array.isArray(msg.content)) {
      text = msg.content.filter(b => b.type === "text").map(b => b.text).join("\n");
    }
    if (text.trim()) history.push({ role, parts: [{ text }] });
  }
  return history;
}

/* Gemini 응답 → Anthropic 형식 변환 (프론트엔드 호환) */
function toAnthropicFormat(response) {
  const parts = response.candidates?.[0]?.content?.parts || [];
  const content = parts.map(part => {
    if (part.text) return { type: "text", text: part.text };
    if (part.functionCall) return {
      type: "tool_use",
      id: `gemini_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: part.functionCall.name,
      input: part.functionCall.args || {},
    };
    return null;
  }).filter(Boolean);

  const finishReason = response.candidates?.[0]?.finishReason;
  return {
    content,
    stop_reason: finishReason === "STOP" ? "end_turn" : "tool_use",
  };
}

export async function chat(req, res) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ message: "GEMINI_API_KEY가 설정되지 않았습니다. 서버의 .env 파일에 키를 추가해 주세요." });
  }

  const { messages, subjectName, currentState, courseId } = req.body;
  if (!messages?.length) return res.status(400).json({ message: "messages 필요" });

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: "gemini-1.5-flash",
    systemInstruction: `당신은 NCS 직업훈련 관리 시스템의 AI 에이전트입니다.
현재 편집 중인 교과목: ${subjectName || "(미지정)"}
현재 과정 ID: ${courseId || "(미지정)"}

현재 양식 상태:
- 훈련목표: ${currentState?.form1?.training_goals || "(비어있음)"}
- 훈련장비: ${currentState?.form1?.equipment || "(비어있음)"}
- 훈련요소: ${(currentState?.form2 || []).map(i => i.element_name).join(", ") || "(없음)"}

규칙:
- 반드시 한국어로 응답하세요.
- 데이터 조회가 필요하면 get_trainees, get_subjects, get_scores, get_poor_performers 도구를 사용하세요.
- 양식을 채울 때는 fill_form* 도구를 사용하세요.
- 도구를 여러 번 연속으로 사용해 복잡한 분석을 수행할 수 있습니다.`,
    tools: TOOLS,
  });

  /* 마지막 메시지(현재 입력)와 이전 히스토리 분리 */
  const lastMsg = messages[messages.length - 1];
  const userText = typeof lastMsg.content === "string"
    ? lastMsg.content
    : (lastMsg.content || []).filter(b => b.type === "text").map(b => b.text).join("\n");

  const chatSession = model.startChat({
    history: toGeminiHistory(messages.slice(0, -1)),
  });

  let result = await chatSession.sendMessage(userText);

  /* 에이전트 루프: DB 툴은 서버에서 실행, 폼 툴은 프론트엔드로 반환 */
  for (let iter = 0; iter < 10; iter++) {
    const parts = result.response.candidates?.[0]?.content?.parts || [];
    const fnCalls = parts.filter(p => p.functionCall);
    const hasDbTool   = fnCalls.some(p => DB_TOOL_NAMES.has(p.functionCall.name));
    const hasFormTool = fnCalls.some(p => !DB_TOOL_NAMES.has(p.functionCall.name));

    if (!hasDbTool || hasFormTool) {
      return res.json(toAnthropicFormat(result.response));
    }

    /* DB 툴 실행 후 결과 전달 */
    const toolResponses = await Promise.all(
      fnCalls
        .filter(p => DB_TOOL_NAMES.has(p.functionCall.name))
        .map(async p => ({
          functionResponse: {
            name: p.functionCall.name,
            response: { output: JSON.stringify(await executeDbTool(p.functionCall.name, p.functionCall.args)) },
          },
        }))
    );
    result = await chatSession.sendMessage(toolResponses);
  }

  res.status(500).json({ message: "최대 반복 횟수(10회)를 초과했습니다." });
}
