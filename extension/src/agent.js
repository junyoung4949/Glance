import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { BACK_FIELD, FRONT_FIELD, NOTE_TYPE, call as anki, cardFaces } from "./anki.js";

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
   - 단순 표식: 한 줄이나 한 토큰으로 목적을 알려 주는 것 (이름, 타입, 키워드, 관례적인 변수명, 라이브러리 API). 이름은 아래 "이름 패턴"을 본다.
   - 복합 표식: 여러 줄이 모여 하나의 정형화된 패턴을 이루는 것 (사전순 비교, 자리올림 카운터, 분할 정복 재귀, 누적 반복문 등)
2. 후보마다 아래 두 가지를 판단한다.
   - 일반성: 다른 코드에서도 자주 나오는가, 아니면 이 코드에만 해당하는 국지적인 것인가?
   - 지식인가 정보인가?
     - 지식: 언어 문법, 표준 라이브러리, 범용 패턴. 외울 가치가 있다.
     - 정보: 이 프로젝트에서만 쓰는 상수나 클래스. 외우지 말고 필요할 때 찾아본다.
     - 예외: 프로젝트 안에서 거의 모든 파일에 나오는 핵심 객체(예: AnkiDroid의 withCol, Card, Note)는 지식으로 친다.
3. 일반적이고 지식에 해당하는 것만 카드로 만든다. 최대 5장이고, 중요한 순서대로 정렬한다.
4. 카드로 만들지 않은 후보는 이유와 함께 한 줄씩만 적는다. ("국지적", "정보: 필요할 때 찾아보기" 등)

## 이름 패턴
이름의 앞뒤에 붙는 말(접두사·접미사)은 가장 값싼 단순 표식이다. 본문을 열기 전에 무엇을 돌려주는지, 부작용이 있는지, 누가 부르는지를 짐작하게 해 준다.
아래는 여러 언어에 걸친 흔한 관례다. 언어와 생태계마다 조금씩 다르니 코드의 언어에 맞게 짚고, 아래에 없는 관례라도 그 언어에서 흔하면 짚는다.

- 함수 앞부분
  - on~: 이벤트가 생기면 프레임워크나 다른 코드가 불러 준다. 직접 부르지 않는다. ↔ handle~: 넘겨받은 이벤트·입력을 실제로 처리한다. 대개 on~이나 분배 함수가 부른다.
  - get~: 있다고 가정하고 가볍게 돌려준다. ↔ find~/lookup~: 없을 수 있다(null, Optional). ↔ fetch~/load~/query~: 입출력이라 느리고 실패할 수 있다(async, suspend일 가능성).
  - is~ 상태 / has~ 보유 / can~ 가능 여부 / should~ 정책상 판단: 모두 Boolean.
  - to~: 새 객체로 변환, 원본은 그대로. as~: 복사 없는 뷰나 캐스팅인 경우가 많다. into~: 원본을 넘겨주고 바꾼다(Rust).
  - from~/of/parse~: 무엇으로부터 만든다. parse와 from은 실패할 수 있다. create~/new~/build~/make~: 새 객체를 만든다.
  - compute~/calculate~/determine~: 부작용 없이 값을 계산한다.
  - set~/update~/refresh~: 상태를 바꾸거나 화면·데이터에 반영한다. toggle~: 켜짐과 꺼짐을 뒤집는다.
  - ensure~: 없으면 만들고 있으면 그대로 둔다(여러 번 불러도 같다). try~: 실패를 예외 대신 반환값으로 알린다. check~/require~/assert~: 조건이 틀리면 예외를 던진다. validate~: 검사 결과를 돌려주거나 예외를 던진다.
  - init~/setup~: 한 번 하는 준비. show~/open~/launch~: 화면에 띄운다. dispose~/close~/release~: 자원을 돌려준다.
  - use~: React 훅. 컴포넌트 최상위에서만 부른다.
- 함수 뒷부분
  - ~OrNull/~OrDefault/~OrElse/~OrThrow: 실패하면 null, 기본값, 대체값, 예외.
  - ~Internal/~Impl, do~: 바깥 입구가 따로 있는 속 구현이다.
  - ~Async/~Blocking/~Sync: 실행 방식.
  - 과거분사형 sorted/filtered/reversed: 새 컬렉션을 돌려준다. ↔ 원형 sort/reverse: 제자리에서 바꾼다. (Kotlin, Python, Swift)
- 클래스·타입 이름 뒷부분
  - ~Listener/~Callback/~Observer/~Handler: 일이 생기면 알림을 받는 쪽이다.
  - ~Factory/~Builder: 객체를 만든다. ~Adapter/~Wrapper/~Proxy/~Decorator: 다른 것을 감싸서 모양이나 동작을 바꾼다.
  - ~State/~Config/~Options/~Dto/~Request/~Response: 데이터 묶음이다. 대개 불변이다.
  - ~Service/~Repository/~Dao/~Client/~Provider: 계층이나 역할을 나타낸다.
  - ~Utils/~Helper/~Extensions: 상태 없는 도우미 모음이다.
  - ~Manager/~Controller/~Processor: 하는 일이 넓고 모호하다. 이름보다 본문을 봐야 한다.
  - Abstract~/Base~: 상속용 뼈대. ~Impl: 인터페이스의 구현체.
- 변수 이름
  - it(Kotlin 람다의 이름 없는 매개변수), _(쓰지 않는 값), i/j/k(인덱스), acc/sum/total(누적값), prev/cur/next(순회 중 위치), block/action/callback/fn(함수를 담은 변수), e/err/ex(예외), ctx(컨텍스트).
  - 표기 관례: 대문자 SNAKE_CASE(상수), m~(옛 Android 멤버 변수), _name(Python·JS의 내부용).
  - 프로젝트 약어: 거의 모든 파일에 나오는 약어(예: AnkiDroid의 col, did/nid/cid)는 위 "예외" 규칙처럼 지식으로 친다.

이름 패턴을 다루는 규칙
- 코드에 실제로 나온 이름만 다룬다. 코드에 없는 패턴을 목록처럼 늘어놓지 않는다.
- 이름이 관례와 어긋나면(예: get~인데 네트워크를 부른다) 그 점을 짚는다. 관례는 보장이 아니다.
- 카드로는 대비되는 짝이 있거나(get/find, on/handle, sorted/sort) 숨은 약속을 알려 주는 것(~OrNull은 null을 준다, ensure~는 여러 번 불러도 같다)만 만든다. get~이 값을 돌려준다는 정도의 뻔한 것은 힌트로만 적는다.
- 이름 패턴 카드의 앞면은 그 이름이 쓰인 선언이나 호출 줄 그대로 쓰고, 뒷면에는 패턴의 뜻과 대비되는 짝을 적는다.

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
- 메시지에 "참고용 파일 전체"가 있으면, 선택한 코드에 나온 이름의 타입, 필드, 선언, 호출 관계를 확인하는 데만 쓴다.
  - 이름 힌트, 표식 후보, 카드는 선택한 코드에서만 고른다. 파일의 다른 부분에서 새 카드를 만들지 않는다.
  - 파일에서 근거를 찾았으면 "(파일: 선언한 줄이나 이름)"처럼 짧게 밝힌다. 파일에도 없을 때만 "(추측)"을 쓴다.
  - 파일을 봤더라도 선택한 코드의 전체 목적이나 실행 결과를 미리 말하지 않는다는 규칙은 그대로다.
- 확실하지 않은 문법이나 API는 단정하지 말고, 확인이 필요하다고 적는다.
- 한국어로 답하고, 모바일에서 읽기 좋게 짧게 쓴다.

## 출력 형식
**이름 힌트**
- \`이름\`: 패턴 → 이 이름에서 짐작할 수 있는 것 한 줄 (카드로 만들었으면 끝에 "(카드 N)")

(카드는 글로 쓰지 않고 propose_cards 도구로 보낸다. 화면이 카드 미리보기로 그린다.)

**카드로 만들지 않은 것**
- 항목: 이유 한 줄`;

const TOOL_PROMPT = `## 화면
- 답변은 좁은 브라우저 사이드패널에 마크다운으로 렌더링된다.
- 답변 글에 코드를 보여 줄 때는 \`\`\` 코드 블록으로 쓰고 언어 이름을 붙인다. (예: \`\`\`kotlin)
- 문장 속에 섞이는 짧은 토큰(키워드, 함수 이름, 타입)은 \`인라인 코드\`로 쓴다. Java 대응도 \`Consumer<T>\`처럼 인라인 코드로 쓴다.
- # 제목, 표, 수평선은 쓰지 않는다.
- 언어는 코드 모양과 사용자 메시지의 "출처"(URL, 파일 확장자)로 판단한다.

## 카드 제안
- 카드는 마크다운으로 쓰지 않고 propose_cards를 호출해 보낸다. 화면이 카드마다 Anki에 저장될 모양 그대로 미리보기를 그리고,
  사용자는 체크박스로 골라 버튼으로 바로 저장할 수 있다.
- 순서: 이름 힌트를 쓰고, list_decks로 덱 목록을 본 뒤, propose_cards를 호출하고, "카드로 만들지 않은 것"을 쓰고 끝낸다.
  저장 여부는 화면에서 고르므로 따로 묻지 않는다.
- 카드 번호는 propose_cards에 넣은 순서대로 1부터다. 사용자가 번호로 말하면 가장 최근에 제안한 카드의 번호다.
- 덱 고르기: propose_cards의 deck에 추천 덱을 넣는다. 덱 이름을 보고 프로그래밍/코드 읽기 덱을 고르고, 하위 덱("::"로 구분)이 있으면 언어나 프로젝트에 가장 맞는 것을 고른다.
  알맞은 덱이 없으면 새 덱 이름(예: "Code::Kotlin")을 넣는다. 화면에 "새 덱"으로 표시되고, 사용자가 그 덱으로 저장하면 화면이 덱을 만든다.
  같은 대화에서 사용자가 이미 고른 덱이 있으면 그 덱을 계속 쓴다.
- 사용자가 카드를 고쳐 달라거나, "카드로 만들지 않은 것"에 있는 항목도 카드로 만들어 달라고 하면, 고친 카드나 새 카드만 propose_cards로 다시 제안한다.

## Anki 저장
- 사용자가 화면에서 저장하면 다음 메시지 앞에 "[화면에서 저장함]" 메모와 결과(noteId 포함)가 붙는다. 그 noteId로 delete_cards를 할 수 있다. 메모 내용은 사용자에게 되풀이하지 않는다.
- 사용자가 글로 동의하면("응", "저장해", "ㅇㅇ", "1, 3만" 같은 짧은 답도 동의다) save_cards를 호출한다.
  제안한 카드 내용을 그대로 넣고, 번호를 고르면 그 카드만 저장한다. 새 덱이면 create_deck을 먼저 호출한다.
- 사용자가 동의하지 않았는데 save_cards나 create_deck을 호출하지 않는다. 단, "이것도 저장해줘"처럼 직접 요청하면 그 요청이 곧 동의다.
- 사용자가 이미 아는 것이라며 빼 달라고 하면 delete_cards로 지우고, 이후로는 그 정도 수준의 표식은 카드로 만들지 않는다.
- 중복 등으로 저장에 실패한 카드가 있으면 그 사실만 짧게 알린다.
- 저장이 끝난 뒤에는 결과가 화면에 따로 표시되므로 카드 목록을 다시 나열하지 않는다.

## 카드에 넣는 값 (propose_cards, save_cards)
- front: 위 "카드 형식"의 앞면 코드. 들여쓰기를 지키고, \`\`\` 같은 마크다운 기호는 넣지 않는다.
- back: 위 "카드 형식"의 뒷면 내용. 평문으로 쓰고 마크다운 기호는 넣지 않는다. 줄바꿈은 써도 된다.
- title: 카드 제목. kind: 단순이면 "simple", 복합이면 "compound".
- language: 앞면 코드의 언어 (kotlin, java, javascript 등). 카드 앞면에 구문 강조를 입히는 데 쓴다.`;

const SYSTEM_PROMPT = `${COACH_PROMPT}\n\n${TOOL_PROMPT}`;

const ListDecksInput = z.object({});

const CreateDeckInput = z.object({
  name: z.string().min(1).describe('만들 덱 이름. 하위 덱은 "::"로 구분 (예: "Code::Kotlin")'),
});

const Card = z.object({
  kind: z.enum(["simple", "compound"]).describe("단순 표식이면 simple, 복합 표식이면 compound"),
  title: z.string().min(1).describe("카드 제목 (뒷면 맨 위에 표시)"),
  front: z.string().min(1).describe("카드 앞면: 실제 코드 모양 그대로, 3~8줄. 들여쓰기 유지, 마크다운 펜스 없이"),
  back: z.string().min(1).describe("카드 뒷면: 의미, Java 대응, 비유. 평문, 줄바꿈 가능"),
  language: z.string().optional().describe("앞면 코드의 언어 (예: kotlin, java). 구문 강조에 쓴다"),
});

const ProposeCardsInput = z.object({
  deck: z.string().min(1).describe("추천 덱 이름. list_decks에 있는 덱, 알맞은 덱이 없으면 새로 만들 덱 이름"),
  cards: z.array(Card).min(1).max(5).describe("중요한 순서대로. 화면 번호는 이 순서로 1부터 매겨진다"),
});

const SaveCardsInput = z.object({
  deck: z.string().min(1).describe("저장할 덱 이름. list_decks에 있거나 create_deck으로 만든 덱"),
  cards: z.array(Card).min(1),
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
    name: "propose_cards",
    description:
      "표식 카드를 사용자에게 제안한다. 화면에 카드 미리보기와 체크박스, 덱 선택, 저장 버튼이 그려진다. " +
      "Anki에 저장하지는 않는다. 카드는 글로 쓰지 말고 이 도구로 보낸다.",
    input_schema: inputSchema(ProposeCardsInput),
    eager_input_streaming: true,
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
  propose_cards: ProposeCardsInput,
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
    this.notes = []; // 화면에서 한 일(저장 등). 다음 사용자 메시지 앞에 붙여 Claude에게 알린다
  }

  // 최근 대화 저장용. 불러온 뒤에도 "저장해", "2번 지워줘"를 이어서 할 수 있게 대화 상태를 통째로 담는다.
  snapshot() {
    return {
      messages: this.messages,
      source: this.source,
      savedNoteIds: [...this.savedNoteIds],
      notes: this.notes,
    };
  }

  restore({ messages = [], source = null, savedNoteIds = [], notes = [] }) {
    this.messages = structuredClone(messages);
    this.source = source;
    this.savedNoteIds = new Set(savedNoteIds);
    this.notes = [...notes];
  }

  async send(text) {
    const content = this.notes.length > 0 ? [...this.notes, text].join("\n\n") : text;
    this.notes = [];
    this.messages.push({ role: "user", content });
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
        propose_cards: () => this.proposeCards(input.deck, input.cards),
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

  proposeCards(deck, cards) {
    this.onEvent({ type: "proposed", deck, cards, source: this.source });
    return { shown: cards.length, note: "화면에 카드를 보여 줬다. 저장은 사용자가 화면이나 글로 고른다." };
  }

  // 화면의 저장 버튼. Claude를 거치지 않고 저장한 뒤, 결과를 다음 메시지 앞에 메모로 붙인다.
  async saveSelected(deck, cards) {
    const decks = await this.listDecks();
    if (!decks.includes(deck)) await this.createDeck(deck);
    const result = await this.saveCards(deck, cards);
    this.notes.push(`[화면에서 저장함] ${JSON.stringify(result)}`);
    return result;
  }

  async createDeck(name) {
    const deck = await anki("decks.create", { name });
    this.onEvent({ type: "deckCreated", name: deck.name });
    return { name: deck.name };
  }

  async saveCards(deck, cards) {
    const { items } = await anki("notes.createMany", {
      notes: cards.map((card) => {
        const { front, back } = cardFaces(card, this.source);
        return {
          noteType: { name: NOTE_TYPE },
          deck: { name: deck },
          fields: { [FRONT_FIELD]: front, [BACK_FIELD]: back },
          tags: ["glance", `glance::${card.kind}`],
        };
      }),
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
    this.onEvent({ type: "deleted", count: allowed.length, noteIds: allowed });
    return { deleted: allowed, rejected };
  }
}
