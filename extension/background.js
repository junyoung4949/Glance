const MENU_ID = "glance-read";

// 툴바 아이콘을 누르면 사이드패널이 열린다
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "Glance: 표식 찾기",
    contexts: ["selection"],
  });
});

// 페이지 안에서 실행된다. 바깥 변수를 참조하면 안 된다.
// text는 선택한 코드, context는 그 코드가 들어 있는 파일(또는 코드 블록) 전체다.
function readSelectionInPage() {
  // GitHub 코드 뷰처럼 textarea 위에서 선택하면 getSelection()이 비어 있다. 이때 textarea 값이 파일 전체다.
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
    const text = active.value.slice(active.selectionStart ?? 0, active.selectionEnd ?? 0);
    if (text) return { text, context: active.value };
  }

  const selection = window.getSelection();
  const text = selection?.toString() ?? "";
  let node = selection?.rangeCount ? selection.getRangeAt(0).commonAncestorContainer : null;
  if (node && node.nodeType !== Node.ELEMENT_NODE) node = node.parentElement;
  // innerText라야 화면에 보이는 줄바꿈이 남는다
  const block = node?.closest("pre, code");
  return { text, context: block?.innerText ?? "" };
}

// info.selectionText는 줄바꿈이 사라질 수 있어서, 코드는 페이지에서 직접 읽는다
async function readSelection(tabId, frameId, fallback) {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId ?? 0] },
      func: readSelectionInPage,
    });
    if (injection?.result?.text?.trim()) return injection.result;
  } catch {
    // chrome:// 페이지나 PDF 뷰어처럼 스크립트를 넣을 수 없는 곳
  }
  return { text: fallback, context: "" };
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab) return;

  // sidePanel.open()은 사용자 동작 직후에만 허용되므로 await보다 먼저 호출한다
  chrome.sidePanel.open({ windowId: tab.windowId });

  const { text, context } = await readSelection(tab.id, info.frameId, info.selectionText);

  // 사이드패널이 아직 로드되지 않았을 수 있어서, 메시지 대신 storage로 넘긴다
  chrome.storage.session.set({
    pendingCode: {
      text,
      context,
      url: tab.url,
      title: tab.title,
      at: Date.now(),
    },
  });
});
