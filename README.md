# Glance

『프로그래머의 뇌』(펠리너 헤르만스)의 장기 기억(LTM) 개념을 바탕으로 합니다. 코드를 읽다 막히는 원인 중 하나는 필요한 지식이 LTM에 없어 청크에 어려움이 생기거나 문법을 찾게 되어 작업 중단이 생기는 경우라고 보았고. Glance는 모르는 문법, 단순 표식, 복합표식을 카드로 만들어 반복 학습할 수 있게 합니다.

## 사용 화면
![Glance 사용 화면](docs/demo1.png)

![Glance 사용 화면](docs/demo3.png)

![Glance 사용 화면](docs/demo4.png)

![Glance 사용 화면](docs/demo5.png)

## 시작하기

### 요구 사항

<!-- TODO: 실제 구현에 맞게 수정 -->
- Chrome
- [Anki](https://apps.ankiweb.net/) 데스크톱 + [AnkiConnect](https://ankiweb.net/shared/info/2055492159) 애드온
- 표식 추출에 쓰는 AI API 키

### 설치

```bash
git clone https://github.com/junyoung4949/Glance.git
```

1. `chrome://extensions` 접속 → 개발자 모드 켜기
2. "압축해제된 확장 프로그램을 로드합니다" → 클론한 폴더 선택
3. 확장 설정에서 API 키 입력, Anki 실행 상태 확인

## 참고

- 펠리너 헤르만스, 『프로그래머의 뇌』