'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/apiClient';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export interface UseSpeechToTextOptions {
  languageCode: string;
  maxDurationSec?: number;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
}

export function useSpeechToText({
  languageCode,
  maxDurationSec = 60,
  onTranscript,
  onError,
}: UseSpeechToTextOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [interimText, setInterimText] = useState('');
  const [mode, setMode] = useState<'native' | 'fallback' | 'unsupported'>('native');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hasNative = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasFallback =
      process.env.NEXT_PUBLIC_ENABLE_VOICE_FALLBACK !== 'false' &&
      typeof MediaRecorder !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia);

    if (hasNative) setMode('native');
    else if (hasFallback) setMode('fallback');
    else setMode('unsupported');
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    clearTimer();
    setIsRecording(false);
    setInterimText('');

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // already stopped
      }
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  }, [clearTimer]);

  const startRecording = useCallback(async () => {
    if (isRecording) return;

    if (mode === 'unsupported') {
      onErrorRef.current?.('Voice input is not supported in this browser.');
      return;
    }

    setElapsedSec(0);
    setInterimText('');

    const startCountdown = () => {
      clearTimer();
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          const next = prev + 1;
          if (next >= maxDurationSec) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    };

    if (mode === 'native') {
      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) return;

      try {
        const recognition = new Ctor();
        recognition.lang = languageCode;
        recognition.continuous = true;
        recognition.interimResults = true;

        recognition.onresult = (event) => {
          let interim = '';
          let finalChunk = '';
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            const transcript = result[0]?.transcript ?? '';
            if (result.isFinal) {
              finalChunk += transcript;
            } else {
              interim += transcript;
            }
          }
          setInterimText(interim);
          if (interim) onTranscriptRef.current(interim, false);
          if (finalChunk.trim()) {
            onTranscriptRef.current(finalChunk.trim(), true);
          }
        };

        recognition.onerror = (event) => {
          if (event.error !== 'no-speech' && event.error !== 'aborted') {
            onErrorRef.current?.(`Microphone error: ${event.error}`);
          }
          stopRecording();
        };

        recognition.onend = () => {
          clearTimer();
          setIsRecording(false);
          setInterimText('');
        };

        recognitionRef.current = recognition;
        recognition.start();
        setIsRecording(true);
        startCountdown();
      } catch {
        onErrorRef.current?.('Unable to start speech recognition. Check microphone permissions.');
      }
      return;
    }

    // MediaRecorder fallback
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size === 0) return;

        setIsTranscribing(true);
        try {
          const result = await apiClient.transcribeAudio(blob, languageCode);
          if (result.transcript) {
            onTranscriptRef.current(result.transcript, true);
          }
        } catch (err) {
          onErrorRef.current?.(
            err instanceof Error ? err.message : 'Audio transcription failed.'
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      startCountdown();
    } catch {
      onErrorRef.current?.('Microphone permission was denied or no microphone was found.');
    }
  }, [clearTimer, isRecording, languageCode, maxDurationSec, mode, stopRecording]);

  useEffect(() => {
    return () => {
      clearTimer();
      recognitionRef.current?.stop();
    };
  }, [clearTimer]);

  return {
    isRecording,
    isTranscribing,
    elapsedSec,
    maxDurationSec,
    interimText,
    mode,
    startRecording,
    stopRecording,
  };
}
