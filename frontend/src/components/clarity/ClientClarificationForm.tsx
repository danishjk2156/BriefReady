import { useState } from 'react'
import { Calendar, CheckCircle2, Lock, Send } from 'lucide-react'
import type {
  ClarityAnswerSubmission,
  ClarityLinkInfo,
  PrioritizedQuestion,
} from '../../types/briefready'
import { formatTimestamp } from '../../utils/readiness'

interface ClientClarificationFormProps {
  clarityLink: ClarityLinkInfo
  isSubmitting: boolean
  onSubmitAnswers: (answers: ClarityAnswerSubmission[]) => Promise<boolean>
}

export function ClientClarificationForm({
  clarityLink,
  isSubmitting,
  onSubmitAnswers,
}: ClientClarificationFormProps) {
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const q of clarityLink.pendingQuestions) {
      if (q.answerValue) initial[q.id] = q.answerValue
    }
    return initial
  })
  const [customModes, setCustomModes] = useState<Record<string, boolean>>({})
  const [validationError, setValidationError] = useState<string | null>(null)
  const [confirmChecked, setConfirmChecked] = useState(false)

  const isReadOnlyReceipt =
    clarityLink.status === 'SUBMITTED' || clarityLink.status === 'EXPIRED'

  const setAnswer = (questionId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }))
    if (validationError) setValidationError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const missing = clarityLink.pendingQuestions.filter(
      (q) => !answers[q.id] || !answers[q.id].trim()
    )
    if (missing.length > 0) {
      setValidationError(
        `Please answer all ${missing.length} remaining clarification ${
          missing.length === 1 ? 'question' : 'questions'
        } before submitting.`
      )
      return
    }

    if (!confirmChecked) {
      setValidationError('Please confirm your answers represent your approved scope preferences.')
      return
    }

    setValidationError(null)
    const payload: ClarityAnswerSubmission[] = clarityLink.pendingQuestions.map((q) => ({
      questionId: q.id,
      answer: (answers[q.id] ?? '').trim(),
    }))

    await onSubmitAnswers(payload)
  }

  if (isReadOnlyReceipt) {
    return (
      <section className="br-glass-card-glow rounded-2xl p-6 sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
            {clarityLink.status === 'SUBMITTED' ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <Lock className="h-6 w-6 text-rose-300" />
            )}
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#F5F7FF]">
              {clarityLink.status === 'SUBMITTED'
                ? 'Clarification Receipt Confirmed'
                : 'Clarity Link Expired'}
            </h2>
            <p className="mt-1 text-sm text-[#94A3C8]">
              {clarityLink.status === 'SUBMITTED'
                ? `Your responses were recorded${
                    clarityLink.submittedAt ? ` on ${formatTimestamp(clarityLink.submittedAt)}` : ''
                  }. This receipt is read-only.`
                : 'This link has expired. Ask your freelancer to generate a fresh Clarity Link.'}
            </p>
          </div>
        </div>

        {clarityLink.responses.length > 0 && (
          <div className="mt-6 space-y-3">
            <h3 className="font-mono text-xs font-semibold tracking-wider text-[#00D9FF] uppercase">
              Submitted Answers
            </h3>
            {clarityLink.responses.map((res) => (
              <div
                key={res.questionId}
                className="rounded-xl border border-[#386BFF]/25 bg-[#080B1E]/85 p-4"
              >
                <p className="text-xs font-medium text-[#94A3C8]">{res.prompt}</p>
                <p className="mt-1.5 text-sm font-semibold text-[#F5F7FF]">{res.answer}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {clarityLink.pendingQuestions.map((question, idx) => (
        <QuestionInputCard
          key={question.id}
          index={idx + 1}
          question={question}
          value={answers[question.id] ?? ''}
          isCustomMode={Boolean(customModes[question.id])}
          onToggleCustomMode={(enabled) =>
            setCustomModes((prev) => ({ ...prev, [question.id]: enabled }))
          }
          onChange={(val) => setAnswer(question.id, val)}
        />
      ))}

      <div className="br-glass-card rounded-2xl p-5">
        <label className="flex cursor-pointer items-start gap-3 text-xs leading-relaxed text-[#CBD5F5]">
          <input
            type="checkbox"
            checked={confirmChecked}
            onChange={(e) => {
              setConfirmChecked(e.target.checked)
              if (validationError) setValidationError(null)
            }}
            className="mt-0.5 h-4 w-4 rounded border-[#386BFF] bg-[#080B1E] accent-[#00D9FF]"
          />
          <span>
            I confirm these answers clarify our project scope and can be added to the BriefReady
            project brief.
          </span>
        </label>

        {validationError && (
          <p role="alert" className="mt-3 rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {validationError}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="br-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm"
        >
          <Send className="h-4 w-4" />
          {isSubmitting ? 'Submitting Confirmation…' : 'Submit Clarification Answers'}
        </button>
      </div>
    </form>
  )
}

interface QuestionInputCardProps {
  index: number
  question: PrioritizedQuestion
  value: string
  isCustomMode: boolean
  onToggleCustomMode: (enabled: boolean) => void
  onChange: (value: string) => void
}

function QuestionInputCard({
  index,
  question,
  value,
  isCustomMode,
  onToggleCustomMode,
  onChange,
}: QuestionInputCardProps) {
  const options = question.options ?? []

  return (
    <div className="br-glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-[#00D9FF]">
          QUESTION {String(index).padStart(2, '0')}
        </span>
        <span className="rounded-full border border-[#386BFF]/30 bg-[#386BFF]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#9EC0FF]">
          {question.priority}
        </span>
      </div>

      <h3 className="mt-2 text-base font-semibold text-[#F5F7FF]">{question.prompt}</h3>
      {question.reason && (
        <p className="mt-1 text-xs leading-relaxed text-[#94A3C8]">{question.reason}</p>
      )}

      <div className="mt-4 space-y-3">
        {question.inputType === 'DATE' && (
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#00D9FF]" />
            <input
              type="date"
              value={isCustomMode ? '' : value}
              disabled={isCustomMode}
              onChange={(e) => onChange(e.target.value)}
              className="br-input w-full rounded-xl py-2.5 pr-3.5 pl-10 text-sm disabled:opacity-40"
            />
          </div>
        )}

        {question.inputType === 'YES_NO' && (
          <div className="grid grid-cols-2 gap-2.5">
            {['Yes', 'No'].map((choice) => {
              const selected = !isCustomMode && value === choice
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    onToggleCustomMode(false)
                    onChange(choice)
                  }}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition-all ${
                    selected
                      ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#00D9FF] shadow-[0_0_16px_-6px_rgba(0,217,255,0.5)]'
                      : 'border-[#386BFF]/25 bg-[#080B1E]/75 text-[#CBD5F5] hover:border-[#386BFF]/50'
                  }`}
                >
                  {choice}
                </button>
              )
            })}
          </div>
        )}

        {question.inputType === 'SEGMENTED' && options.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((opt) => {
              const selected = !isCustomMode && value === opt
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onToggleCustomMode(false)
                    onChange(opt)
                  }}
                  className={`rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all ${
                    selected
                      ? 'border-[#00D9FF] bg-[#00D9FF]/15 text-[#F5F7FF]'
                      : 'border-[#386BFF]/25 bg-[#080B1E]/75 text-[#CBD5F5] hover:border-[#386BFF]/50'
                  }`}
                >
                  {opt}
                </button>
              )
            })}
          </div>
        )}

        {(question.inputType === 'TEXT' || isCustomMode) && (
          <textarea
            rows={3}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Enter your custom clarification answer…"
            className="br-input w-full rounded-xl p-3 text-sm"
          />
        )}

        {question.inputType !== 'TEXT' && (
          <button
            type="button"
            onClick={() => {
              const next = !isCustomMode
              onToggleCustomMode(next)
              if (next) onChange('')
            }}
            className="text-xs font-medium text-[#00D9FF] hover:underline"
          >
            {isCustomMode ? 'Use standard options instead' : 'Or provide a custom answer'}
          </button>
        )}
      </div>
    </div>
  )
}
