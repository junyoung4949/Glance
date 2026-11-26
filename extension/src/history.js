// 최근 대화를 chrome.storage.local에 보관한다. 코드와 API 메시지가 통째로 들어가므로 개수를 제한한다.
const HISTORY_KEY = "history";
export const MAX_HISTORY = 5;

/**
 * @typedef {object} Conversation
 * @property {string} id
 * @property {string} title
 * @property {{ url: string, title: string } | null} source
 * @property {number} updatedAt
 * @property {object[]} transcript 화면에 그린 항목 (code, user, assistant, event)
 * @property {object} agent Agent.snapshot() 결과
 */

/** @returns {Promise<Conversation[]>} 최근 것부터 */
export async function listConversations() {
  const { [HISTORY_KEY]: history = [] } = await chrome.storage.local.get(HISTORY_KEY);
  return history;
}

export async function saveConversation(conversation) {
  const history = await listConversations();
  const others = history.filter((item) => item.id !== conversation.id);
  await chrome.storage.local.set({ [HISTORY_KEY]: [conversation, ...others].slice(0, MAX_HISTORY) });
}

export async function deleteConversation(id) {
  const history = await listConversations();
  await chrome.storage.local.set({ [HISTORY_KEY]: history.filter((item) => item.id !== id) });
}

// 목록에 보여 줄 제목: 가져온 코드의 첫 줄, 없으면 첫 질문
export function titleOf(transcript) {
  const first = transcript.find((entry) => entry.type === "code" || entry.type === "user");
  const line = (first?.code ?? first?.text ?? "")
    .split("\n")
    .map((text) => text.trim())
    .find(Boolean);
  if (!line) return "대화";
  return line.length > 48 ? `${line.slice(0, 48)}…` : line;
}
