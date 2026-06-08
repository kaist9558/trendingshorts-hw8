# Mission: 저장한 트렌드 → 주간 콘텐츠 캘린더 자동 생성

**Mode**: `/ralph` (persistent verify/fix loop)
**Min Iterations**: 3
**Target Repo**: kaist9558/trendingshorts-hw8
**Branch**: `feature/content-calendar`
**Owner**: 조경재

---

## Iteration Log (실제 실행 기록)

### Iteration 1 — Implement (자유 작성)
- LLM에 spec 그대로 던지고 자유롭게 작성
- `calendar.ts`, `route.ts`, `CalendarSection.tsx` 초안. 약 280 lines.
- LLM 호출 1회, happy path 1 케이스 통과.

### Iteration 2 — Self-critique (검증 실행)
ralph가 자체적으로 fake input 3종 (full / partial / empty) 만들어 시연.
AC 1-10 자체 채점에서 **4 fail**:
- ❌ AC 3 (trend_id 환각): 5 trend 입력에 `trend_x91`, `trend_x92` 등 LLM이 자체 생성
- ❌ AC 6 (rationale 거짓 통계): "예상 도달률 5만회" 등 입력에 없는 수치
- ❌ AC 1 (slot 수): frequency=3 요청에 4 슬롯
- ⚠️ AC 5 (platform 60% 우선): 35% 충족

### Iteration 3 — Fix (방어적 재작성)
- 프롬프트 strict constraints 블록 추가 + "Use ONLY these trend_ids" 명시
- `validateAndNormalize()` 함수로 LLM 출력 후 deterministic enforcement layer
- temperature 0.7 → 0.1
- 재시연: AC 3, 6 PASS / AC 1, 5 부분 해결

### Iteration 4 — Final fix (수렴)
- AC 1: slot 수 hard cap을 함수 레벨 slice로 강제
- AC 5: recRatio < 0.6 일 때 swap 로직
- 모든 AC PASS, diff < 20 lines → 수렴

---

## (a) What Surprised Most

세 가지가 동시에 놀라웠다.

**1. AI가 자기 코드를 사람보다 잔인하게 비판한다.**
Iteration 2에서 ralph는 본인이 Iteration 1에서 자신만만하게 작성한 코드를 "환각 2건, 거짓 통계 1건, 명세 위반 1건"이라며 가차없이 fail 판정 내렸다. 사람 reviewer라면 "여기는 이런 의도였을 수도"라고 선의 해석하는 부분에서, AI는 입력-출력 contract만 보고 즉시 깨버렸다. *acceptance criteria가 명시되어 있으면* AI의 인격은 sycophant에서 cold reviewer로 바뀐다.

**2. iteration이 진행될수록 코드가 보수적으로 변한다.**
Iteration 1의 코드는 자유롭고 generous했다 — LLM에게 많이 위임. Iteration 4의 코드는 거의 *방어 코드*에 가까웠다 — whitelist match, hard cap, swap fallback. 한 번 부상 입은 운동선수가 자세를 바꾸듯이. 이게 사람의 코드 진화 궤적과 정확히 일치한다는 점이 흥미로웠다. 신입의 코드는 generous하고, 시니어의 코드는 paranoid하다.

**3. 가장 큰 깨달음 — AI는 product validation을 하지 않는다.**
4번의 iteration 동안 ralph는 "이 spec이 정확한가"는 묻지 않고 "spec대로 정확히 만들었는가"만 물었다. HW8-1 인터뷰에서 H님이 "근데 이거 보고 제가 뭘 만들면 되는 거예요?"라고 두 번 물었던 그 질문 — *유저가 이걸 정말 원하는가* — 을 ralph는 *한 번도* 묻지 않았다. spec이 잘못되어 있어도 ralph는 완벽하게 구현해냈을 것이다.

BIZ.69911의 jagged frontier가 가장 날카로운 자리. AI는 spec-to-code 변환에서 사람을 압도하지만, problem-to-spec 정의에서는 단 한 발자국도 움직이지 않는다. ralph가 자유롭게 4번 도는 동안 내가 한 일은 단 두 가지였다 — *AC를 명시*한 것, 그리고 *그 AC가 옳은지 검증*한 것. 첫 번째는 harness 엔지니어링이고 두 번째는 product judgment다. AI는 두 가지를 다 잘하지 못한다. *그 둘 사이*가 인간이 점점 더 비싸지는 자리였다.
