import { useCallback, useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { transcribeLocally } from '../lib/voice/localAsr';

/** Whisper reads audio in 30-second windows. */
const MAX_SECONDS = 30;

function describeMicError(err: unknown): string {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'لم يُسمح باستخدام الميكروفون. فعّل إذن الميكروفون للتطبيق من إعدادات الهاتف ثم أعد المحاولة.';
  }
  if (name === 'NotFoundError') return 'لم يُعثر على ميكروفون في هذا الجهاز.';
  if (name === 'NotReadableError') return 'الميكروفون مستخدم من تطبيق آخر. أغلقه ثم أعد المحاولة.';
  return 'تعذّر تشغيل الميكروفون. يمكنك كتابة الجملة أو استخدام ميكروفون لوحة المفاتيح.';
}

/** Record first, then turn the finished recording into text on the device. */
export function useVoiceRecorder(handlers: {
  onText: (text: string) => void;
  onError: (message: string) => void;
}) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [seconds, setSeconds] = useState(0);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const recorderRef = useRef<MediaRecorder | null>(null);
  /** Changes on every start/cancel so late results of an old session are ignored. */
  const sessionRef = useRef(0);

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  const cancel = useCallback(() => {
    sessionRef.current += 1;
    stop();
    setStatus('idle');
  }, [stop]);

  const start = useCallback(async () => {
    const session = ++sessionRef.current;
    const isCurrent = () => sessionRef.current === session;
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone API unavailable');
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true },
      });
    } catch (err) {
      if (isCurrent()) handlersRef.current.onError(describeMicError(err));
      return;
    }
    const release = () => stream.getTracks().forEach((track) => track.stop());
    if (!isCurrent()) {
      release();
      return;
    }

    try {
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        release();
        if (!isCurrent()) return;
        setStatus('transcribing');
        try {
          const text = await transcribeLocally(new Blob(chunks, { type: recorder.mimeType }), getLang());
          if (!isCurrent()) return;
          if (text) handlersRef.current.onText(text);
          else handlersRef.current.onError('لم يُسمع كلام واضح. قرّب الهاتف وأعد التسجيل.');
        } catch (err) {
          console.error('Transcription failed:', err);
          if (isCurrent()) {
            handlersRef.current.onError('تعذّر تحويل الصوت إلى نص. أعد المحاولة أو اكتب الجملة.');
          }
        } finally {
          if (isCurrent()) setStatus('idle');
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setStatus('recording');
    } catch (err) {
      release();
      handlersRef.current.onError(describeMicError(err));
    }
  }, []);

  useEffect(() => {
    if (status !== 'recording') return;
    const startedAt = Date.now();
    const timerId = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(Math.min(elapsed, MAX_SECONDS));
      if (elapsed >= MAX_SECONDS) stop();
    }, 250);
    return () => window.clearInterval(timerId);
  }, [status, stop]);

  useEffect(() => cancel, [cancel]);

  return { status, seconds, start, stop, cancel };
}
