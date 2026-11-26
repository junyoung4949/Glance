import { CODE_BG, CODE_FG, highlight } from "./highlight.js";

const ENDPOINT = "http://127.0.0.1:8765/api/v1";

// Anki를 한국어로 쓰면 노트 타입/필드 이름이 번역돼 있을 수 있다. 그때는 여기만 바꾸면 된다.
export const NOTE_TYPE = "Basic";
export const FRONT_FIELD = "Front";
export const BACK_FIELD = "Back";

let nextId = 1;

export async function call(method, params = {}) {
  const id = nextId++;
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    });
  } catch {
    throw new Error("Anki에 연결할 수 없습니다. Anki가 켜져 있는지 확인하세요.");
  }
  if (response.status === 403) throw new Error("Anki에서 이 확장의 접근을 허용해 주세요.");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const reply = await response.json();
  if (reply.error) throw new Error(reply.error.message);
  return reply.result;
}

export async function connect() {
  const permission = await call("access.requestPermission");
  if (permission.permission !== "granted") {
    throw new Error("Anki에서 접근이 거부되었습니다.");
  }
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = String(text ?? "");
  return div.innerHTML;
}

// 필드는 HTML이므로 입력한 텍스트를 그대로 넣으면 태그로 해석된다
export function toHtml(text) {
  return escapeHtml(String(text ?? "").trim()).replace(/\n/g, "<br>");
}

// 코드는 들여쓰기와 줄바꿈이 뜻을 가지므로 <pre>에 그대로 넣는다.
// Basic 템플릿은 가운데 정렬이라, 블록은 가운데에 두고 안의 코드만 왼쪽 정렬한다.
// 노트 타입 CSS에 기대지 않도록 색은 모두 인라인 style로 넣는다.
export function toCodeHtml(code, language = "") {
  const trimmed = String(code ?? "").replace(/^\n+|\s+$/g, "");
  const { html } = highlight(trimmed, language);
  const style = [
    "display:inline-block",
    "margin:0",
    "padding:12px 16px",
    "border-radius:10px",
    `background:${CODE_BG}`,
    `color:${CODE_FG}`,
    "text-align:left",
    "font:14px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
    "white-space:pre",
    "overflow-x:auto",
    "max-width:100%",
  ].join(";");
  return `<pre style="${style}"><code>${html}</code></pre>`;
}

// 카드 앞뒷면 HTML. 사이드패널 미리보기도 이 HTML을 그대로 그려서, 저장될 모양과 같게 보인다.
export function cardFaces(card, source = null) {
  const sourceHtml = source?.url
    ? `<br><br><small><a href="${toHtml(source.url)}">${toHtml(source.title || source.url)}</a></small>`
    : "";
  return {
    front: toCodeHtml(card.front, card.language),
    back: `<b>${toHtml(card.title)}</b><br>${toHtml(card.back)}${sourceHtml}`,
  };
}
