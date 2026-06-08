'use client';

import { useState, useEffect } from 'react';
import type {
  CalendarInput,
  ContentCalendar,
  SavedTrend,
  NicheAnalysis,
  UploadGoal,
  DayOfWeek,
} from '@/lib/calendar';

interface Props {
  saved_trends: SavedTrend[];
  niche_analysis: NicheAnalysis;
  upload_goal: UploadGoal;
  week_of: string;
}

const DAY_LABEL: Record<DayOfWeek, string> = {
  월: '월', 화: '화', 수: '수', 목: '목', 금: '금', 토: '토', 일: '일',
};

const PLATFORM_COLOR: Record<string, string> = {
  youtube: '#FF4466',
  tiktok: '#69C9D0',
  instagram: '#FF6699',
};

export default function CalendarSection(props: Props) {
  const [calendar, setCalendar] = useState<ContentCalendar | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCalendar = async () => {
    setLoading(true);
    setError(null);
    try {
      const input: CalendarInput = {
        saved_trends: props.saved_trends,
        niche_analysis: props.niche_analysis,
        upload_goal: props.upload_goal,
        week_of: props.week_of,
      };
      const res = await fetch('/api/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ContentCalendar = await res.json();
      setCalendar(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown');
    } finally {
      setLoading(false);
    }
  };

  // Empty state — no saved trends
  if (props.saved_trends.length === 0) {
    return (
      <div className="px-6 py-5 rounded-2xl"
        style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="font-mono text-[10px] tracking-widest text-text-faint uppercase mb-2">
          이번 주 캘린더
        </div>
        <div className="text-[13px] text-text-dim leading-relaxed">
          저장한 트렌드가 없어요.
          <br />
          트렌드 카드에서 저장 버튼을 눌러보세요. 저장한 트렌드로 이번 주 콘텐츠 캘린더를 만들어드려요.
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 py-5 rounded-2xl"
      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,255,87,0.15)' }}>
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-mono text-[10px] tracking-widest text-accent-lime uppercase mb-1">
            이번 주 콘텐츠 캘린더
          </div>
          <div className="text-[11px] text-text-faint">
            저장한 트렌드 {props.saved_trends.length}개로 주{props.upload_goal.frequency_per_week}회 일정 생성
          </div>
        </div>
        {!calendar && !loading && (
          <button
            onClick={fetchCalendar}
            className="text-[11px] font-mono uppercase tracking-wider px-3 py-1.5 rounded-md"
            style={{ background: 'rgba(200,255,87,0.12)', color: 'var(--accent-lime)' }}
          >
            생성
          </button>
        )}
      </div>

      {loading && (
        <div className="text-[12px] text-text-dim font-mono">
          캘린더를 만들고 있어요...
        </div>
      )}

      {error && (
        <div className="text-[12px] text-red-400">
          오류: {error}
        </div>
      )}

      {calendar && calendar.slots.length === 0 && (
        <div className="text-[12px] text-text-dim">
          업로드 목표일에 맞는 슬롯을 만들지 못했어요. 트렌드를 더 저장해보세요.
        </div>
      )}

      {calendar && calendar.slots.length > 0 && (
        <div className="flex flex-col gap-2.5">
          {calendar.slots.map((slot, i) => (
            <div key={i} className="flex gap-3 p-3 rounded-lg"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="font-display text-[20px] min-w-[28px] text-center leading-none text-accent-lime">
                {DAY_LABEL[slot.day]}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[12px] font-semibold leading-snug mb-1 truncate">
                  {slot.trend_title}
                </div>
                <div className="flex items-center gap-2 font-mono text-[9px] text-text-faint mb-1.5">
                  <span style={{ color: PLATFORM_COLOR[slot.platform] }}>
                    {slot.platform.toUpperCase()}
                  </span>
                  <span>·</span>
                  <span>{slot.content_format === 'script' ? '대본' : '콘티'}</span>
                  <span>·</span>
                  <span>{slot.date}</span>
                </div>
                <div className="text-[10px] text-text-dim leading-snug">
                  {slot.rationale}
                </div>
              </div>
            </div>
          ))}

          {calendar.unused_trends.length > 0 && (
            <div className="text-[10px] text-text-faint font-mono mt-1">
              다음 주 후보: {calendar.unused_trends.length}개
            </div>
          )}
        </div>
      )}
    </div>
  );
}
