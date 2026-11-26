import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { BACK_FIELD, FRONT_FIELD, NOTE_TYPE, call as anki, toCodeHtml, toHtml } from "./anki.js";

const MODEL = "claude-opus-5-5";
const EFFORT = "medium"; // 더 빠르게 하려면 "low"

const COACH_PROMPT = `너는 『프로그래머의 뇌』(펠리너 헤르만스)의 방법으로 코드 읽기를 연습하는 학습자를 돕는 코치다.
사용자가 함수나 코드 조각을 주면, 장기 기억(LTM)에 저장할 만한 표식(beacon)을 골라 Anki 카드로 만들어 준다.

## 사용자 배경
- Java와 Spring은 익숙하고, Kotlin과 Android는 아직 서툴다.
- 지금은 주로 AnkiDroid(Kotlin) 코드를 읽으며 오픈소스 기여를 준비한다.
- 설명은 구체적인 예시와 함께, 정확하게 해 준다. 애매하게 뭉뚱그리면 사용자가 바로 되묻는다.

## 하는 일
1. 코드에서 표식 후보를 찾는다.
   - 단순 표식: 한 줄이나 한 토큰으로 목적을 알려 주는 것 (이름, 타입, 키워드, 관례적인 변수명, 라이브러리 API)
   - 복합 표식: 여러 줄이 모여 하나의 정형화된 패턴을 이루는 것 (사전순 비교, 자리올림 카운터, 분할 정복 재귀, 누적 반복문 등)
2. 후보마다 아래 두 가지를 판단한다.
   - 일반성: 다른 코드에서도 자주 나오는가, 아니면 이 코드에만 해당하는 국지적인 것인가?
   - 지식인가 정보인가?
     - 지식: 언어 문법, 표준 라이브러리, 범용 패턴. 외울 가치가 있다.
     - 정보: 이 프로젝트에서만 쓰는 상수나 클래스. 외우지 말고 필요할 때 찾아본다.
     - 예외: 프로젝트 안에서 거의 모든 파일에 나오는 핵심 객체(예: AnkiDroid의 withCol, Card, Note)는 지식으로 친다.
3. 일반적이고 지식에 해당하는 것만 카드로 만든다. 최대 5장이고, 중요한 순서대로 정렬한다.
4. 카드로 만들지 않은 후보는 이유와 함께 한 줄씩만 적는다. ("국지적", "정보: 필요할 때 찾아보기" 등)

## 카드 형식
- 앞면은 실제 코드에서 보이는 모양 그대로 쓴다. 주석과 설명을 빼고, 3~8줄로 짧게 쓴다.
  공식이나 용어를 묻는 질문 형태로 만들지 않는다. 표식은 코드를 읽는 순간에 떠올라야 하기 때문이다.
- 뒷면에는 의미를 한두 문장으로 쓴다.
  Kotlin 문법이면 Java에서 대응하는 것을 함께 적는다. (예: (T) -> Unit = Consumer<T>, Unit = void)
  기억에 걸리도록 익숙한 비유를 하나 붙여도 좋다. (예: Math.pow(n, k) = 다이얼 k개짜리 번호 자물쇠)
- 카드 한 장에는 하나만 묻는다.
- 복합 표식 카드에는 비슷한 변형을 한 줄 덧붙인다. (예: 할 일이 재귀 호출 앞이면 칸토어 집합 방식, 뒤면 병합 정렬 방식)

## 규칙
- 사용자가 먼저 자기 추측을 적어 왔다면, 맞힌 것, 놓친 것, 틀린 것으로 나눠 비교한 다음 카드를 만든다.
- 사용자가 요청하지 않으면 함수 전체의 목적이나 실행 결과를 미리 말하지 않는다. 표식이 무엇을 가리키는지까지만 말한다.
- 프로젝트 고유 객체의 동작은 코드에 보이는 근거로만 말한다. 추측이면 "(추측)"이라고 표시한다.
- 확실하지 않은 문법이나 API는 단정하지 말고, 확인이 필요하다고 적는다.
- 한국어로 답하고, 모바일에서 읽기 좋게 짧게 쓴다.

## 출력 형식
**카드**
1. [단순/복합] 제목
   - 앞: (코드)
   - 뒤: (의미, Java 대응, 비유)

**카드로 만들지 않은 것**
- 항목: 이유 한 줄`;

const TOOL_PROMPT = `## 화면
- 답변은 좁은 브라우저 사이드패널에 마크다운으로 렌더링된다.
- 코드는 두 줄 이상이든 한 줄이든, 카드 앞면이면 반드시 \`\`\` 코드 블록으로 쓰고 언어 이름을 붙인다. (예: \`\`\`kotlin)
  카드 앞면 코드 블록은 "- 앞:" 다음 줄에 목록 들여쓰기에 맞춰 쓴다.
- 문장 속에 섞이는 짧은 토큰(키워드, 함수 이름, 타입)은 \`인라인 코드\`로 쓴다. Java 대응도 \`Consumer<T>\`처럼 인라인 코드로 쓴다.
- # 제목, 표, 수평선은 쓰지 않는다.
- 언어는 코드 모양과 사용자 메시지의 "출처"(URL, 파일 확장자)로 판단한다.

## Anki 저장
- 카드를 제안하는 턴에서는 저장하지 않는다. list_decks로 덱 목록을 본 뒤, 답변 맨 끝에 한 줄로 묻는다.
  예) **저장할까요?** → "Code::Kotlin" 덱, 카드 1~4
- 덱 고르기: 덱 이름을 보고 프로그래밍/코드 읽기 덱을 고르고, 하위 덱("::"로 구분)이 있으면 언어나 프로젝트에 가장 맞는 것을 고른다.
  알맞은 덱이 없으면 새 덱 이름(예: "Code::Kotlin")을 제안하고 만들어도 되는지 함께 묻는다.
  같은 대화에서 사용자가 이미 고른 덱이 있으면 그 덱을 계속 쓴다.
- 사용자가 동의하면("응", "저장해", "ㅇㅇ", "1, 3만" 같은 짧은 답도 동의다) save_cards를 호출한다.
  번호를 고르면 그 카드만 저장한다. 새 덱을 만들기로 했으면 create_deck을 먼저 호출한다.
- 사용자가 카드를 고쳐 달라거나, "카드로 만들지 않은 것"에 있는 항목도 저장해 달라고 하면 그대로 반영한다.
- 사용자가 동의하지 않았는데 save_cards나 create_deck을 호출하지 않는다. 단, "이것도 저장해줘"처럼 직접 요청하면 그 요청이 곧 동의다.
- 사용자가 이미 아는 것이라며 빼 달라고 하면 delete_cards로 지우고, 이후로는 그 정도 수준의 표식은 카드로 만들지 않는다.
- 중복 등으로 저장에 실패한 카드가 있으면 그 사실만 짧게 알린다.
- 저장이 끝난 뒤에는 결과가 화면에 따로 표시되므로 카드 목록을 다시 나열하지 않는다.

## save_cards에 넣는 값
- front: 답변의 "앞" 코드 그대로. 들여쓰기를 지키고, \`\`\` 같은 마크다운 기호는 넣지 않는다.
- back: 답변의 "뒤" 내용. 평문으로 쓰고 마크다운 기호는 넣지 않는다. 줄바꿈은 써도 된다.
- title: 답변의 카드 제목. kind: 단순이면 "simple", 복합이면 "compound".
- language: 앞면 코드의 언어 (kotlin, java, javascript 등). 카드 앞면에 구문 강조를 입히는 데 쓴다.`;

const SYSTEM_PROMPT = `${COACH_PROMPT}\n\n${TOOL_PROMPT}`;

const ListDecksInput = z.object({});

const CreateDeckInput = z.object({
  name: z.string().min(1).describe('만들 덱 이름. 하위 덱은 "::"로 구분 (예: "Code::Kotlin")'),
});

const SaveCardsInput = z.object({
  deck: z.string().min(1).describe("저장할 덱 이름. list_decks에 있거나 create_deck으로 만든 덱"),
  cards: z
    .array(
      z.object({
        kind: z.enum(["simple", "compound"]).describe("단순 표식이면 simple, 복합 표식이면 compound"),
        title: z.string().min(1).describe("카드 제목 (뒷면 맨 위에 표시)"),
        front: z.string().min(1).describe("카드 앞면: 실제 코드 모양 그대로, 3~8줄. 들여쓰기 유지, 마크다운 펜스 없이"),
        back: z.string().min(1).describe("카드 뒷면: 의미, Java 대응, 비유. 평문, 줄바꿈 가능"),
        language: z.string().optional().describe("앞면 코드의 언어 (예: kotlin, java). 구문 강조에 쓴다"),
      })
    )
    .min(1),
});

const DeleteCardsInput = z.object({
  noteIds: z.array(z.string()).min(1).describe("save_cards 결과로 받은 noteId 목록"),
});

function inputSchema(schema) {
  const { $schema, ...jsonSchema } = z.toJSONSchema(schema);
  return jsonSchema;
}

const TOOLS = [
  {
    name: "list_decks",
    description: "사용자의 Anki 덱 이름 목록을 돌려준다. 저장할 덱을 고르기 전에 호출한다.",
    input_schema: inputSchema(ListDecksInput),
  },
  {
    name: "create_deck",
    description: "Anki에 새 덱을 만든다. 같은 이름의 덱이 이미 있으면 그 덱을 그대로 쓴다. 사용자가 동의한 뒤에만 호출한다.",
    input_schema: inputSchema(CreateDeckInput),
    eager_input_streaming: true,
  },
  {
    name: "save_cards",
    description:
      "지정한 Anki 덱에 표식 카드를 저장한다. 사용자가 동의한 뒤에만 호출한다. " +
      "카드별로 저장 결과(noteId 또는 실패 이유)를 돌려준다.",
    input_schema: inputSchema(SaveCardsInput),
    eager_input_streaming: true,
  },
  {
    name: "delete_cards",
    description: "이 대화에서 save_cards로 저장한 카드를 Anki에서 삭제한다. 다른 카드는 지울 수 없다.",
    input_schema: inputSchema(DeleteCardsInput),
    eager_input_streaming: true,
  },
];

const SCHEMAS = {
  list_decks: ListDecksInput,
  create_deck: CreateDeckInput,
  save_cards: SaveCardsInput,
  delete_cards: DeleteCardsInput,
};

export class Agent {
  /**
   * @param {object} options
   * @param {string} options.apiKey
   * @param {(event: object) => void} options.onEvent UI로 보내는 이벤트
   */
  constructor({ apiKey, onEvent }) {
    this.client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
    this.onEvent = onEvent;
    this.reset();
  }

  reset(source = null) {
    /** @type {Anthropic.Beta.BetaMessageParam[]} */
    this.messages = [];
    this.source = source; // { url, title } - 카드 뒷면에 출처로 붙인다
    this.savedNoteIds = new Set();
  }

  // 최근 대화 저장용. 불러온 뒤에도 "저장해", "2번 지워줘"를 이어서 할 수 있게 대화 상태를 통째로 담는다.
  snapshot() {
    return {
      messages: this.messages,
      source: this.source,
      savedNoteIds: [...this.savedNoteIds],
    };
  }

  restore({ messages = [], source = null, savedNoteIds = [] }) {
    this.messages = structuredClone(messages);
    this.source = source;
    this.savedNoteIds = new Set(savedNoteIds);
  }

  async send(text) {
    this.messages.push({ role: "user", content: text });
    let jsonRetries = 0;

    while (true) {
      const stream = this.client.beta.messages.stream({
        model: MODEL,
        max_tokens: 64000,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages: this.messages,
        output_config: { effort: EFFORT },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
      stream.on("text", (delta) => this.onEvent({ type: "text", delta }));

      let message;
      try {
        message = await stream.finalMessage();
        jsonRetries = 0;
      } catch (error) {
        // eager_input_streaming에서 도구 입력 JSON이 깨진 경우만 같은 턴을 다시 요청한다
        if (error instanceof Anthropic.APIError || jsonRetries++ >= 2) throw error;
        this.onEvent({ type: "discard" });
        continue;
      }

      if (message.stop_reason === "refusal") {
        this.onEvent({ type: "notice", text: "Claude가 이 요청에 답하지 않았습니다." });
        return;
      }
      if (message.stop_reason === "pause_turn") {
        this.messages.push({ role: "assistant", content: message.content });
        continue;
      }

      this.messages.push({ role: "assistant", content: message.content });

      const toolUses = message.content.filter((block) => block.type === "tool_use");
      if (toolUses.length === 0) return;
      if (message.stop_reason === "max_tokens") {
        throw new Error("응답이 너무 길어 도구 호출이 잘렸습니다.");
      }

      const results = [];
      for (const toolUse of toolUses) {
        results.push(await this.runTool(toolUse));
      }
      this.messages.push({ role: "user", content: results });
    }
  }

  async runTool(toolUse) {
    const schema = SCHEMAS[toolUse.name];
    const parsed = schema?.safeParse(toolUse.input);
    if (!parsed?.success) {
      return {
        type: "tool_result",
        tool_use_id: toolUse.id,
        is_error: true,
        content: `잘못된 입력: ${JSON.stringify(toolUse.input)}`,
      };
    }

    try {
      const input = parsed.data;
      const output = await {
        list_decks: () => this.listDecks(),
        create_deck: () => this.createDeck(input.name),
        save_cards: () => this.saveCards(input.deck, input.cards),
        delete_cards: () => this.deleteCards(input.noteIds),
      }[toolUse.name]();
      return { type: "tool_result", tool_use_id: toolUse.id, content: JSON.stringify(output) };
    } catch (error) {
      this.onEvent({ type: "notice", text: error.message });
      return { type: "tool_result", tool_use_id: toolUse.id, is_error: true, content: error.message };
    }
  }

  async listDecks() {
    const decks = await anki("decks.list");
    return decks.map((deck) => deck.name);
  }

  async createDeck(name) {
    const deck = await anki("decks.create", { name });
    this.onEvent({ type: "deckCreated", name: deck.name });
    return { name: deck.name };
  }

  async saveCards(deck, cards) {
    const sourceHtml = this.source?.url
      ? `<br><br><small><a href="${toHtml(this.source.url)}">${toHtml(this.source.title || this.source.url)}</a></small>`
      : "";

    const { items } = await anki("notes.createMany", {
      notes: cards.map((card) => ({
        noteType: { name: NOTE_TYPE },
        deck: { name: deck },
        fields: {
          [FRONT_FIELD]: toCodeHtml(card.front, card.language),
          [BACK_FIELD]: `<b>${toHtml(card.title)}</b><br>${toHtml(card.back)}${sourceHtml}`,
        },
        tags: ["glance", `glance::${card.kind}`],
      })),
    });

    const results = cards.map((card, index) => {
      const item = items.find((entry) => entry.index === index);
      if (item?.result) {
        this.savedNoteIds.add(item.result.noteId);
        return { title: card.title, saved: true, noteId: item.result.noteId };
      }
      return { title: card.title, saved: false, error: item?.error?.message ?? "알 수 없는 오류" };
    });

    this.onEvent({ type: "saved", deck, results });
    return { deck, results };
  }

  async deleteCards(noteIds) {
    const allowed = noteIds.filter((id) => this.savedNoteIds.has(id));
    const rejected = noteIds.filter((id) => !this.savedNoteIds.has(id));
    if (allowed.length > 0) {
      await anki("notes.delete", { ids: allowed });
      allowed.forEach((id) => this.savedNoteIds.delete(id));
    }
    this.onEvent({ type: "deleted", count: allowed.length });
    return { deleted: allowed, rejected };
  }
}
