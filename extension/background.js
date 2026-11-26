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
function readSelectionInPage() {
  // GitHub 코드 뷰처럼 textarea 위에서 선택하면 getSelection()이 비어 있다
  const active = document.activeElement;
  if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
    const text = active.value.slice(active.selectionStart ?? 0, active.selectionEnd ?? 0);
    if (text) return text;
  }
  return window.getSelection()?.toString() ?? "";
}

// info.selectionText는 줄바꿈이 사라질 수 있어서, 코드는 페이지에서 직접 읽는다
async function readSelection(tabId, frameId, fallback) {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId ?? 0] },
      func: readSelectionInPage,
    });
    if (injection?.result?.trim()) return injection.result;
  } catch {
    // chrome:// 페이지나 PDF 뷰어처럼 스크립트를 넣을 수 없는 곳
  }
  return fallback;
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab) return;

  // sidePanel.open()은 사용자 동작 직후에만 허용되므로 await보다 먼저 호출한다
  chrome.sidePanel.open({ windowId: tab.windowId });

  const text = await readSelection(tab.id, info.frameId, info.selectionText);

  // 사이드패널이 아직 로드되지 않았을 수 있어서, 메시지 대신 storage로 넘긴다
  chrome.storage.session.set({
    pendingCode: {
      text,
      url: tab.url,
      title: tab.title,
      at: Date.now(),
    },
  });
});
