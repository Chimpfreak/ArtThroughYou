'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { captureVideoFrameToSquare, cropPhotoFileToSquare } from '@/lib/image-utils';

type VisitorPhotoPickerProps = {
  photo: string;
  visitorName: string;
  variant: 'journey' | 'portrait';
  disabled?: boolean;
  onChange: (dataUrl: string) => void;
  onRemove: () => void;
};

export function VisitorPhotoPicker({
  photo,
  visitorName,
  variant,
  disabled = false,
  onChange,
  onRemove
}: VisitorPhotoPickerProps) {
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setCameraOpen(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const openCamera = async () => {
    setError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Camera access isn’t available in this browser. Upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.requestAnimationFrame(() => {
        if (videoRef.current && streamRef.current) {
          videoRef.current.srcObject = streamRef.current;
          void videoRef.current.play().then(() => setCameraReady(true)).catch(() => setCameraReady(true));
        }
      });
    } catch {
      setError('Camera permission was denied or no camera was found. You can upload a photo instead.');
      stopCamera();
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = captureVideoFrameToSquare(videoRef.current, 480, true);
      stopCamera();
      setError('');
      onChange(dataUrl);
    } catch {
      setError('Could not capture a photo from the camera. Please try uploading one instead.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const dataUrl = await cropPhotoFileToSquare(file, 480);
      stopCamera();
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That photo could not be read. Please try another.');
    }
  };

  const inputId = variant === 'journey' ? 'journey-visitor-photo-input' : 'portrait-visitor-photo-input';
  const cameraBtnId = variant === 'journey' ? 'journey-camera-btn' : 'portrait-camera-btn';

  return (
    <div className={`face-card face-card-${variant} ${photo ? 'has-photo' : ''}`} id={variant === 'portrait' ? 'visitor-face-card' : 'journey-face-card'}>
      <div className="face-card-head">
        <span className="face-card-eyebrow">
          {variant === 'journey' ? 'STEP INTO YOUR PICTURE · OPTIONAL' : 'YOU IN THE PICTURE · VISITOR PORTRAIT'}
        </span>
        <span className={`face-card-badge ${photo ? 'is-ready' : ''}`}>
          {photo ? '✓ FACE INCLUDED' : 'OPTIONAL'}
        </span>
      </div>

      {cameraOpen ? (
        <div className="face-camera-wrap">
          <div className="face-camera-frame">
            <video ref={videoRef} playsInline muted autoPlay className="face-camera-video" />
            <svg className="face-camera-guide" viewBox="0 0 200 200" aria-hidden="true">
              <ellipse cx="100" cy="92" rx="46" ry="58" fill="none" stroke="rgba(248,232,190,0.85)" strokeWidth="1.5" strokeDasharray="5 5" />
            </svg>
          </div>
          <p className="face-camera-hint">Centre your face inside the guide with good lighting.</p>
          <div className="face-actions">
            <button
              type="button"
              id="face-capture-btn"
              className="primary-button"
              disabled={!cameraReady || disabled}
              onClick={captureFromCamera}
            >
              Capture my face <span>◎</span>
            </button>
            <button type="button" className="secondary-button" onClick={stopCamera}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="face-card-body">
          {photo && (
            <div className="face-preview-thumb">
              <img src={photo} alt={`${visitorName}'s reference photo`} />
            </div>
          )}

          <div className="face-card-copy">
            <h3>
              {photo
                ? variant === 'journey'
                  ? `${visitorName}, your face is ready for the final picture.`
                  : 'Your face is integrated into this artwork.'
                : variant === 'journey'
                  ? 'Put yourself in the final picture'
                  : 'See your own face in this artwork'}
            </h3>
            <p>
              {photo
                ? variant === 'journey'
                  ? 'When you finish your journey, your likeness will be painted directly into the final artwork of your future.'
                  : 'You can retake or upload another photo to repaint your final picture, or switch back to an artwork without your photo.'
                : 'Take a quick selfie or upload a clear front-facing photo to place yourself right inside the final painted picture of your future.'}
            </p>

            <div className="face-actions">
              <button
                type="button"
                id={cameraBtnId}
                className="secondary-button face-action-btn"
                disabled={disabled}
                onClick={() => void openCamera()}
              >
                {photo ? 'Retake with camera' : 'Take a photo'}
              </button>

              <label className={`face-upload-btn ${disabled ? 'is-disabled' : ''}`} htmlFor={inputId}>
                {photo ? 'Upload another photo' : 'Upload a photo'}
                <input
                  id={inputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  disabled={disabled}
                  onChange={e => void handleFileChange(e)}
                />
              </label>

              {photo && (
                <button
                  type="button"
                  id={variant === 'portrait' ? 'portrait-remove-photo-btn' : 'journey-remove-photo-btn'}
                  className="inline-link face-remove-link"
                  disabled={disabled}
                  onClick={onRemove}
                >
                  {variant === 'portrait' ? 'Paint without my photo' : 'Remove photo'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && <p className="face-card-error" role="alert">{error}</p>}

      <p className="face-card-privacy">
        Used only to paint your final picture. Your raw photo stays in memory and is never saved to a database.
      </p>
    </div>
  );
}
