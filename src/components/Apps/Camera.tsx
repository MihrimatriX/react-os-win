import React, { useRef, useState, useEffect } from "react";
import { useFS } from "../../context/FSContext";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { notify } from "../../notifications";
import { usePreferences } from "../../preferences";
import { Camera as CameraGlyph, Image, RefreshCw } from "../Common/FluentIcons";
import { userPath } from "../../osUser";
import { coverCrop } from "./imageFiles";
import "./camera.css";

const PICTURES_PATH = userPath("Pictures");
const PHOTO_WIDTH = 640;
const PHOTO_HEIGHT = 480;

/** Stand-ins for the viewfinder when there is no usable webcam. */
const SAMPLE_PHOTOS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=640&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=640&q=80",
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=640&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=640&q=80",
];
/** Ships with the app, so it also loads without a connection. */
const LOCAL_SAMPLE = `${import.meta.env.BASE_URL}wallpaper.png`;

const cameraProblem = (error: unknown): string => {
  switch (error instanceof DOMException ? error.name : "") {
    case "NotAllowedError":
      return "Tarayıcınız bu sayfaya kamera izni vermedi. Adres çubuğundan izin verip yeniden deneyin.";
    case "NotFoundError":
      return "Bu bilgisayara bağlı bir kamera bulunamadı.";
    case "NotReadableError":
      return "Kamera başka bir uygulama tarafından kullanılıyor.";
    default:
      return "Kamera başlatılamadı.";
  }
};

const photoFileName = (now: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  return `Kamera_${date}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.jpg`;
};

export const CameraApp: React.FC = () => {
  const { createUniqueFile } = useFS();
  const { volume } = useSystem();
  const { openApp } = useWindow();
  const { cameraAccess } = usePreferences();

  const videoRef = useRef<HTMLVideoElement>(null);
  const sampleRef = useRef<HTMLImageElement>(null);

  // null while the browser is still asking for permission.
  const [webcam, setWebcam] = useState<{ stream: MediaStream } | { problem: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sample, setSample] = useState(SAMPLE_PHOTOS[0]);
  /** Which picture source has something to shoot. */
  const [readySource, setReadySource] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [lastPhoto, setLastPhoto] = useState<{ fileName: string; content: string } | null>(null);

  // The webcam runs only while the window is open and access is allowed.
  useEffect(() => {
    if (!cameraAccess) return;
    let stream: MediaStream | null = null;
    let cancelled = false;

    const start = async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { width: PHOTO_WIDTH, height: PHOTO_HEIGHT },
        });
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        // Unplugged, or permission taken back in the browser.
        media.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (!cancelled) setWebcam({ problem: "Kamera bağlantısı kesildi." });
        });
        setWebcam({ stream: media });
      } catch (error) {
        if (!cancelled) setWebcam({ problem: cameraProblem(error) });
      }
    };
    void start();

    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
      setWebcam(null);
      setReadySource(null);
    };
  }, [cameraAccess, attempt]);

  const stream = webcam && "stream" in webcam ? webcam.stream : null;
  const problem = webcam && "problem" in webcam ? webcam.problem : null;

  useEffect(() => {
    if (videoRef.current) videoRef.current.srcObject = stream;
  }, [stream]);

  const canShoot = cameraAccess && readySource === (stream ? "webcam" : problem ? sample : "");

  // Synthetic shutter tick, no static asset needed.
  const playShutterSound = () => {
    if (volume === 0) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(1000, ctx.currentTime);
      gain.gain.setValueAtTime(0.25 * (volume / 100), ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
      osc.onended = () => void ctx.close();
    } catch (e) {
      console.warn("Deklanşör sesi çalınamadı", e);
    }
  };

  const handleCapture = () => {
    const source = stream ? videoRef.current : sampleRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_WIDTH;
    canvas.height = PHOTO_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!source || !ctx || !canShoot) return;

    playShutterSound();
    setFlash(true);

    const [width, height] =
      source instanceof HTMLVideoElement
        ? [source.videoWidth, source.videoHeight]
        : [source.naturalWidth, source.naturalHeight];
    const crop = coverCrop(width, height, PHOTO_WIDTH, PHOTO_HEIGHT);
    if (stream) {
      // The viewfinder is a mirror; the photo matches it.
      ctx.translate(PHOTO_WIDTH, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, PHOTO_WIDTH, PHOTO_HEIGHT);

    // JPEG: a PNG frame is several times larger and localStorage is small.
    const content = canvas.toDataURL("image/jpeg", 0.85);
    const fileName = createUniqueFile(PICTURES_PATH, photoFileName(new Date()), content);
    setLastPhoto({ fileName, content });
    notify({
      appId: "camera",
      appName: "Kamera",
      title: "Fotoğraf kaydedildi",
      body: `${fileName}, Resimler klasöründe.`,
    });
  };

  const showLastPhoto = () => {
    if (!lastPhoto) return;
    openApp("imageviewer", { ...lastPhoto, filePath: PICTURES_PATH });
  };

  const nextSample = () =>
    setSample((prev) => SAMPLE_PHOTOS[(SAMPLE_PHOTOS.indexOf(prev) + 1) % SAMPLE_PHOTOS.length]);

  return (
    <div className="camera-container">
      <div
        className={`camera-flash-overlay ${flash ? "flash" : ""}`}
        onAnimationEnd={() => setFlash(false)}
      />

      <div className="camera-viewfinder">
        {!cameraAccess ? (
          <div className="camera-message">
            <CameraGlyph size={40} />
            <strong>Kamera erişimi kapalı</strong>
            <p>Fotoğraf çekmek için gizlilik ayarlarından kamera erişimini açın.</p>
            <button
              type="button"
              className="camera-btn"
              onClick={() => openApp("settings", { tab: "privacy" })}
            >
              Ayarları aç
            </button>
          </div>
        ) : stream ? (
          <>
            <video
              ref={videoRef}
              className="camera-video"
              autoPlay
              playsInline
              muted
              aria-label="Kamera vizörü"
              onLoadedData={() => setReadySource("webcam")}
            />
            <div className="camera-reticle" />
          </>
        ) : problem ? (
          <div className="camera-message">
            <img
              ref={sampleRef}
              key={sample}
              src={sample}
              crossOrigin="anonymous"
              alt="Örnek görüntü"
              className="camera-sample"
              onLoad={() => setReadySource(sample)}
              onError={() => setSample(LOCAL_SAMPLE)}
            />
            <strong>Kameraya erişilemiyor</strong>
            <p>{problem} Bu sırada örnek görüntünün fotoğrafını çekebilirsiniz.</p>
            <div className="camera-message-actions">
              <button type="button" className="camera-btn" onClick={() => setAttempt((n) => n + 1)}>
                Yeniden dene
              </button>
              <button type="button" className="camera-btn" onClick={nextSample}>
                <RefreshCw size={13} />
                Örnek görüntüyü değiştir
              </button>
            </div>
          </div>
        ) : (
          <div className="camera-message" role="status">
            <CameraGlyph size={40} />
            <strong>Kamera başlatılıyor…</strong>
            <p>Tarayıcınız izin isterse kameraya izin verin.</p>
          </div>
        )}
      </div>

      <div className="camera-controls-hud">
        <button
          type="button"
          className="camera-thumbnail-preview"
          style={lastPhoto ? { backgroundImage: `url(${lastPhoto.content})` } : undefined}
          onClick={showLastPhoto}
          disabled={!lastPhoto}
          aria-label={lastPhoto ? "Son çekilen fotoğrafı aç" : "Henüz fotoğraf çekilmedi"}
          title={lastPhoto ? "Son çekilen fotoğrafı aç" : "Henüz fotoğraf çekilmedi"}
        >
          {!lastPhoto && <Image size={24} />}
        </button>

        <div className="camera-shutter-btn-wrapper">
          <button
            type="button"
            className="camera-shutter-btn"
            onClick={handleCapture}
            disabled={!canShoot}
            aria-label="Fotoğraf çek"
            title="Fotoğraf çek"
          />
        </div>
      </div>
    </div>
  );
};

export default CameraApp;
