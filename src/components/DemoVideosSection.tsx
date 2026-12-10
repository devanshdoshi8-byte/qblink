import { useEffect, useRef, useState, useId } from "react";
import { Play, Pause, Volume2, VolumeX, RotateCcw, Captions, CaptionsOff } from "lucide-react";
import { Skeleton } from "./ui/skeleton";

type DemoVideo = {
  title: string;
  sub: string;
  src: string;
  captions?: { src: string; srcLang: string; label: string };
};

const videos: DemoVideo[] = [
  {
    title: "Customer Experience",
    sub: "Scan, join, and track your spot with no app and no waiting in line.",
    src: "/videos/qblink-customer-demo.mp4?v=2",
  },
  {
    title: "Business Dashboard",
    sub: "Manage your live queue, call the next customer, and watch flow in real time.",
    src: "/videos/qblink-business-demo.mp4?v=2",
  },
];

const DemoCard = ({ v }: { v: DemoVideo; i: number }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPausedRef = useRef(false);
  const captionsId = useId();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [captionsOn, setCaptionsOn] = useState(false);

  useEffect(() => {
    const el = videoRef.current;
    if (el && el.readyState >= 1) {
      setIsReady(true);
    }
  }, []);

  const pause = (byUser = false) => {
    if (byUser) userPausedRef.current = true;
    videoRef.current?.pause();
    setIsPlaying(false);
  };

  const play = (byUser = false) => {
    if (byUser) userPausedRef.current = false;
    const el = videoRef.current;
    if (!el) return;
    el.play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const toggle = () => (isPlaying ? pause(true) : play(true));

  useEffect(() => {
    const node = containerRef.current;
    const video = videoRef.current;
    if (!node || !video || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!userPausedRef.current && video.paused) {
            video
              .play()
              .then(() => setIsPlaying(true))
              .catch(() => {});
          }
        } else {
          if (!video.paused) {
            video.pause();
            setIsPlaying(false);
          }
        }
      },
      { rootMargin: "200px 0px", threshold: 0.1 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    const next = !isMuted;
    el.muted = next;
    setIsMuted(next);
  };
  const restart = () => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = 0;
    play(true);
  };
  const toggleCaptions = () => {
    const el = videoRef.current;
    if (!el || !el.textTracks || el.textTracks.length === 0) return;
    const next = !captionsOn;
    for (let idx = 0; idx < el.textTracks.length; idx++) {
      el.textTracks[idx].mode = next ? "showing" : "hidden";
    }
    setCaptionsOn(next);
  };

  return (
    <div ref={containerRef} className="h-full">
      <div className="group relative h-full flex flex-col rounded-3xl overflow-hidden bg-card border border-border shadow-xl focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 focus-within:ring-offset-background">
        <div className="relative w-full aspect-video bg-[hsl(var(--brand-navy))] border-b border-border overflow-hidden">
          <video
            ref={videoRef}
            width={1920}
            height={1080}
            className="no-theme-transition w-full h-full object-contain block [transform:translateZ(0)]"
            muted
            loop
            playsInline
            disablePictureInPicture
            preload="auto"
            aria-label={`${v.title} demo video`}
            crossOrigin={v.captions ? "anonymous" : undefined}
            onLoadedMetadata={() => setIsReady(true)}
            onLoadedData={() => setIsReady(true)}
            onCanPlay={() => setIsReady(true)}
            onError={() => {
              setHasError(true);
              setIsReady(true);
            }}
            onPlaying={() => {
              setIsReady(true);
              setIsPlaying(true);
            }}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
          >
            <source src={v.src} type="video/mp4" />
            {v.captions && (
              <track
                kind="captions"
                src={v.captions.src}
                srcLang={v.captions.srcLang}
                label={v.captions.label}
                default={false}
              />
            )}
          </video>

          {hasError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-card/95 p-4 text-center">
              <p className="text-sm text-muted-foreground">Unable to load demo video.</p>
              <button
                type="button"
                onClick={() => {
                  setHasError(false);
                  setIsReady(false);
                  videoRef.current?.load();
                }}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {!isReady && (
                <div className="absolute inset-0 flex items-center justify-center bg-muted/40 pointer-events-none">
                  <Skeleton className="absolute inset-0 rounded-none" />
                  <span
                    className="relative w-10 h-10 rounded-full border-2 border-primary/30 border-t-primary animate-spin"
                    aria-label="Loading video"
                    role="status"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={toggle}
                aria-label={isPlaying ? `Pause ${v.title} demo` : `Play ${v.title} demo`}
                aria-pressed={isPlaying}
                aria-describedby={v.captions ? captionsId : undefined}
                className={`no-theme-transition absolute inset-0 flex items-center justify-center transition-opacity duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary focus-visible:ring-inset ${
                  !isReady
                    ? "opacity-0"
                    : isPlaying
                      ? "opacity-0 group-hover:opacity-100"
                      : "bg-background/20 opacity-100"
                }`}
              >
                <span className="flex items-center justify-center w-14 h-14 rounded-full bg-background/95 shadow-lg pointer-events-none">
                  {isPlaying ? (
                    <Pause className="w-6 h-6 text-foreground" />
                  ) : (
                    <Play className="w-6 h-6 text-foreground translate-x-0.5" />
                  )}
                </span>
              </button>
            </>
          )}
        </div>
        <div
          role="toolbar"
          aria-label={`${v.title} video controls`}
          className="flex items-center gap-2 px-4 pt-4 md:px-6"
        >
          <button
            type="button"
            onClick={toggle}
            aria-label={isPlaying ? "Pause" : "Play"}
            aria-pressed={isPlaying}
            className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-full bg-muted hover:bg-muted/70 text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 translate-x-0.5" />}
          </button>
          <button
            type="button"
            onClick={restart}
            aria-label="Restart from beginning"
            className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-full bg-muted hover:bg-muted/70 text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? "Unmute" : "Mute"}
            aria-pressed={!isMuted}
            className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-full bg-muted hover:bg-muted/70 text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {v.captions && (
            <button
              type="button"
              onClick={toggleCaptions}
              aria-label={captionsOn ? "Turn captions off" : "Turn captions on"}
              aria-pressed={captionsOn}
              id={captionsId}
              className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-full bg-muted hover:bg-muted/70 text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background transition-colors"
            >
              {captionsOn ? <Captions className="w-4 h-4" /> : <CaptionsOff className="w-4 h-4" />}
            </button>
          )}
        </div>
        <div className="p-6 md:p-7 flex-1">
          <h3 className="text-xl md:text-2xl font-bold text-foreground mb-2">
            {v.title}
          </h3>
          <p className="text-sm md:text-base text-muted-foreground leading-relaxed">
            {v.sub}
          </p>
        </div>
      </div>
    </div>
  );
};

const DemoVideosSection = () => (
  <section id="demo" className="relative w-full max-w-full overflow-hidden bg-background">
    <div className="absolute inset-0 soft-bg opacity-50" />
    <div className="section-container px-4 sm:px-6 lg:px-8 py-12 sm:py-24 relative z-10">
      <div className="mb-8 sm:mb-12">
        <div className="font-mono-caps text-primary mb-3 sm:mb-4 text-xs tracking-[0.18em]">See it in action</div>
        <h2 className="font-display text-3xl sm:text-5xl text-foreground leading-[1.02] max-w-2xl">
          A walk-through of both sides.
        </h2>
        <p className="mt-4 sm:mt-5 text-sm sm:text-base text-muted-foreground max-w-lg">
          Two short product demos: one from the customer's phone, one from the business dashboard.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-6 sm:gap-8 lg:gap-10">
        {videos.map((v, i) => (
          <DemoCard key={v.title} v={v} i={i} />
        ))}
      </div>
    </div>
  </section>
);

export default DemoVideosSection;