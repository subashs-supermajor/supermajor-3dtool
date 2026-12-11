/**
 * Live rear-camera background for the demo preview (devices without WebXR).
 * Real AR sessions get their camera feed from the XR compositor instead.
 */
import React, { useEffect, useRef, useState } from 'react';

export type CameraState = 'idle' | 'requesting' | 'live' | 'denied' | 'unavailable';

/** Opens the rear camera while `enabled`; always stops every track on cleanup. */
export const useCameraStream = (enabled: boolean, attempt = 0) => {
  const [state, setState] = useState<CameraState>('idle');
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (!enabled) {
      // Camera switched off ("Continue without camera"): clear any pending/denied state.
      setState('idle');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setState('unavailable');
      return;
    }
    let cancelled = false;
    let opened: MediaStream | null = null;
    setState('requesting');
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        opened = s;
        setStream(s);
        setState('live');
      })
      .catch((err: any) => {
        if (cancelled) return;
        setState(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'denied' : 'unavailable');
      });
    return () => {
      cancelled = true;
      opened?.getTracks().forEach((t) => t.stop());
      setStream(null);
    };
  }, [enabled, attempt]);

  return { state, stream };
};

/** Full-bleed video when live; a neutral room-toned backdrop otherwise. */
export const ARCameraView: React.FC<{ stream: MediaStream | null }> = ({ stream }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.srcObject = stream;
    if (stream) v.play().catch(() => {});
  }, [stream]);

  return (
    <>
      <div className="arx-ar__backdrop" aria-hidden="true" />
      {stream && <video ref={videoRef} className="arx-ar__camera" playsInline muted autoPlay aria-hidden="true" />}
      <div className="arx-ar__scrim" aria-hidden="true" />
    </>
  );
};
