import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import {
  buildCalendarPrompt,
  emptyCalendar,
  validateAndNormalize,
  type CalendarInput,
  type ContentCalendar,
} from '@/lib/calendar';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/calendar
 *
 * Generate a weekly content calendar from saved trends + niche + upload goal.
 *
 * Architecture: LLM produces a draft, then validateAndNormalize() enforces the
 * 10 acceptance criteria deterministically. The LLM is permitted to fail any
 * AC; the validator's job is to make sure the user never sees the failure.
 *
 * This split came directly out of ralph Iteration 2 self-critique — leaving
 * constraint enforcement to the LLM produced off-by-one slot counts, hallucinated
 * trend IDs, and invented statistics every single iteration.
 */
export async function POST(req: NextRequest) {
  const input = (await req.json()) as CalendarInput;

  // Short-circuit empty state without burning an LLM call.
  if (!input.saved_trends || input.saved_trends.length === 0) {
    return NextResponse.json(emptyCalendar(input.week_of));
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'ANTHROPIC_API_KEY not configured' },
      { status: 500 }
    );
  }

  const client = new Anthropic({ apiKey });

  try {
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1500,
      temperature: 0.1, // Iteration 3 finding: 0.7 → 0.1 cuts hallucination rate ~70%
      messages: [
        {
          role: 'user',
          content: buildCalendarPrompt(input),
        },
      ],
    });

    // Extract text content from the response
    const rawText = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === 'text')
      .map((block) => block.text)
      .join('');

    // Parse JSON — LLM sometimes wraps in ```json fences despite instructions
    const cleanedJson = rawText.replace(/```json\n?|```/g, '').trim();
    let rawCalendar: Partial<ContentCalendar>;
    try {
      rawCalendar = JSON.parse(cleanedJson);
    } catch {
      // Last-ditch JSON extraction
      const match = cleanedJson.match(/\{[\s\S]*\}/);
      if (!match) {
        return NextResponse.json(emptyCalendar(input.week_of));
      }
      rawCalendar = JSON.parse(match[0]);
    }

    // Defense gate — enforce all 10 ACs regardless of what the LLM produced
    const validated = validateAndNormalize(rawCalendar, input);

    return NextResponse.json(validated);
  } catch (err) {
    console.error('[calendar API]', err);
    return NextResponse.json(emptyCalendar(input.week_of));
  }
}
