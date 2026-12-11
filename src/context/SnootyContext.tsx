"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import {
  MERCH_ITEMS,
  MerchItem,
  RADIO_STATIONS,
  RADIO_TRACKS,
  RadioStation,
  RadioTrack,
  RELEASES,
  ReleaseItem,
  SceneZone,
  TrackItem,
} from "@/data/catalog";

export interface BagLine {
  id: string;
  title: string;
  price: number;
  qty: number;
  subtitle?: string;
}

const ZONE_TO_PATH: Record<SceneZone, string> = {
  home: "/",
  artist: "/artists",
  merch: "/merch",
  news: "/news",
  mgmt: "/mgmt",
  radio: "/radio",
};

const ZONE_TO_TITLE: Record<SceneZone, string> = {
  home: "SNOOTY RECORDS",
  artist: "ARTISTS // SNOOTY RECORDS",
  merch: "MERCH // SNOOTY RECORDS",
  news: "NEWS // SNOOTY RECORDS",
  mgmt: "MGMT // SNOOTY RECORDS",
  radio: "SNOOTY RADIO // SNOOTY RECORDS",
};

function pathnameToZone(pathname: string | null): SceneZone {
  if (!pathname) return "home";
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/artists" || clean === "/artist") return "artist";
  if (clean === "/merch") return "merch";
  if (clean === "/news") return "news";
  if (clean === "/mgmt") return "mgmt";
  if (clean === "/radio") return "radio";
  return "home";
}

interface SnootyContextValue {
  zone: SceneZone;
  setZone: (z: SceneZone) => void;
  reducedMotion: boolean;
  setReducedMotion: (v: boolean) => void;
  toggleReducedMotion: () => void;
  activeReleaseIdx: number;
  activeRelease: ReleaseItem;
  activeTrackIdx: number;
  activeTrack: TrackItem;
  isContemplateMode: boolean;
  radioStationIdx: number;
  radioStation: RadioStation;
  radioTracks: RadioTrack[];
  radioShuffle: boolean;
  fmStaticEnabled: boolean;
  selectRadioStation: (idx: number) => void;
  toggleRadioShuffle: () => void;
  toggleFmStatic: () => void;
  selectRelease: (idx: number) => void;
  selectTrack: (trackIdx: number, autoplay?: boolean) => void;
  activeMerchIdx: number;
  activeMerch: MerchItem;
  selectMerch: (idx: number) => void;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  togglePlay: () => void;
  playRelease: (idx: number, trackIdx?: number) => void;
  stepTrack: (delta: number) => void;
  seekTo: (fraction: number) => void;
  beatPulseRef: React.MutableRefObject<number>;
  fftBinsRef: React.MutableRefObject<Float32Array>;
  carStateRef: React.MutableRefObject<{ active: boolean; z: number; isRed: boolean }>;
  viewingBack: boolean;
  setViewingBack: (back: boolean) => void;
  flipRequestCount: number;
  requestFlip: () => void;
  carTriggerCount: number;
  triggerCarNow: () => void;
  bag: BagLine[];
  bagOpen: boolean;
  setBagOpen: (open: boolean) => void;
  addToBag: (item: { id: string; title: string; price: number; subtitle?: string }) => void;
  updateBagQty: (id: string, delta: number) => void;
  toast: string | null;
  showToast: (msg: string) => void;
}

const SnootyContext = createContext<SnootyContextValue | null>(null);

export function SnootyProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // Instant optimistic client zone state initialized from SSR/initial URL pathname
  const [zone, setZoneState] = useState<SceneZone>(() => pathnameToZone(pathname));
  const [reducedMotion, setReducedMotionState] = useState(false);
  const [activeReleaseIdx, setActiveReleaseIdx] = useState(0);
  const [activeTrackIdx, setActiveTrackIdx] = useState(0);
  const [activeMerchIdx, setActiveMerchIdx] = useState(0);
  const [radioStationIdx, setRadioStationIdx] = useState(0);
  const [radioShuffle, setRadioShuffle] = useState(true);
  const [fmStaticEnabled, setFmStaticEnabled] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [viewingBack, setViewingBack] = useState(false);
  const [flipRequestCount, setFlipRequestCount] = useState(0);
  const [carTriggerCount, setCarTriggerCount] = useState(0);
  const [bag, setBag] = useState<BagLine[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const beatPulseRef = useRef<number>(0);
  const fftBinsRef = useRef<Float32Array>(new Float32Array(16));
  const carStateRef = useRef({ active: false, z: -104, isRed: false });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const fftDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const rafRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-detect OS prefers-reduced-motion, saved preference, or low-end device specs
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("snooty_reduced_motion");
      if (saved === "1") {
        setReducedMotionState(true);
        return;
      }
      if (saved === "0") {
        setReducedMotionState(false);
        return;
      }
    } catch {
      // Ignore storage errors
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowEndDevice =
      (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 2) ||
      (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2);

    if (mq.matches || lowEndDevice) {
      setReducedMotionState(true);
    }

    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotionState(e.matches);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const setReducedMotion = useCallback((v: boolean) => {
    setReducedMotionState(v);
    try {
      window.localStorage.setItem("snooty_reduced_motion", v ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setReducedMotionState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("snooty_reduced_motion", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      showToast(next ? "REDUCED MOTION // LITE 3D ON" : "FULL MOTION // 3D EFFECTS ON");
      return next;
    });
  }, [showToast]);

  // Sync with Next.js pathname changes & browser Back/Forward buttons instantly
  useEffect(() => {
    setZoneState(pathnameToZone(pathname));
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const next = pathnameToZone(window.location.pathname);
      setZoneState(next);
      document.title = ZONE_TO_TITLE[next];
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Zero-latency route switching via History API (avoids blocking on Next.js dev RSC compilation)
  // while keeping real shareable URLs (/artists, /merch, /news, /mgmt) & direct-load SSR intact
  const setZone = useCallback((nextZone: SceneZone) => {
    setZoneState(nextZone);
    if (typeof window !== "undefined") {
      const targetPath = ZONE_TO_PATH[nextZone];
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, "", targetPath);
      }
      document.title = ZONE_TO_TITLE[nextZone];
    }
  }, []);

  const activeRelease = RELEASES[activeReleaseIdx] ?? RELEASES[0];
  const activeTrack =
    activeRelease.tracklist[activeTrackIdx] ?? activeRelease.tracklist[0];
  // Activate crimson moon, cobwebs, spiders & red headlights both on the CONTEMPLATE single
  // AND whenever CONTEMPLATE is selected/playing from the I FEAR THE END EP tracklist
  const isContemplateMode =
    Boolean(activeRelease.hasCobwebs) ||
    activeTrack.title.trim().toUpperCase() === "CONTEMPLATE";

  const radioStation = RADIO_STATIONS[radioStationIdx] ?? RADIO_STATIONS[0];
  const radioTracks = radioStation.trackFilter
    ? RADIO_TRACKS.filter(radioStation.trackFilter)
    : RADIO_TRACKS;

  const relIdxRef = useRef(activeReleaseIdx);
  const trkIdxRef = useRef(activeTrackIdx);
  const zoneRef = useRef(zone);
  const radioShuffleRef = useRef(radioShuffle);
  const radioTracksRef = useRef(radioTracks);
  useEffect(() => {
    relIdxRef.current = activeReleaseIdx;
    trkIdxRef.current = activeTrackIdx;
    zoneRef.current = zone;
    radioShuffleRef.current = radioShuffle;
    radioTracksRef.current = radioTracks;
  }, [activeReleaseIdx, activeTrackIdx, zone, radioShuffle, radioTracks]);

  const activeMerch = MERCH_ITEMS[activeMerchIdx] ?? MERCH_ITEMS[0];

  const ensureAudioGraph = useCallback(() => {
    if (typeof window === "undefined") return null;
    if (!audioRef.current) {
      const el = new Audio();
      el.crossOrigin = "anonymous";
      el.preload = "metadata";
      el.volume = volume;
      el.muted = muted;
      el.src = RELEASES[0].tracklist[0].audioUrl;

      el.addEventListener("timeupdate", () => {
        setCurrentTime(el.currentTime);
      });
      el.addEventListener("loadedmetadata", () => {
        setDuration(Number.isFinite(el.duration) ? el.duration : 0);
      });
      el.addEventListener("play", () => setIsPlaying(true));
      el.addEventListener("pause", () => setIsPlaying(false));
      el.addEventListener("ended", () => {
        // In Snooty Radio mode, loop continuously across the active FM station queue
        if (zoneRef.current === "radio" && radioTracksRef.current.length > 0) {
          const pool = radioTracksRef.current;
          const curUrl = new URL(el.src, window.location.origin).pathname;
          const curIdx = pool.findIndex((t) => t.audioUrl === curUrl);
          let nextIdx = (curIdx + 1) % pool.length;
          if (radioShuffleRef.current && pool.length > 1) {
            do {
              nextIdx = Math.floor(Math.random() * pool.length);
            } while (nextIdx === curIdx);
          }
          const picked = pool[nextIdx] ?? pool[0];
          // Sync activeReleaseIdx & activeTrackIdx cleanly to match the picked track
          const matchRel = RELEASES.findIndex((r) =>
            r.tracklist.some((t) => t.audioUrl === picked.audioUrl)
          );
          if (matchRel >= 0) {
            const matchTrk = RELEASES[matchRel].tracklist.findIndex(
              (t) => t.audioUrl === picked.audioUrl
            );
            setActiveReleaseIdx(matchRel);
            setActiveTrackIdx(Math.max(0, matchTrk));
          }
          el.src = picked.audioUrl;
          el.currentTime = 0;
          el.play().catch(() => {});
          return;
        }

        const curRel = RELEASES[relIdxRef.current];
        const nextTrk = trkIdxRef.current + 1;
        if (nextTrk < curRel.tracklist.length) {
          setActiveTrackIdx(nextTrk);
          el.src = curRel.tracklist[nextTrk].audioUrl;
          el.currentTime = 0;
          el.play().catch(() => {});
        } else {
          setIsPlaying(false);
          setCurrentTime(0);
        }
      });

      audioRef.current = el;
    }

    if (!audioCtxRef.current && audioRef.current) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        try {
          const ctx = new AC();
          const src = ctx.createMediaElementSource(audioRef.current);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.82;
          src.connect(analyser);
          analyser.connect(ctx.destination);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          fftDataRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        } catch {
          // Graceful fallback if AudioContext is unavailable
        }
      }
    }

    if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }

    return audioRef.current;
  }, [muted, volume]);

  // Skip FFT polling when reducedMotion is enabled to save CPU on low-end devices
  useEffect(() => {
    if (reducedMotion) {
      beatPulseRef.current = 0;
      return;
    }
    const tick = () => {
      const analyser = analyserRef.current;
      const data = fftDataRef.current;
      const el = audioRef.current;
      if (analyser && data && el && !el.paused) {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < 8; i++) sum += data[i];
        const bassNorm = Math.min(1, sum / (8 * 210));
        beatPulseRef.current = Math.max(beatPulseRef.current * 0.85, bassNorm);

        const bins = fftBinsRef.current;
        for (let b = 0; b < 16; b++) {
          const val = (data[b * 2] ?? 0) / 255;
          bins[b] = Math.max(bins[b] * 0.78, val);
        }
      } else {
        const bins = fftBinsRef.current;
        for (let b = 0; b < 16; b++) bins[b] *= 0.86;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [reducedMotion]);

  const loadAndPlay = useCallback(
    (relIdx: number, trkIdx: number, autoplay: boolean) => {
      const safeRel = ((relIdx % RELEASES.length) + RELEASES.length) % RELEASES.length;
      const rel = RELEASES[safeRel];
      const safeTrk = ((trkIdx % rel.tracklist.length) + rel.tracklist.length) % rel.tracklist.length;
      const trk = rel.tracklist[safeTrk];

      setActiveReleaseIdx(safeRel);
      setActiveTrackIdx(safeTrk);

      const el = ensureAudioGraph();
      if (!el) return;

      const targetPath = new URL(trk.audioUrl, window.location.origin).href;
      if (el.src !== targetPath) {
        el.src = trk.audioUrl;
        el.currentTime = 0;
        setCurrentTime(0);
      }

      if (autoplay) {
        el.play().catch(() => {});
      }
    },
    [ensureAudioGraph]
  );

  const selectRelease = useCallback(
    (idx: number) => {
      const safe = ((idx % RELEASES.length) + RELEASES.length) % RELEASES.length;
      setViewingBack(false);
      loadAndPlay(safe, 0, isPlaying);
    },
    [isPlaying, loadAndPlay]
  );

  const selectTrack = useCallback(
    (trackIdx: number, autoplay = true) => {
      loadAndPlay(activeReleaseIdx, trackIdx, autoplay);
    },
    [activeReleaseIdx, loadAndPlay]
  );

  const playRelease = useCallback(
    (idx: number, trackIdx = 0) => {
      const safe = ((idx % RELEASES.length) + RELEASES.length) % RELEASES.length;
      if (safe === activeReleaseIdx && trackIdx === activeTrackIdx && isPlaying) {
        audioRef.current?.pause();
        return;
      }
      setViewingBack(false);
      loadAndPlay(safe, trackIdx, true);
    },
    [activeReleaseIdx, activeTrackIdx, isPlaying, loadAndPlay]
  );

  const togglePlay = useCallback(() => {
    const el = ensureAudioGraph();
    if (!el) return;
    if (el.paused) {
      const trk = activeRelease.tracklist[activeTrackIdx] ?? activeRelease.tracklist[0];
      const targetPath = new URL(trk.audioUrl, window.location.origin).href;
      if (el.src !== targetPath) {
        el.src = trk.audioUrl;
      }
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [activeRelease, activeTrackIdx, ensureAudioGraph]);

  // Synthesize a brief analog FM tuning static crackle via Web Audio (zero extra audio files!)
  const playFmStaticBurst = useCallback(() => {
    if (!fmStaticEnabled || muted || volume <= 0.01) return;
    ensureAudioGraph();
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== "running") return;
    try {
      const dur = 0.24;
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * dur);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const ch = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const env = Math.sin((i / length) * Math.PI);
        ch[i] = (Math.random() * 2 - 1) * env * 0.16;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.value = 1850;
      bandpass.Q.value = 1.1;
      const gain = ctx.createGain();
      gain.gain.value = Math.min(0.45, volume * 0.45);
      src.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(ctx.destination);
      src.start();
    } catch {
      // Ignore if AudioContext cannot synthesize
    }
  }, [ensureAudioGraph, fmStaticEnabled, muted, volume]);

  const loadRadioTrack = useCallback(
    (track: RadioTrack, autoplay: boolean) => {
      const matchRel = RELEASES.findIndex((r) =>
        r.tracklist.some((t) => t.audioUrl === track.audioUrl)
      );
      if (matchRel >= 0) {
        const matchTrk = RELEASES[matchRel].tracklist.findIndex(
          (t) => t.audioUrl === track.audioUrl
        );
        loadAndPlay(matchRel, Math.max(0, matchTrk), autoplay);
      }
    },
    [loadAndPlay]
  );

  const selectRadioStation = useCallback(
    (idx: number) => {
      const safe = ((idx % RADIO_STATIONS.length) + RADIO_STATIONS.length) % RADIO_STATIONS.length;
      setRadioStationIdx(safe);
      const st = RADIO_STATIONS[safe];
      const pool = st.trackFilter ? RADIO_TRACKS.filter(st.trackFilter) : RADIO_TRACKS;
      if (pool.length > 0) {
        playFmStaticBurst();
        const picked =
          radioShuffle && pool.length > 1
            ? pool[Math.floor(Math.random() * pool.length)]
            : pool[0];
        loadRadioTrack(picked, true);
      }
      showToast(`TUNED // ${st.freq} ${st.name}`);
    },
    [loadRadioTrack, playFmStaticBurst, radioShuffle, showToast]
  );

  const toggleRadioShuffle = useCallback(() => {
    setRadioShuffle((prev) => {
      const next = !prev;
      showToast(next ? "RADIO SHUFFLE // ON" : "RADIO SHUFFLE // SEQUENTIAL");
      return next;
    });
  }, [showToast]);

  const toggleFmStatic = useCallback(() => {
    setFmStaticEnabled((prev) => {
      const next = !prev;
      showToast(next ? "FM STATIC FX // ON" : "FM STATIC FX // OFF");
      return next;
    });
  }, [showToast]);

  const stepTrack = useCallback(
    (delta: number) => {
      if (zone === "radio" && radioTracks.length > 0) {
        playFmStaticBurst();
        const curIdx = radioTracks.findIndex((t) => t.audioUrl === activeTrack.audioUrl);
        let nextIdx = (curIdx + delta + radioTracks.length) % radioTracks.length;
        if (radioShuffle && radioTracks.length > 1) {
          do {
            nextIdx = Math.floor(Math.random() * radioTracks.length);
          } while (nextIdx === curIdx);
        }
        loadRadioTrack(radioTracks[nextIdx] ?? radioTracks[0], true);
        return;
      }

      const list = activeRelease.tracklist;
      if (list.length > 1) {
        const next = (activeTrackIdx + delta + list.length) % list.length;
        loadAndPlay(activeReleaseIdx, next, true);
      } else {
        const nextRel = (activeReleaseIdx + delta + RELEASES.length) % RELEASES.length;
        loadAndPlay(nextRel, 0, true);
      }
    },
    [
      activeRelease,
      activeReleaseIdx,
      activeTrack.audioUrl,
      activeTrackIdx,
      loadAndPlay,
      loadRadioTrack,
      playFmStaticBurst,
      radioShuffle,
      radioTracks,
      zone,
    ]
  );

  const seekTo = useCallback((fraction: number) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    const clamped = Math.max(0, Math.min(1, fraction));
    el.currentTime = clamped * el.duration;
    setCurrentTime(el.currentTime);
  }, []);

  const setVolume = useCallback(
    (v: number) => {
      const clamped = Math.max(0, Math.min(1, v));
      setVolumeState(clamped);
      if (clamped > 0 && muted) setMuted(false);
      if (audioRef.current) {
        audioRef.current.volume = clamped;
        if (clamped > 0) audioRef.current.muted = false;
      }
    },
    [muted]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  }, []);

  const requestFlip = useCallback(() => {
    setFlipRequestCount((c) => c + 1);
  }, []);

  const triggerCarNow = useCallback(() => {
    setCarTriggerCount((c) => c + 1);
  }, []);

  const addToBag = useCallback(
    (item: { id: string; title: string; price: number; subtitle?: string }) => {
      setBag((prev) => {
        const existing = prev.find((p) => p.id === item.id);
        if (existing) {
          return prev.map((p) => (p.id === item.id ? { ...p, qty: p.qty + 1 } : p));
        }
        return [...prev, { ...item, qty: 1 }];
      });
      showToast(`ADDED TO BAG // ${item.title}`);
    },
    [showToast]
  );

  const updateBagQty = useCallback((id: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((p) => (p.id === id ? { ...p, qty: p.qty + delta } : p))
        .filter((p) => p.qty > 0)
    );
  }, []);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  return (
    <SnootyContext.Provider
      value={{
        zone,
        setZone,
        reducedMotion,
        setReducedMotion,
        toggleReducedMotion,
        activeReleaseIdx,
        activeRelease,
        activeTrackIdx,
        activeTrack,
        isContemplateMode,
        radioStationIdx,
        radioStation,
        radioTracks,
        radioShuffle,
        fmStaticEnabled,
        selectRadioStation,
        toggleRadioShuffle,
        toggleFmStatic,
        selectRelease,
        selectTrack,
        activeMerchIdx,
        activeMerch,
        selectMerch: setActiveMerchIdx,
        isPlaying,
        currentTime,
        duration,
        volume,
        muted,
        setVolume,
        toggleMute,
        togglePlay,
        playRelease,
        stepTrack,
        seekTo,
        beatPulseRef,
        fftBinsRef,
        carStateRef,
        viewingBack,
        setViewingBack,
        flipRequestCount,
        requestFlip,
        carTriggerCount,
        triggerCarNow,
        bag,
        bagOpen,
        setBagOpen,
        addToBag,
        updateBagQty,
        toast,
        showToast,
      }}
    >
      {children}
    </SnootyContext.Provider>
  );
}

export function useSnooty() {
  const ctx = useContext(SnootyContext);
  if (!ctx) throw new Error("useSnooty must be used inside SnootyProvider");
  return ctx;
}
