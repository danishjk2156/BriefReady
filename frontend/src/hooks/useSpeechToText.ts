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
  chunkDurationSec?: number;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (message: string) => void;
}

export function useSpeechToText({
  languageCode,
  maxDurationSec = 60,
  chunkDurationSec = 50,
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
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const wantContinuousRef = useRef(false);
  const segmentSecRef = useRef(0);

  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.isSecureContext) {
      setMode('unsupported');
      return;
    }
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

  const stopMediaStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopRecording = useCallback(() => {
    wantContinuousRef.current = false;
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
    } else {
      stopMediaStream();
    }
  }, [clearTimer, stopMediaStream]);

  const startRecorderSegment = useCallback(
    (stream: MediaStream) => {
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      segmentSecRef.current = 0;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        const shouldContinue = wantContinuousRef.current;
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });

        if (shouldContinue && stream.active) {
          startRecorderSegment(stream);
        } else {
          stopMediaStream();
        }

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
    },
    [languageCode, stopMediaStream]
  );

  const startRecording = useCallback(async () => {
    if (isRecording) return;

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      onErrorRef.current?.('Voice input requires a secure HTTPS (or localhost) connection.');
      return;
    }

    if (mode === 'unsupported') {
      onErrorRef.current?.(
        'Voice input is not supported in this mobile browser. Please type or paste your message.'
      );
      return;
    }

    setElapsedSec(0);
    setInterimText('');
    segmentSecRef.current = 0;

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
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            onErrorRef.current?.(
              'Microphone permission was denied. Enable microphone access in your browser settings.'
            );
          } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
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
      } catch {
        onErrorRef.current?.('Unable to start speech recognition. Check microphone permissions.');
      }
      return;
    }

    // MediaRecorder chunked fallback (>60s supported via seamless 50s segment rotation)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      wantContinuousRef.current = true;
      startRecorderSegment(stream);
      setIsRecording(true);

      clearTimer();
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
        segmentSecRef.current += 1;
        if (
          segmentSecRef.current >= chunkDurationSec &&
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state === 'recording'
        ) {
          segmentSecRef.current = 0;
          mediaRecorderRef.current.stop();
        }
      }, 1000);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        onErrorRef.current?.(
          'Microphone permission denied. Allow microphone access in browser settings and try again.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        onErrorRef.current?.('No microphone was detected on this device.');
      } else {
        onErrorRef.current?.('Could not access microphone. Please check device permissions.');
      }
    }
  }, [
    chunkDurationSec,
    clearTimer,
    isRecording,
    languageCode,
    maxDurationSec,
    mode,
    startRecorderSegment,
    stopRecording,
  ]);

  useEffect(() => {
    return () => {
      wantContinuousRef.current = false;
      clearTimer();
      recognitionRef.current?.stop();
      stopMediaStream();
    };
  }, [clearTimer, stopMediaStream]);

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
