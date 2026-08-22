/**
 * Course video player.
 *
 * The `media` bucket is private, so the video streams through a short-lived
 * signed URL; the storage backend answers HTTP range requests on it, which is
 * what makes seeking work. Playback position is reported to the parent
 * (throttled) so the lesson resumes where the student left off.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isStorageRef, resolveFileUrl } from "@/lib/storage";

export function LessonVideo({
  value,
  resumeAt = 0,
  onProgress,
  onEnded,
}: {
  /** Storage ref (`media::course/…/clip.mp4`) or a plain URL. */
  value: string;
  /** Position in seconds to resume from (0 = start). */
  resumeAt?: number;
  /** Fired at most every ~5s while playing, and on pause. */
  onProgress?: (positionSeconds: number) => void;
  onEnded?: () => void;
}) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  const resumedRef = useRef(false);
  const lastSavedRef = useRef(0);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    resumedRef.current = false;
    lastSavedRef.current = 0;
    setSrc(null);
    setFailed(false);
    void (async () => {
      if (!isStorageRef(value)) {
        if (!cancelled) setSrc(value);
        return;
      }
      const url = await resolveFileUrl(value);
      if (cancelled) return;
      if (url) setSrc(url);
      else setFailed(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (failed) {
    return <p className="text-sm text-destructive">{t("lms.videoUnavailable")}</p>;
  }
  if (!src) {
    return (
      <div className="flex aspect-video w-full items-center justify-center rounded-md bg-muted text-sm text-muted-foreground">
        {t("common.loading")}
      </div>
    );
  }

  const savePosition = () => {
    const v = videoRef.current;
    if (!v) return;
    lastSavedRef.current = v.currentTime;
    onProgress?.(Math.floor(v.currentTime));
  };

  return (
    <video
      ref={videoRef}
      src={src}
      controls
      playsInline
      preload="metadata"
      className="w-full rounded-md bg-muted"
      onLoadedMetadata={() => {
        const v = videoRef.current;
        if (v && !resumedRef.current && resumeAt > 0 && resumeAt < v.duration) {
          v.currentTime = resumeAt;
        }
        resumedRef.current = true;
      }}
      onTimeUpdate={() => {
        const v = videoRef.current;
        if (!v) return;
        if (Math.abs(v.currentTime - lastSavedRef.current) >= 5) savePosition();
      }}
      onPause={savePosition}
      onEnded={() => onEnded?.()}
    />
  );
}
