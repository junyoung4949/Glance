import Anthropic from "@anthropic-ai/sdk";
import MarkdownIt from "markdown-it";
import { Agent } from "./agent.js";
import { connect } from "./anki.js";
import { escapeHtml, highlight, languageFromUrl } from "./highlight.js";

const MAX_CODE_LENGTH = 20000; // 함수 몇 개 분량. 파일 전체를 통째로 보내는 실수를 막는다

const newChatButton = document.getElementById("new-chat");
const settingsToggle = document.getElementById("toggle-settings");
const settingsForm = document.getElementById("settings");
const apiKeyInput = document.getElementById("api-key");
const log = document.getElementById("log");
const composer = document.getElementById("composer");
const input = document.getElementById("input");
const sendButton = document.getElementById("send");

const DEFAULT_PLACEHOLDER = input.placeholder;
const GUESS_PLACEHOLDER = "이 코드가 하는 일을 먼저 추측해 적어 보세요 (비워 두고 Enter면 바로 분석)";

let agent = null;
let busy = false;
let ankiConnected = false;
let pendingCode = null; // 우클릭으로 가져와서 추측을 기다리는 코드
let currentBubble = null; // 지금 스트리밍 중인 assistant 말풍선
let currentText = ""; // currentBubble에 지금까지 들어온 마크다운 원문

// html: false라서 모델이 쓴 HTML 태그는 이스케이프된다. breaks: true는 한 줄 줄바꿈도 살린다.
const markdown = new MarkdownIt({ html: false, breaks: true, linkify: true });
const defaultLinkOpen =
  markdown.renderer.rules.link_open ?? ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  // 사이드패널 안에서 페이지가 바뀌지 않도록 링크는 새 탭으로 연다
  tokens[idx].attrSet("target", "_blank");
  tokens[idx].attrSet("rel", "noopener noreferrer");
  return defaultLinkOpen(tokens, idx, options, env, self);
};

// 답변 속 코드 블록과 가져온 코드 미리보기가 같은 모양을 쓴다
function codeBlockHtml(code, language = "") {
  const { html, language: shown } = highlight(code.replace(/\n$/, ""), language);
  return (
    `<div class="code-block">` +
    `<div class="code-head"><span>${escapeHtml(shown || "code")}</span>` +
    `<button type="button" class="copy">복사</button></div>` +
    `<pre><code>${html}</code></pre></div>`
  );
}

markdown.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx];
  return codeBlockHtml(token.content, token.info.trim().split(/\s+/)[0]);
};

function scrollToBottom() {
  log.scrollTop = log.scrollHeight;
}

function addMessage(role, text = "") {
  const bubble = document.createElement("div");
  bubble.className = `message ${role}`;
  bubble.textContent = text;
  log.append(bubble);
  scrollToBottom();
  return bubble;
}

function addCodePreview(code, source) {
  const box = document.createElement("div");
  box.className = "code-preview";
  box.innerHTML = codeBlockHtml(code, languageFromUrl(source?.url));
  if (source) {
    const line = document.createElement("div");
    line.className = "source";
    line.textContent = source.title;
    line.title = source.url;
    box.append(line);
  }
  log.append(box);
  scrollToBottom();
}

function addEvent(text, { error = false, items = [] } = {}) {
  const box = document.createElement("div");
  box.className = error ? "event error" : "event";
  box.textContent = text;
  if (items.length > 0) {
    const list = document.createElement("ul");
    for (const item of items) {
      const li = document.createElement("li");
      li.textContent = item.text;
      if (item.failed) li.className = "failed";
      list.append(li);
    }
    box.append(list);
  }
  log.append(box);
  scrollToBottom();
}

function handleAgentEvent(event) {
  switch (event.type) {
    case "text":
      if (!currentBubble) {
        currentBubble = addMessage("assistant");
        currentText = "";
      }
      currentText += event.delta;
      currentBubble.innerHTML = markdown.render(currentText);
      scrollToBottom();
      break;
    case "discard":
      currentBubble?.remove();
      currentBubble = null;
      break;
    case "saved":
      currentBubble = null;
      addEvent(`Anki "${event.deck}" 덱에 저장`, {
        items: event.results.map((result) => ({
          text: result.saved ? result.title : `${result.title} (실패: ${result.error})`,
          failed: !result.saved,
        })),
      });
      break;
    case "deckCreated":
      currentBubble = null;
      addEvent(`Anki에 "${event.name}" 덱을 만들었습니다`);
      break;
    case "deleted":
      currentBubble = null;
      addEvent(`카드 ${event.count}개 삭제`);
      break;
    case "notice":
      currentBubble = null;
      addEvent(event.text, { error: true });
      break;
  }
}

function describeError(error) {
  if (error instanceof Anthropic.AuthenticationError) return "API 키가 올바르지 않습니다. 설정에서 확인하세요.";
  if (error instanceof Anthropic.RateLimitError) return "요청이 너무 많습니다. 잠시 후 다시 시도하세요.";
  if (error instanceof Anthropic.APIConnectionError) return "Claude API에 연결할 수 없습니다.";
  if (error instanceof Anthropic.APIError) return `Claude API 오류 (${error.status}): ${error.message}`;
  return error.message;
}

function setBusy(value) {
  busy = value;
  sendButton.disabled = value;
  newChatButton.disabled = value;
}

function requireAgent() {
  if (agent) return true;
  addEvent("설정에서 Anthropic API 키를 먼저 입력하세요.", { error: true });
  settingsForm.hidden = false;
  apiKeyInput.focus();
  return false;
}

// text는 Claude에게 보내는 원문, display는 말풍선에 보여 줄 글 (비어 있으면 말풍선 없음)
async function ask(text, display = text) {
  if (busy || !text.trim() || !requireAgent()) return;

  if (display.trim()) addMessage("user", display);
  currentBubble = null;
  setBusy(true);
  try {
    if (!ankiConnected) await connectAnki();
    await agent.send(text);
  } catch (error) {
    addEvent(describeError(error), { error: true });
  } finally {
    currentBubble = null;
    setBusy(false);
    input.focus();
  }
}

function setPendingCode(value) {
  pendingCode = value;
  input.placeholder = value ? GUESS_PLACEHOLDER : DEFAULT_PLACEHOLDER;
}

function startNewChat(source = null) {
  agent?.reset(source);
  setPendingCode(null);
  log.replaceChildren();
}

// 코드 안에 ```가 있어도 깨지지 않도록 코드 속 가장 긴 백틱보다 긴 펜스를 쓴다
function fence(code) {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const marks = "`".repeat(longest + 1);
  return `${marks}\n${code}\n${marks}`;
}

async function analyzePendingCode(guess) {
  if (!requireAgent()) {
    input.value = guess; // API 키를 넣은 뒤 다시 보낼 수 있게 추측을 되돌려 둔다
    return;
  }
  const { code, source } = pendingCode;
  setPendingCode(null);

  const sourceLine = source ? `\n\n출처: ${source.title} (${source.url})` : "";
  const guessPart = guess.trim() ? `\n\n내 추측:\n${guess.trim()}` : "";
  await ask(`다음 코드에서 표식을 찾아줘.\n\n${fence(code)}${sourceLine}${guessPart}`, guess);
}

function receiveCode(selection) {
  if (busy) {
    addEvent("이전 답변이 끝난 뒤 다시 시도하세요.", { error: true });
    return;
  }
  const code = selection.text?.replace(/^\n+|\s+$/g, "") ?? "";
  if (!code) return;
  if (code.length > MAX_CODE_LENGTH) {
    addEvent(`선택한 코드가 너무 깁니다 (${code.length}자). 함수 하나 정도로 줄여서 다시 선택하세요.`, { error: true });
    return;
  }

  const source = selection.url ? { url: selection.url, title: selection.title || selection.url } : null;
  startNewChat(source);
  addCodePreview(code, source);
  setPendingCode({ code, source });
  input.focus();
}

// background.js가 우클릭 메뉴에서 넘겨준 코드를 한 번만 꺼내 쓴다.
// 패널이 막 열릴 때는 init과 onChanged가 동시에 부를 수 있어서 at으로 중복을 거른다.
let lastSelectionAt = 0;

async function takePendingSelection() {
  const { pendingCode: selection } = await chrome.storage.session.get("pendingCode");
  if (!selection || selection.at <= lastSelectionAt) return;
  lastSelectionAt = selection.at;
  await chrome.storage.session.remove("pendingCode");
  receiveCode(selection);
}

async function connectAnki() {
  await connect();
  ankiConnected = true;
}

function createAgent(apiKey) {
  agent = apiKey ? new Agent({ apiKey, onEvent: handleAgentEvent }) : null;
}

composer.addEventListener("submit", (event) => {
  event.preventDefault();
  if (busy) return;
  const text = input.value;
  input.value = "";
  if (pendingCode) {
    analyzePendingCode(text);
  } else {
    ask(text);
  }
});

input.addEventListener("keydown", (event) => {
  // 한글 조합 중의 Enter는 글자 확정용이므로 무시한다
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    composer.requestSubmit();
  }
});

newChatButton.addEventListener("click", () => startNewChat());

// 스트리밍 중에는 말풍선 innerHTML이 계속 바뀌므로 복사 버튼은 위임으로 처리한다
log.addEventListener("click", async (event) => {
  const button = event.target.closest(".copy");
  if (!button) return;
  const code = button.closest(".code-block").querySelector("code").textContent;
  await navigator.clipboard.writeText(code);
  button.textContent = "복사됨";
  setTimeout(() => (button.textContent = "복사"), 1200);
});

settingsToggle.addEventListener("click", () => {
  settingsForm.hidden = !settingsForm.hidden;
});

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const apiKey = apiKeyInput.value.trim();
  await chrome.storage.local.set({ apiKey });
  createAgent(apiKey);
  settingsForm.hidden = true;
  addEvent(apiKey ? "API 키를 저장했습니다." : "API 키를 지웠습니다.");
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "session" && changes.pendingCode?.newValue) takePendingSelection();
});

async function init() {
  const { apiKey = "" } = await chrome.storage.local.get("apiKey");
  apiKeyInput.value = apiKey;
  createAgent(apiKey);
  if (!apiKey) settingsForm.hidden = false;

  try {
    await connectAnki();
  } catch (error) {
    addEvent(error.message, { error: true });
  }

  await takePendingSelection();
}

init();
