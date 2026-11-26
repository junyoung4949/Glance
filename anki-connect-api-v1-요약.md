# Anki-Connect API v1 요약

> 원문: https://git.sr.ht/~foosoft/anki-connect/tree/master/API_V1.md (2026-11-17 기준)
> 원문은 메서드마다 파라미터 표, 예제, 에러 목록을 전부 붙여서 157KB나 됩니다. 이 문서에는 **어떤 API가 있고 각각 뭘 하는지**만 추렸습니다.

## 0. 기본 개념 (이것만 알면 됨)

| 항목 | 내용 |
|---|---|
| 엔드포인트 | `POST http://127.0.0.1:8765/api/v1` (Anki 데스크톱이 켜져 있고 애드온이 활성화돼 있어야 함) |
| 요구 버전 | Anki 26.08 이상. 예전 API는 `/` 경로에서 계속 쓸 수 있음(legacy) |
| 형식 | JSON-RPC 2.0 → `{"jsonrpc":"2.0","id":1,"method":"decks.list","params":{}}` |
| 인증 | `apiKey`를 설정했다면 `Authorization: Bearer <key>` 헤더를 붙임 |
| 브라우저 출처(Origin) | 크롬 확장처럼 브라우저에서 호출하면 origin 허가가 따로 필요함 → `access.requestPermission` |
| ID | 모든 엔티티 ID는 **숫자 문자열** (`"1700000000001"`) |
| 참조(Reference) | 덱/노트타입/프리셋은 `{"id":"1"}` 또는 `{"name":"Default"}` 중 **하나만** 써서 가리킴 |
| 필드 | HTML 문자열. 필드 이름은 정확히 일치해야 함 (`Front`, `Back` 등) |
| 오래 걸리는 작업 | `Completion: operation`인 메서드는 결과 대신 `operationId`를 돌려줌. `operations.get`으로 상태를 확인(polling)해야 함 |
| 일괄 결과 | `{"items":[{index, result}|{index, error}]}` 형태로, 항목별 성공/실패가 따로 옴 |
| HTTP 에러 | 401 키 오류 · 403 origin 거부 · 405 POST 아님 · 413 본문 과대(16MiB 초과). JSON-RPC 에러는 HTTP 200으로 옴 |

### 주요 에러 코드
| 코드 | 타입 | 뜻 |
|---|---|---|
| 1001 | notFound | 대상이 없음 |
| 1002 | validationFailed | 내용 검증 실패 (빈 필드, 중복 등) |
| 1003 | editorConflict | Anki에 열린 편집창 때문에 변경 불가 |
| 1004 | collectionUnavailable | 컬렉션이 열려 있지 않음 |
| 1005 | staleSession | 세션이 바뀜 (프로필 전환 등) |
| 1010 | busy | 바쁨 / 용량 한도 |
| 1012 | ioError | 파일·다운로드·임포트 실패 |
| 1013 | invalidSearch | 검색 쿼리 오류 |

---

## 1. 탐색 · 순차 실행 (Discovery)
| API | 해석 | 설명 |
|---|---|---|
| `api.describe` | API 설명 조회 | 지금 쓸 수 있는 메서드, 스키마, 제한값을 알려줌. 연결 확인용으로도 좋음 |
| `api.execute` | 명령 순차 실행 | 여러 명령을 순서대로 실행하고 각각의 결과를 돌려줌. 앞이 실패해도 계속 진행하며, 트랜잭션은 아님 (operation) |

## 2. 접근 권한 (Access)
| API | 해석 | 설명 |
|---|---|---|
| `access.requestPermission` | 접근 권한 요청 | 호출한 웹/확장의 origin으로 사용 허가를 요청함. API 키 없이 호출할 수 있고, 결과로 `granted/denied`와 API 키 필요 여부가 옴 |

## 3. 프로필 (Profiles)
| API | 해석 | 설명 |
|---|---|---|
| `profiles.list` | 프로필 목록 | 존재하는 Anki 프로필 목록 |
| `profiles.getActive` | 현재 프로필 | 활성 프로필 (없으면 null) |
| `profiles.switch` | 프로필 전환 | 다른 프로필로 바꿈 (operation) |

## 4. 컬렉션 (Collection lifecycle)
| API | 해석 | 설명 |
|---|---|---|
| `collection.get` | 컬렉션 정보 | 현재 컬렉션과 세션 정보 조회 |
| `collection.sync` | 동기화 | AnkiWeb 동기화 1회 실행 (operation) |
| `collection.refresh` | 새로고침 | Anki 창(과 캐시)을 새로고침 |
| `collection.checkIntegrity` | 무결성 검사 | DB 검사·복구 (undo 기록이 지워짐) |
| `collection.undo` | 실행 취소 | 마지막 작업을 되돌림 |

## 5. 노트 (Notes) ⭐
| API | 해석 | 설명 |
|---|---|---|
| `notes.get` | 노트 조회 | 노트 하나의 필드·태그·카드 ID |
| `notes.getMany` | 노트 여러 개 조회 | 입력 순서대로 여러 노트 조회 |
| `notes.search` | 노트 검색 | Anki 검색 문법(`deck:Default word`)으로 노트 ID 검색. 페이지당 최대 1000개, cursor로 다음 페이지 |
| `notes.validate` | 노트 검증 | 실제로 만들지 않고 생성 가능 여부(빈 필드, **중복** 등)만 확인 |
| `notes.validateMany` | 노트 일괄 검증 | 여러 노트를 각각 검증 |
| `notes.create` | 노트 생성 | 노트 1개를 만들고 생성된 카드 ID를 돌려줌 |
| `notes.createMany` | 노트 일괄 생성 | 여러 개 생성. `atomic:true`면 전부 성공하거나 전부 실패 |
| `notes.update` | 노트 수정 | 필드/태그 수정 (필드는 이름 단위로 병합, 태그는 통째로 교체) |
| `notes.delete` | 노트 삭제 | 노트와 그 카드 삭제 |
| `notes.planConversion` | 변환 계획 | 노트 타입을 바꿀 때 필드·템플릿 매핑안과 토큰을 받음 |
| `notes.convert` | 노트 타입 변환 | 위 계획 토큰으로 실제 변환 |
| `notes.findEmpty` | 빈 노트 찾기 | 필드가 비었거나 카드가 없는 노트를 찾음 (삭제는 안 함) |

## 6. 태그 (Tags)
| API | 해석 | 설명 |
|---|---|---|
| `tags.list` | 태그 목록 | 등록된 모든 태그 |
| `tags.add` | 태그 추가 | 지정한 노트에 태그 추가 |
| `tags.remove` | 태그 제거 | 지정한 노트에서 태그 제거 |
| `tags.replace` | 태그 이름 바꾸기 | 특정 노트 또는 전체 노트에서 태그 A → B |
| `tags.deleteUnused` | 미사용 태그 정리 | 어떤 노트에도 안 쓰이는 태그 삭제 |

## 7. 카드 (Cards)
| API | 해석 | 설명 |
|---|---|---|
| `cards.get` | 카드 조회 | 카드 상태(덱, 플래그, 스케줄) |
| `cards.getMany` | 카드 여러 개 조회 | 입력 순서대로 조회 |
| `cards.search` | 카드 검색 | Anki 검색 문법으로 카드 ID 검색 |
| `cards.render` | 카드 렌더링 | 앞면/뒷면 HTML과 CSS를 돌려줌 (미리보기용) |
| `cards.move` | 카드 이동 | 다른 덱으로 이동 |
| `cards.setSuspended` | 일시정지 설정 | 카드 suspend/해제 |
| `cards.setFlags` | 플래그 설정 | 색 플래그 0~7 지정 (0 = 해제) |

## 8. 스케줄링 (Scheduling)
| API | 해석 | 설명 |
|---|---|---|
| `scheduling.get` | 스케줄 상태 조회 | 카드의 현재 스케줄 상태 |
| `scheduling.getQueue` | 복습 대기열 | 스케줄러 순서대로 다음 카드들과 남은 개수 |
| `scheduling.predict` | 답변 예측 | Again/Hard/Good/Easy를 누르면 다음 간격이 어떻게 되는지 + 답변용 `stateToken` |
| `scheduling.getDue` | 기한 확인 | 지금 복습할 차례인지 |
| `scheduling.answer` | 답변하기 | predict 토큰으로 카드에 답변 (복습 처리) |
| `scheduling.answerMany` | 일괄 답변 | 여러 카드에 각각 답변 |
| `scheduling.repositionNewCards` | 새 카드 순서 변경 | 새 카드가 나올 순서를 바꿈 |
| `scheduling.reset` | 초기화 | 카드를 새 카드로 되돌림 |
| `scheduling.setDueDate` | 기한 지정 | 기한을 "3"(3일 뒤), "1-7" 같은 문법으로 지정 |

## 9. 덱 (Decks) ⭐
| API | 해석 | 설명 |
|---|---|---|
| `decks.list` | 덱 목록 | 모든 덱 (이름순) |
| `decks.get` | 덱 조회 | 이름/ID로 덱 찾기 (없으면 만들지 않고 에러) |
| `decks.create` | 덱 생성 | 덱 생성. 이미 있으면 기존 덱을 돌려줌. `A::B`로 하위 덱 |
| `decks.update` | 덱 이름 변경 | 이름 바꾸기 / 계층 이동 |
| `decks.delete` | 덱 삭제 | 덱과 카드 삭제 (`deleteCards:true` 명시 필수) |
| `decks.getCounts` | 덱 카운트 | 새 카드/학습/복습 개수와 전체 카드 수 |

## 10. 덱 프리셋 (Deck presets = 덱 옵션)
| API | 해석 | 설명 |
|---|---|---|
| `deckPresets.list` | 프리셋 목록 | 덱 옵션 프리셋 목록 |
| `deckPresets.get` | 프리셋 조회 | 프리셋 설정값 |
| `deckPresets.create` | 프리셋 생성 | 기존 프리셋이나 기본값을 복제해서 생성 |
| `deckPresets.update` | 프리셋 수정 | 설정 변경 (operation) |
| `deckPresets.assign` | 프리셋 적용 | 덱에 프리셋 지정 (operation) |
| `deckPresets.delete` | 프리셋 삭제 | 쓰는 덱이 있으면 대체 프리셋을 지정해야 함 |

## 11. 노트 타입 (Note types) ⭐
| API | 해석 | 설명 |
|---|---|---|
| `noteTypes.list` | 노트 타입 목록 | Basic, Cloze 등 목록 |
| `noteTypes.get` | 노트 타입 조회 | 필드 순서, 템플릿, CSS |
| `noteTypes.create` | 노트 타입 생성 | 일반/클로즈 노트 타입 생성 |
| `noteTypes.update` | 노트 타입 설정 수정 | CSS 같은 구조 외 설정 변경 |
| `noteTypes.editStructure` | 구조 편집 | 필드/템플릿 추가·삭제·순서 변경 |
| `noteTypes.getTemplateUsage` | 템플릿 필드 사용 조회 | 앞/뒷면 템플릿이 어떤 필드를 참조하는지 |
| `noteTypes.replaceText` | 템플릿 텍스트 치환 | 템플릿 안의 문자열 찾아 바꾸기 |
| `noteTypes.deleteUnused` | 미사용 노트 타입 삭제 | 쓰는 노트가 0개인 타입만 삭제 |

## 12. 미디어 (Media) ⭐
| API | 해석 | 설명 |
|---|---|---|
| `media.store` | 미디어 저장 | 이미지/오디오를 base64, 로컬 경로, **URL** 중 하나로 받아 저장. 실제 저장된 파일명을 돌려줌 (operation, 최대 64MiB) |
| `media.get` | 미디어 읽기 | 파일 내용을 base64로 |
| `media.list` | 미디어 목록 | glob 패턴(`*.mp3`)으로 파일명 목록 |
| `media.delete` | 미디어 삭제 | Anki 휴지통으로 이동 |
| `media.getDirectory` | 미디어 폴더 경로 | 로컬 `collection.media` 경로 |

## 13. 복습 기록 (Review history)
| API | 해석 | 설명 |
|---|---|---|
| `reviews.list` | 복습 기록 목록 | 복습 로그 (ID 오름차순, `afterId`로 이어서 읽기) |
| `reviews.getLatestId` | 최신 기록 ID | 가장 최근 복습 기록의 ID |

## 14. 통계 (Statistics)
| API | 해석 | 설명 |
|---|---|---|
| `statistics.getToday` | 오늘 통계 | 오늘 실제 복습한 횟수 |
| `statistics.getReviewDays` | 복습한 날짜들 | 복습이 있었던 날과 횟수 (잔디 그래프용) |
| `statistics.getSummary` | 통계 요약 | 컬렉션/덱 단위 구조화된 통계 |
| `statistics.getHtml` | HTML 통계 | 예전 방식 HTML 리포트 |

## 15. 패키지 가져오기/내보내기 (Packages)
| API | 해석 | 설명 |
|---|---|---|
| `packages.import` | 패키지 가져오기 | `.apkg` 가져오기 |
| `packages.export` | 패키지 내보내기 | 덱을 `.apkg`로 내보내기 |

## 16. 브라우저 창 (Browser) — Anki의 카드 탐색 창
| API | 해석 | 설명 |
|---|---|---|
| `browser.open` | 탐색 창 열기 | 검색어를 넣어 Anki 탐색 창을 엶 (operation) |
| `browser.getSelection` | 선택 항목 조회 | 탐색 창에서 선택된 노트/카드 |
| `browser.select` | 선택 변경 | 열린 탐색 창의 선택을 바꿈 |

## 17. 편집기 (Editors)
| API | 해석 | 설명 |
|---|---|---|
| `editors.openNote` | 노트 편집창 열기 | 기존 노트를 편집기로 엶 |
| `editors.openAdd` | 추가 창 열기 | Anki "추가" 창을 열고 내용을 미리 채움 (사용자가 직접 확인하고 저장) |
| `editors.updateDraft` | 초안 수정 | 열린 추가 창의 내용 교체(`replace`) 또는 덧붙이기(`append`) |

## 18. 복습 화면 (Reviewer) — Anki에서 지금 복습 중인 카드
| API | 해석 | 설명 |
|---|---|---|
| `reviewer.get` | 복습 상태 조회 | 현재 카드와 앞/뒷면 상태 |
| `reviewer.startTimer` | 타이머 재시작 | 현재 카드 타이머 리셋 |
| `reviewer.showQuestion` | 질문 보기 | 앞면 표시 |
| `reviewer.showAnswer` | 정답 보기 | 뒷면 표시 |
| `reviewer.answer` | 답변 | 현재 카드에 Again~Easy로 답변 |
| `reviewer.playAudio` | 오디오 재생 | 현재 면의 오디오 다시 재생 |

## 19. 애플리케이션 (Application)
| API | 해석 | 설명 |
|---|---|---|
| `application.navigate` | 화면 이동 | Anki 메인 창을 특정 화면(덱 목록 등)으로 |
| `application.importFile` | 파일 가져오기 | 대화형 가져오기 창 실행 |
| `application.exit` | 종료 | Anki 종료 요청 |

## 20. 고급 쓰기 (Advanced)
| API | 해석 | 설명 |
|---|---|---|
| `advanced.cards.update` | 카드 메타데이터 직접 수정 | 스케줄 관련 값을 직접 수정 (전문가용) |
| `advanced.reviews.import` | 복습 기록 가져오기 | 과거 복습 로그를 추가 (undo 기록이 지워짐) |

## 21. 작업 추적 (Operations)
| API | 해석 | 설명 |
|---|---|---|
| `operations.get` | 작업 상태 조회 | operationId의 상태(`queued/running/waitingForUser/succeeded/failed/cancelled`)와 결과 |
| `operations.cancel` | 작업 취소 요청 | 취소를 요청함. 이미 반영된 변경은 되돌리지 않음 |

---

## 🧩 크롬 확장(단어 바로 저장)에 쓸 만한 기능

### A. 꼭 필요한 것 (MVP)
| 단계 | 쓸 API | 용도 |
|---|---|---|
| 1. 연결/권한 | `access.requestPermission` | 확장 첫 실행 때 호출. Anki에 확장 origin(`chrome-extension://<id>`) 허가 팝업이 뜸. `requireApiKey`가 true면 설정 화면에서 키를 입력받게 하기 |
| 2. 연결 확인 | `api.describe` 또는 `collection.get` | Anki가 꺼져 있으면 fetch가 실패함 → "Anki를 켜주세요" 안내 |
| 3. 덱 선택 | `decks.list` | 팝업/옵션 페이지에 저장할 덱 드롭다운 |
| 4. 노트 타입 선택 | `noteTypes.list` → `noteTypes.get` | 노트 타입을 고르면 필드 이름(`Front`/`Back` 등)을 읽어서 "단어 → 어느 필드, 뜻 → 어느 필드" 매핑 UI 만들기 |
| 5. 중복 확인 | `notes.validate` | 저장 전에 이미 있는 단어인지 확인. `issues`에 `duplicate`가 오고 `duplicateNoteIds`로 기존 노트도 알려줌 |
| 6. 저장 | `notes.create` | 실제 저장. `tags`로 `snag`, 사이트 도메인 등을 붙이면 나중에 찾기 쉬움. `duplicates` 옵션으로 중복 범위(컬렉션 전체/덱만)를 정할 수 있음 |

```js
// 드래그한 단어 하나 저장하는 최소 예시
await call("notes.create", {
  noteType: { name: "Basic" },
  deck: { name: "Vocabulary" },
  fields: { Front: word, Back: `${meaning}<br><small>${sentence}</small>` },
  tags: ["snag", location.hostname],
  duplicates: { scope: "deck", deck: { name: "Vocabulary" } }
});
```

### B. 있으면 좋은 것
| 기능 | 쓸 API | 아이디어 |
|---|---|---|
| 새 덱 만들기 | `decks.create` | 확장 안에서 바로 덱 생성 (이미 있으면 기존 덱을 돌려주니 "없으면 생성"을 그냥 이걸로 처리) |
| 발음/이미지 넣기 | `media.store` (+ `operations.get`) | `source:{url}`로 사전 사이트의 발음 mp3나 이미지를 Anki가 직접 다운로드하게 함. 돌아온 `filename`을 `[sound:파일명]` 또는 `<img src="파일명">`로 필드에 넣기. operation이라 polling 필요 |
| 저장 전 사용자 확인 | `editors.openAdd` | 바로 저장하지 않고 Anki "추가" 창을 미리 채운 채로 열기 ("검토 후 저장" 모드) |
| 이미 저장한 단어 표시 | `notes.search` (예: `"deck:Vocabulary" "Front:word"`) | 페이지에서 이미 외운 단어를 하이라이트하거나 팝업에 "이미 저장됨" 표시 |
| 기존 노트에 예문 추가 | `notes.get` → `notes.update` 또는 `tags.add` | 중복일 때 새로 만들지 않고 기존 노트에 새 예문이나 태그만 덧붙이기 |
| 여러 단어 한꺼번에 저장 | `notes.validateMany` → `notes.createMany` | 페이지에서 모아둔 단어 목록을 일괄 저장. 항목별로 성공/실패가 따로 옴 |
| 저장 취소 | `collection.undo` | 저장 직후 "되돌리기" 토스트 (단, 그 사이 Anki에서 다른 작업을 하면 그 작업이 취소될 수 있으니 주의) |
| 카드 미리보기 | `cards.render` | 저장된 카드의 앞/뒷면 HTML을 팝업에서 미리보기 |
| Anki에서 열기 | `browser.open` (`query: "nid:<noteId>"`) | 저장 후 "Anki에서 보기" 버튼 |
| 동기화 | `collection.sync` | 저장 후 AnkiWeb 동기화 버튼 (모바일 Anki와 바로 연동) |

### C. 덤 (선택)
| 기능 | 쓸 API |
|---|---|
| 오늘 복습량/남은 카드 배지 | `statistics.getToday`, `decks.getCounts` |
| 확장 전용 노트 타입 자동 생성 (단어/뜻/예문/출처URL/발음 필드) | `noteTypes.list`로 있는지 확인 → 없으면 `noteTypes.create` |

### 구현 시 주의할 점
- **CORS/Origin**: Anki-Connect 설정의 `webCorsOriginList`에 확장 origin이 있거나 `access.requestPermission`으로 허가를 받아야 함. 거부되면 HTTP **403**이 빈 본문으로 옴 → JSON 파싱 전에 `response.ok`부터 확인.
- **호출 위치**: content script가 아니라 **background(service worker)**에서 `fetch`하는 편이 안전함. `manifest.json`의 `host_permissions`에 `http://127.0.0.1:8765/*` 추가.
- **편집창 충돌(1003 editorConflict)**: Anki에서 편집창이 열려 있으면 쓰기가 막힐 수 있음 → 에러 메시지로 안내.
- **자동 재시도 금지**: 응답을 못 받았다고 `notes.create`를 다시 보내면 중복 저장될 수 있음 (요청 ID는 멱등 키가 아님). 재시도하기 전에 `notes.validate`로 중복부터 확인.
- **에러 판별**은 `error.message` 문자열 말고 `error.code` 또는 `error.data.type`으로.
- **필드는 HTML**이라 사용자가 선택한 텍스트는 escape해서 넣어야 함.
