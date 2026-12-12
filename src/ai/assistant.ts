// AI 보조: 이론 엔진이 계산한 결과만을 근거로 설명하도록 Claude에 전달한다.
// 화성 판단(로마 숫자, 기능, 추천 후보)은 모두 엔진이 만들고, 모델은 그 사실을 풀어 설명·선별만 한다.
import Anthropic from '@anthropic-ai/sdk';
import { type Project, sortedChords, toChord, projectKey } from '../model/project';
import { analyzeProgression } from '../core/analysis/progression';
import { suggestNext, PURPOSE_KO } from '../core/progression/suggest';
import { chordSymbol } from '../core/harmony/chord';
import { keyName } from '../core/theory/key';
import { CATEGORY_KO, FN_KO } from '../core/harmony/roman';

/** 엔진 계산 결과를 사람이 읽을 수 있는 사실 목록으로 만든다(키 없이도 화면에 그대로 쓴다). */
export function engineFacts(p: Project) {
  const k = projectKey(p);
  const evs = sortedChords(p);
  const chords = evs.map((e) => toChord(e.chord));
  if (!chords.length) return { text: '진행이 비어 있습니다.', suggestions: [] as ReturnType<typeof suggestNext> };
  const a = analyzeProgression(chords, { key: k, durations: evs.map((e) => e.dur) });
  const sug = suggestNext(k, chords[chords.length - 1], chords[chords.length - 2]);
  const lines: string[] = [];
  lines.push(`조: ${keyName(k)} (사용자 지정). 엔진의 조성 후보: ${a.keyCandidates.slice(0, 3).map((c) => `${keyName(c.key)} ${c.score.toFixed(2)}`).join(', ')}${a.keyAmbiguous ? ' — 모호함' : ''}`);
  lines.push(`BPM ${p.bpm}, 박자 ${p.timeSig.join('/')}, 장르 "${p.genre || '미지정'}", 분위기 "${p.mood || '미지정'}"`);
  a.chords.forEach((c, i) => {
    lines.push(`${i + 1}. ${c.symbol} (${evs[i].dur}박, 구성음 ${c.tones.join(' ')}) 해석: ${c.interpretations.map((x) => `${x.roman}[${CATEGORY_KO[x.category]}, 기능 ${x.functions.map((f) => FN_KO[f]).join('/') || '불확실'}, 확실성 ${x.confidence}; 근거: ${x.reasons.join(' ')}]`).join(' | ')}`);
  });
  lines.push(`종지: ${a.cadences.map((c) => `${c.at + 1}→${c.at + 2} ${c.ko}(${c.confidence}): ${c.detail}`).join(' / ') || '없음'}`);
  lines.push(`기법: ${a.techniques.map((t) => `${t.ko} ×${t.count}`).join(', ') || '다이아토닉만'}`);
  lines.push(`요약: ${a.summary.join(' ')}`);
  lines.push(`다음 화음 후보(엔진 계산, 마지막 화음 ${chordSymbol(chords[chords.length - 1])} 기준):`);
  sug.slice(0, 24).forEach((s) => lines.push(`- ${s.symbol} = ${s.roman} [${PURPOSE_KO[s.purpose]}; 기능 ${s.functions.map((f) => FN_KO[f]).join('/') || '-'}; 성격: ${s.character}; 근거: ${s.reasons.join(' ')}; 대안: ${s.alternatives.join(', ') || '-'}]`));
  return { text: lines.join('\n'), suggestions: sug };
}

const SYSTEM = `당신은 작곡 학습 앱 Chord Atelier의 화성학 보조다. 사용자는 J-POP·애니송·게임 음악을 작곡하려는 학습자다. 한국어로 답한다.

규칙:
- 화성 사실(로마 숫자, 기능, 해석 범주, 구성음, 종지, 다음 화음 후보)은 <engine> 안에 있는 이론 엔진의 계산 결과만 사용한다. 엔진에 없는 로마 숫자나 해석을 새로 만들어 단정하지 않는다.
- 엔진 결과에 없는 내용을 말해야 하면 "엔진이 계산하지 않은 일반론"이라고 밝힌다.
- 특정 실제 곡이 이 진행을 쓴다고 주장하지 않는다. 장르 경향은 통계가 아니라 일반적 경향이라고 말한다.
- 화음을 추천할 때는 반드시 엔진 후보 목록에서 고르고, 각 추천마다 코드, 로마 숫자, 기능, 이유, 소리의 성격, 대안을 적는다.
- 확실성이 low/medium인 해석은 그 사실을 함께 전한다.`;

export async function askAssistant(opts: { apiKey: string; model: string; project: Project; question: string; history: { role: 'user' | 'assistant'; content: string }[]; onText: (t: string) => void; signal?: AbortSignal }) {
  // 사용자가 직접 입력한 키로 브라우저에서 직접 호출한다(키는 이 기기에만 저장).
  const client = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true });
  const facts = engineFacts(opts.project).text;
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...opts.history.map((h) => ({ role: h.role, content: h.content })),
    { role: 'user', content: `<engine>\n${facts}\n</engine>\n\n질문: ${opts.question}` },
  ];
  const stream = client.beta.messages.stream({
    model: opts.model,
    max_tokens: 16000,
    system: SYSTEM,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages,
  }, { signal: opts.signal });
  stream.on('text', (t) => opts.onText(t));
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') return { refused: true, text: '' };
  const text = final.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { refused: false, text, truncated: final.stop_reason === 'max_tokens' };
}

export function errorMessage(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'API 키가 올바르지 않습니다. 설정에서 확인하세요.';
  if (e instanceof Anthropic.PermissionDeniedError) return '이 키로는 선택한 모델을 쓸 권한이 없습니다.';
  if (e instanceof Anthropic.RateLimitError) return '요청 한도에 걸렸습니다. 잠시 후 다시 시도하세요.';
  if (e instanceof Anthropic.BadRequestError) return '요청 오류: ' + e.message;
  if (e instanceof Anthropic.APIConnectionError) return '네트워크 연결에 실패했습니다.';
  if (e instanceof Anthropic.APIError) return `API 오류 ${e.status}: ${e.message}`;
  return (e as Error)?.message ?? String(e);
}
