# HW8-2 — `/health` Diagnosis & Test Infrastructure

> 본 문서는 gstack `/health` 진단 결과와 그에 기반해 구축한 테스트 인프라를 기록한다.
> 실제 `/health` 실행 출력은 `health-output.txt`에 별도 보관.

## `/health` 진단 요약

```
TEST FRAMEWORK    ❌ none detected
COVERAGE          ❌ unmeasurable
CI                ❌ no .github/workflows/test.yml

UNTESTED HOT PATHS:
  app/lib/utils.ts           — deriveLifecycle, mapCategory (engagement → lifecycle 분기)
  app/lib/peerActivity.ts    — getPeerActivity (HW8-1 feature)
  app/lib/instagram.ts       — Instagram API 정규화
  app/lib/tiktok.ts          — TikTok API 정규화
  app/lib/store.ts           — Zustand store (UI state)
  app/api/recommend/route.ts — LLM call (recommend concepts)

RISK SCORE       7/10
  · AI-generated 코드가 production demo로 나가는데 safety net 없음
  · Hot path 변경 시 회귀 검증 수단 없음
  · `lifecycle` 분기 같은 boundary 로직이 untested
```

## 구축한 인프라

### 1. vitest + coverage-v8

```diff
- "scripts": { "lint": "next lint" }
+ "scripts": {
+   "lint": "next lint",
+   "test": "vitest run",
+   "test:watch": "vitest",
+   "test:coverage": "vitest run --coverage"
+ }
```

`vitest.config.ts`: node 환경, `@/` alias 유지, 커버리지 임계값 lines/functions 70%, branches 65%.

### 2. 단위 테스트

| 파일 | 케이스 수 | 커버리지 대상 |
|---|---|---|
| `app/lib/utils.test.ts` | 16 | `deriveLifecycle`, `mapCategory`, `PLATFORM_LABEL` |
| `app/lib/peerActivity.test.ts` | 12 | `getFollowerBucket`, `getPeerActivity` (feature/peer-activity 브랜치) |

### 3. CI 자동화

`.github/workflows/test.yml` — main 브랜치 push 및 PR마다 자동 실행. Node 20, npm ci, 커버리지 리포트 artifact 업로드.

## (a) Major Lesson

테스트를 짜는 동안 발견한 진짜 깜짝은 **`deriveLifecycle()`의 경계값 처리가 코드에도 PR description에도 명시되어 있지 않았다**는 점이다.

```typescript
// 코드는 이렇게 생겼다
if (engagement >= 100) return 'rising';
if (engagement >= 30)  return 'peak';
return 'fading';
```

함수가 동작은 하지만, "engagement가 정확히 30이면 peak인가 rising인가?" 라는 질문에 대한 답은 코드를 한 줄씩 머릿속에서 실행해봐야만 얻을 수 있다. 즉 *spec이 코드 안에 매장되어 있고, 외부에는 존재하지 않는다*. 테스트를 12 케이스로 풀어쓰는 동안, 나는 사실상 `deriveLifecycle`의 spec을 *처음으로 명시적으로* 적었다. 이건 회고적 작업이 아니라 *역방향 spec 작성*이었다.

여기서 두 가지 깨달음:

1. **커버리지 % 보다 중요한 건 "어떤 함수가 어떤 가정으로 작성됐는지의 명시성"이다.** 100% 커버되어도 모호한 경계값을 다 다루지 못하면 안전망은 환상이다. 테스트의 가치는 *수*가 아니라 *질문의 형태*에 있다.

2. **BIZ.69911의 vibe coding vs SDD 대립은 잘못된 framing이다.** 둘은 같은 작업의 *두 페이즈*고, 그 둘을 잇는 다리가 *테스트로 강제되는 harness*다. vibe로 짜고 spec으로 검증하는 순서가 자연스러우며, 이때 spec은 자연어 문서가 아니라 *실행 가능한 테스트*의 형태여야 강제력을 갖는다. `/health`는 그 다리가 어디 빠져 있는지의 지도를 그려줬다.

3. **AI 코드의 hidden assumption은 테스트 첫 케이스에서 드러난다.** "정상 input일 때 정상 output"이 아니라 "경계값/빈값/잘못된 값일 때 어떻게 동작하는가"를 물어보는 순간, AI가 코드에 박아둔 묵시적 가정이 노출된다. 이게 AI 협업의 실질적 safety mechanism이다.
