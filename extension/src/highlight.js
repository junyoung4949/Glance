import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";

Object.entries({ bash, c, cpp, go, java, javascript, json, kotlin, python, rust, sql, swift, typescript, xml }).forEach(
  ([name, language]) => hljs.registerLanguage(name, language)
);

// 아이콘의 네이비 카드 위에 앰버를 주색으로 쓴다.
// Anki 카드에는 CSS를 넣을 수 없어서 색을 인라인 style로 박는다. 패널도 같은 HTML을 쓴다.
export const CODE_BG = "#1b2440";
export const CODE_FG = "#e6e9f2";

const TOKEN_STYLES = {
  keyword: "color:#f5b83d",
  "selector-tag": "color:#f5b83d",
  literal: "color:#f59e7a",
  number: "color:#f59e7a",
  string: "color:#9fdcb8",
  regexp: "color:#9fdcb8",
  title: "color:#8fbaff",
  "built_in": "color:#e9d49a",
  type: "color:#e9d49a",
  meta: "color:#c3a6ff",
  attr: "color:#8fbaff",
  attribute: "color:#8fbaff",
  name: "color:#f5b83d",
  symbol: "color:#f59e7a",
  comment: "color:#7f879e;font-style:italic",
  doctag: "color:#a9b0c4",
};

// URL이나 파일 이름의 확장자로 언어를 짐작한다
const EXTENSIONS = {
  kt: "kotlin",
  kts: "kotlin",
  java: "java",
  js: "javascript",
  mjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  py: "python",
  go: "go",
  rs: "rust",
  swift: "swift",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  hpp: "cpp",
  sql: "sql",
  sh: "bash",
  json: "json",
  xml: "xml",
  html: "xml",
};

export function languageFromUrl(url) {
  const match = String(url ?? "").match(/\.([a-z0-9]+)(?:[?#]|$)/i);
  return EXTENSIONS[match?.[1]?.toLowerCase()] ?? "";
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

// hljs가 만든 class="hljs-keyword" 같은 span을 style 속성으로 바꾼다
function inlineStyles(html) {
  return html.replace(/<span class="hljs-([\w-]+)[^"]*">/g, (_, token) => {
    const style = TOKEN_STYLES[token];
    return style ? `<span style="${style}">` : "<span>";
  });
}

/** 강조된 코드 HTML과 실제로 쓴 언어 이름을 돌려준다 */
export function highlight(code, language = "") {
  const name = language.toLowerCase();
  if (["text", "plaintext", "txt"].includes(name)) return { html: escapeHtml(code), language: "" };
  try {
    if (name && hljs.getLanguage(name)) {
      return { html: inlineStyles(hljs.highlight(code, { language: name }).value), language: name };
    }
    const auto = hljs.highlightAuto(code);
    return { html: inlineStyles(auto.value), language: name || auto.language || "" };
  } catch {
    return { html: escapeHtml(code), language: name };
  }
}

export { escapeHtml };
