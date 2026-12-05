'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient } from '@/lib/apiClient'

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionInstance {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance

interface UseSpeechToTextOptions {
  languageCode: string
  maxDurationSec?: number
  onTranscript: (text: string, isFinal: boolean) => void
  onError?: (message: string) => void
}

export function useSpeechToText({
  languageCode,
  maxDurationSec = 60,
  onTranscript,
  onError,
}: UseSpeechToTextOptions) {
  const [isRecording, setIsRecording] = useState(false)
  const [isTranscribingFallback, setIsTranscribingFallback] = useState(false)
  const [interimText, setInterimText] = useState('')
  const [elapsedSec, setElapsedSec] = useState(0)

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const audioChunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const stopRecording = useCallback(() => {
    stopTimer()
    setIsRecording(false)
    setInterimText('')

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Ignore already stopped
      }
      recognitionRef.current = null
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {
        // Ignore already stopped
      }
    }
  }, [stopTimer])

  useEffect(() => {
    return () => {
      stopRecording()
    }
  }, [stopRecording])

  const startRecording = useCallback(async () => {
    if (isRecording) {
      stopRecording()
      return
    }

    setElapsedSec(0)
    setInterimText('')

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor
      webkitSpeechRecognition?: SpeechRecognitionCtor
    }
    const SpeechRecognition = win.SpeechRecognition || win.webkitSpeechRecognition

    const startElapsedTimer = () => {
      stopTimer()
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1
          if (next >= maxDurationSec) {
            stopRecording()
          }
          return next
        })
      }, 1000)
    }

    if (SpeechRecognition) {
      const recognition = new SpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = languageCode

      recognition.onresult = (event) => {
        let finalChunk = ''
        let interimChunk = ''
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i]
          const transcript = result[0]?.transcript ?? ''
          if (result.isFinal) {
            finalChunk += transcript
          } else {
            interimChunk += transcript
          }
        }
        if (interimChunk) {
          setInterimText(interimChunk)
          onTranscript(interimChunk, false)
        }
        if (finalChunk.trim()) {
          setInterimText('')
          onTranscript(finalChunk.trim(), true)
        }
      }

      recognition.onerror = (event) => {
        onError?.(`Voice input error: ${event.error}`)
        stopRecording()
      }

      recognition.onend = () => {
        stopTimer()
        setIsRecording(false)
        setInterimText('')
      }

      recognitionRef.current = recognition
      setIsRecording(true)
      startElapsedTimer()
      recognition.start()
      return
    }

    const fallbackEnabled = process.env.NEXT_PUBLIC_ENABLE_VOICE_FALLBACK !== 'false'
    if (!fallbackEnabled || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onError?.('Speech recognition is not supported in this browser.')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      audioChunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' })
        if (blob.size === 0) return

        setIsTranscribingFallback(true)
        try {
          const res = await apiClient.transcribeSpeech(blob, languageCode)
          if (res.transcript.trim()) {
            onTranscript(res.transcript.trim(), true)
          }
        } catch (err) {
          onError?.(
            err instanceof Error
              ? err.message
              : 'Fallback transcription endpoint (/api/speech/transcribe) is unavailable.'
          )
        } finally {
          setIsTranscribingFallback(false)
        }
      }

      mediaRecorderRef.current = recorder
      setIsRecording(true)
      startElapsedTimer()
      recorder.start()
    } catch {
      onError?.('Microphone permission denied or unavailable.')
    }
  }, [isRecording, languageCode, maxDurationSec, onError, onTranscript, stopRecording, stopTimer])

  return {
    isRecording,
    isTranscribingFallback,
    interimText,
    elapsedSec,
    maxDurationSec,
    startRecording,
    stopRecording,
  }
}
