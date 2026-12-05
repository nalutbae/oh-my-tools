# oh-my-tool

자주 쓰는 텍스트·이미지·날짜 도구를 한 곳에 모은 웹 앱입니다. 모든 처리는 브라우저 안에서 이루어지며 입력한 내용은 서버로 전송되지 않습니다.

| 도구 | 설명 |
| --- | --- |
| 경어체 변환 | 반말·평문을 높임말로 (단순변환 / 해요체 / 합쇼체) |
| 평서문 변환 | 존댓말을 평어체(~다/~는다)로 |
| 러시아 대변인 브리핑 | 단어 치환 + 경어체로 브리핑 문체 흉내 |
| 글자수 체크 | 글자·공백 제외·UTF-8 바이트·줄·단어 수 |
| 정규식 치환 | 패턴 매칭·치환과 변경 비교 |
| 텍스트 비교 | 두 텍스트의 차이를 줄·단어·글자 단위로 비교, `diff -u` 형식 복사 |
| 인코딩 / 디코딩 | URL, Base64, HTML Entity, HEX, Binary, MD5 등 (UTF-8 기준) |
| 이미지 리사이즈 | 프리셋·직접 입력 크기, PNG/JPG/WebP 변환 |
| 날짜 변환 | 양력·음력(윤달 포함)·페르시아력 상호 변환 |
| Modbus 해석 | RTU·ASCII(RS-485/232)·TCP 패킷 구간별 해석, 형식 상호 변환, 요청 생성, 값(32/64비트·바이트 순서) 변환, CRC/LRC, 통신 시간 계산 |

## 개발

```bash
npm install
npm run dev     # http://localhost:3000
npm test        # 단위 테스트 (vitest)
npm run lint
npm run build
```

## 구조

- `src/app/tools/<도구>/` — 도구별 페이지
- `src/lib/` — 변환 로직 (UI와 분리되어 있어 테스트·재사용 가능)
  - `hangul.ts` — 한글 음절 분해·조합, 용언 활용(불규칙 포함)
  - `honorific.ts` / `plain.ts` — Garu 형태소 분석 기반 경어체·평서문 변환
  - `honorific-simple.ts` / `declarative-simple.ts` — 형태소 분석 없는 규칙 기반 변환
  - `garu.ts` — Garu 형태소 분석기 공용 로더
  - `diff.ts` — Myers diff (토큰 배열 편집 스크립트)
  - `text-compare.ts` — 텍스트 비교 도구용 줄/단어/글자 비교, unified diff
- `src/components/converter/` — 변환 도구 공용 UI (입출력 패널, 규칙 편집기)

한국어 형태소 분석에는 [garu-ko](https://www.npmjs.com/package/garu-ko)를 사용합니다.
