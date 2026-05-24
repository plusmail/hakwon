import Anthropic from "@anthropic-ai/sdk";

const TOOLS = [
  {
    name: "fill_form1",
    description: "평가개요(Form1) 항목을 채웁니다. 훈련목표, 훈련장비 및 도구, 평가 시 고려사항.",
    input_schema: {
      type: "object",
      properties: {
        training_goals:    { type: "string", description: "훈련목표 텍스트" },
        equipment:         { type: "string", description: "훈련장비 및 도구 (줄바꿈으로 구분)" },
        eval_considerations: { type: "string", description: "평가 시 고려사항" },
      },
    },
  },
  {
    name: "fill_form2",
    description: "수행내용(Form2) 훈련요소와 수행 내용 및 기준을 채웁니다.",
    input_schema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          description: "훈련요소 목록",
          items: {
            type: "object",
            properties: {
              element_name: { type: "string", description: "훈련요소 이름" },
              criteria:     { type: "string", description: "수행 내용 및 기준" },
            },
            required: ["element_name"],
          },
        },
      },
      required: ["items"],
    },
  },
  {
    name: "fill_eval_notes",
    description: "평가기준(Form5) 평가 유의사항과 성취수준 설명을 채웁니다.",
    input_schema: {
      type: "object",
      properties: {
        eval_notes:       { type: "string", description: "평가 유의사항" },
        achievement_desc: { type: "string", description: "성취수준 설명" },
      },
    },
  },
];

export async function chat(req, res) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ message: "ANTHROPIC_API_KEY가 설정되지 않았습니다. 서버의 .env 파일에 키를 추가해 주세요." });
  }

  const { messages, subjectName, currentState } = req.body;
  if (!messages?.length) return res.status(400).json({ message: "messages 필요" });

  const client = new Anthropic({ apiKey });

  const system = `당신은 NCS 직업훈련 평가양식 작성 전문 AI 도우미입니다.
현재 편집 중인 교과목: ${subjectName || "(미지정)"}

현재 양식 상태:
- 훈련목표: ${currentState?.form1?.training_goals || "(비어있음)"}
- 훈련장비: ${currentState?.form1?.equipment || "(비어있음)"}
- 훈련요소: ${(currentState?.form2 || []).map(i => i.element_name).join(", ") || "(없음)"}

규칙:
- 반드시 한국어로 응답하세요.
- 양식을 채울 때는 반드시 제공된 도구(tool)를 사용하세요.
- 사용자가 내용을 제시하면 적절한 형식으로 변환하여 채워주세요.
- 도구 사용 후 짧게 완료 메시지를 남기세요.`;

  const response = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    system,
    tools: TOOLS,
    messages,
  });

  res.json(response);
}
