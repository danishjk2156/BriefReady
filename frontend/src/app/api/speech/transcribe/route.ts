import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audio = formData.get('audio');
    const language = String(
      formData.get('languageCode') ?? formData.get('language') ?? 'en-US'
    );

    if (!audio || !(audio instanceof Blob)) {
      return NextResponse.json({ error: 'Audio recording is required.' }, { status: 400 });
    }

    if (audio.size === 0) {
      return NextResponse.json({ error: 'Recorded audio was empty. Please speak clearly and try again.' }, { status: 400 });
    }

    // Fallback stub for browsers without native Web Speech API when no external STT provider is wired.
    return NextResponse.json({
      transcript: `[Voice snippet received (${Math.max(1, Math.round(audio.size / 1024))} KB, ${language}) — configure a speech-to-text provider on the backend for server-side transcription, or use Chrome/Edge for live Web Speech API dictation.]`,
    });
  } catch {
    return NextResponse.json({ error: 'Failed to process audio upload.' }, { status: 400 });
  }
}
