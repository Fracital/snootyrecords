"use client";

import React, { useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Gauge,
  Info,
  ListMusic,
  Pause,
  Play,
  Radio,
  RotateCw,
  ShoppingBag,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
  X,
} from "lucide-react";
import {
  ARTISTS,
  JENNY_REJECTS_MERCH_URL,
  NEWS_ENTRIES,
  RADIO_STATIONS,
  RELEASES,
  SceneZone,
} from "@/data/catalog";
import { useSnooty } from "@/context/SnootyContext";

export function SnootyHUD() {
  const {
    zone,
    setZone,
    reducedMotion,
    toggleReducedMotion,
    activeReleaseIdx,
    activeRelease,
    activeTrackIdx,
    activeTrack,
    isContemplateMode,
    radioStationIdx,
    radioStation,
    radioShuffle,
    fmStaticEnabled,
    selectRadioStation,
    toggleRadioShuffle,
    toggleFmStatic,
    selectRelease,
    selectTrack,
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
    viewingBack,
    requestFlip,
    bag,
    bagOpen,
    setBagOpen,
    updateBagQty,
    toast,
    showToast,
  } = useSnooty();

  const [demoSubmitted, setDemoSubmitted] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);

  const fmtTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const totalBagCount = bag.reduce((sum, item) => sum + item.qty, 0);
  const totalBagPrice = bag.reduce((sum, item) => sum + item.price * item.qty, 0);

  const navItems: { key: SceneZone; label: string }[] = [
    { key: "mgmt", label: "MGMT" },
    { key: "news", label: "NEWS" },
    { key: "artist", label: "ARTISTS" },
    { key: "merch", label: "MERCH" },
  ];

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between select-none">
      {/* ==================== TOP BAR (Exact Draft Placement & Fonts) ==================== */}
      <header className="pointer-events-auto flex flex-wrap items-center justify-between gap-4 px-7 pt-6 pb-4 sm:px-11 sm:pt-7">
        <button
          onClick={() => setZone("home")}
          className="group text-left focus:outline-none cursor-pointer"
        >
          <span
            className="font-inked text-3xl sm:text-[42px] leading-none tracking-wide transition-opacity group-hover:opacity-85"
            style={{
              color: "#A6847B",
              textShadow: "0 4px 24px rgba(0,0,0,0.85)",
            }}
          >
            SNOOTY RECORDS
          </span>
        </button>

        <nav className="flex flex-col items-end gap-1.5">
          {/* Primary Nav Row */}
          <div className="flex flex-wrap items-center justify-end gap-5 sm:gap-8">
            {navItems.map((item) => {
              const active = zone === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setZone(active ? "home" : item.key)}
                  className={`inline-block origin-center font-instrument text-xl sm:text-[26px] leading-none tracking-wider transition-all duration-200 ease-out cursor-pointer ${
                    active
                      ? "scale-120 text-white"
                      : "scale-100 text-[#B6B0A9] hover:scale-115 hover:text-white"
                  }`}
                  style={{ textShadow: "0 2px 16px rgba(0,0,0,0.8)" }}
                >
                  {item.label}
                </button>
              );
            })}

            {totalBagCount > 0 && (
              <button
                onClick={() => setBagOpen(true)}
                className="flex items-center gap-2 rounded-full border border-white/20 bg-black/50 px-3 py-1.5 font-mono-quiet text-xs text-[#EAE2DB] backdrop-blur-md hover:bg-white/15 transition-colors cursor-pointer"
              >
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>{totalBagCount}</span>
              </button>
            )}
          </div>

          {/* Second Nav Row: SNOOTY RADIO */}
          <div className="flex items-center justify-end pt-0.5">
            <button
              onClick={() => setZone(zone === "radio" ? "home" : "radio")}
              className={`inline-flex items-center gap-2 origin-right font-instrument text-lg sm:text-[22px] leading-none tracking-widest transition-all duration-200 ease-out cursor-pointer ${
                zone === "radio"
                  ? "scale-115 text-[#FF4A4E]"
                  : "scale-100 text-[#D48A88] hover:scale-110 hover:text-[#FF5A5E]"
              }`}
              style={{
                textShadow:
                  zone === "radio"
                    ? "0 0 22px rgba(235,28,36,0.65), 0 2px 14px rgba(0,0,0,0.9)"
                    : "0 2px 16px rgba(0,0,0,0.85)",
              }}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full bg-[#EE2B30] ${
                  zone === "radio" || isPlaying ? "animate-pulse" : "opacity-75"
                }`}
              />
              <span>RADIO</span>
            </button>
          </div>
        </nav>
      </header>

      {/* ==================== ZONE-SPECIFIC FLOATING STAGE CONTENT ==================== */}
      <main className="relative flex-1 flex flex-col justify-end px-6 pb-20 sm:px-10">
        <AnimatePresence mode="wait">
          {/* ZONE 1: HOME (MOONBEAM HIGHWAY STAGE) */}
          {zone === "home" && (
            <motion.div
              key="home"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.04 : 0.15 }}
              className="flex flex-col justify-end gap-5"
            >
              {/* Minimal centered controls directly beneath the floating 3D EP */}
              <div className="pointer-events-auto mx-auto flex flex-col items-center gap-2.5 text-center">
                <div className="flex flex-wrap items-center justify-center gap-2 font-mono-quiet text-xs">
                  <button
                    onClick={togglePlay}
                    className="flex items-center gap-1.5 rounded-full border border-white/25 bg-black/55 px-4 py-1.5 text-white backdrop-blur-md hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    <span>{isPlaying ? "PAUSE" : "PLAY"}</span>
                  </button>
                  <button
                    onClick={requestFlip}
                    className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-[#E4DCD5] backdrop-blur-md hover:bg-white/15 transition-colors cursor-pointer"
                  >
                    <RotateCw className="h-3 w-3" />
                    <span>{viewingBack ? "FRONT COVER" : "TRACKLIST"}</span>
                  </button>
                </div>
              </div>

              {/* Bottom Corner Ornate Switchers (Direct Homage to Draft) */}
              <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between gap-4 pt-1">
                <button
                  onClick={() => selectRelease(0)}
                  className="pointer-events-auto group text-center sm:text-left focus:outline-none cursor-pointer"
                >
                  <div
                    className={`font-inked text-4xl sm:text-[58px] leading-[0.88] transition-opacity duration-300 ${
                      activeReleaseIdx === 0 ? "opacity-100" : "opacity-60 group-hover:opacity-95"
                    }`}
                    style={{
                      color: "#A6847B",
                      textShadow: "0 4px 26px rgba(0,0,0,0.9)",
                    }}
                  >
                    I FEAR THE
                    <br />
                    END
                  </div>
                  <div className="mt-1 font-mono-quiet text-[10px] tracking-[0.2em] uppercase text-[#C4B0A8]/85">
                    [ JENNY REJECTS &middot; UPCOMING EP ]
                  </div>
                </button>

                <button
                  onClick={() => selectRelease(1)}
                  className="pointer-events-auto group text-center sm:text-right focus:outline-none cursor-pointer"
                >
                  <div
                    className={`font-inked text-4xl sm:text-[58px] leading-none transition-opacity duration-300 ${
                      activeReleaseIdx === 1 ? "opacity-100" : "opacity-65 group-hover:opacity-100"
                    }`}
                    style={{
                      color: "#DD0D10",
                      textShadow:
                        "0 0 32px rgba(221,13,16,0.48), 0 4px 22px rgba(0,0,0,0.92)",
                    }}
                  >
                    CONTEMPLATE
                  </div>
                  <div className="mt-1 font-mono-quiet text-[10px] tracking-[0.2em] uppercase text-[#DF7474]/85">
                    [ JENNY REJECTS &amp; DARCY&apos;S BASEMENT &middot; SINGLE ]
                  </div>
                </button>
              </div>
            </motion.div>
          )}

          {/* ZONE 2: ARTIST ROSTER */}
          {zone === "artist" && (
            <motion.div
              key="artist"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.04 : 0.15 }}
              className="pointer-events-auto my-auto mx-auto w-full max-w-4xl max-h-[68vh] overflow-y-auto snooty-scroll px-5 py-4"
            >
              <div className="mb-6 flex items-end justify-between border-b border-white/10 pb-4 pt-2">
                <div>
                  <div className="font-mono-quiet text-[11px] uppercase tracking-[0.2em] text-[#A29B95]">
                    Snooty Roster
                  </div>
                  <h1 className="font-inked text-4xl sm:text-5xl mt-2 leading-tight" style={{ color: "#A6847B" }}>
                    ARTISTS
                  </h1>
                </div>
                <button
                  onClick={() => setZone("home")}
                  className="font-mono-quiet text-xs text-[#B6B0A9] hover:text-white cursor-pointer"
                >
                  &larr; BACK TO HIGHWAY
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {ARTISTS.map((artist) => {
                  const rel = RELEASES[artist.releaseIdx] ?? RELEASES[0];
                  return (
                    <div
                      key={artist.slug}
                      className="rounded-xl border border-white/12 bg-black/55 p-6 backdrop-blur-md flex flex-col justify-between gap-4 hover:border-white/25 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between font-mono-quiet text-[11px] text-[#9E968F]">
                          <span>{artist.role}</span>
                          <span>{rel.id}</span>
                        </div>
                        <h2
                          className="font-inked text-3xl mt-1.5"
                          style={{ color: artist.accentHex }}
                        >
                          {artist.name}
                        </h2>
                        <div className="mt-1 font-mono-quiet text-[10px] tracking-wider uppercase text-[#C5BBB3]">
                          {artist.featuredCredits}
                        </div>
                        <p className="mt-2.5 text-xs leading-relaxed text-[#B6AEA7]">{artist.bio}</p>
                        {artist.websiteUrl && (
                          <div className="mt-2.5">
                            <a
                              href={artist.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-quiet text-[11px] text-[#E6DDD6] underline underline-offset-4 hover:text-white"
                            >
                              <span>{artist.websiteLabel ?? artist.websiteUrl}</span>
                              <span>&#8599;</span>
                            </a>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3 font-mono-quiet text-xs">
                        <button
                          onClick={() => playRelease(artist.releaseIdx)}
                          className="min-w-0 truncate text-left text-white hover:underline cursor-pointer"
                        >
                          &#9654; {rel.previewTrack}
                        </button>
                        <button
                          onClick={() => {
                            selectRelease(artist.releaseIdx);
                            setZone("home");
                          }}
                          className="shrink-0 whitespace-nowrap text-[#C7BCB4] hover:text-white cursor-pointer"
                        >
                          SHINE IN BEAM &rarr;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ZONE 3: MERCH (Coming Soon over 3D Mossy Tree Stump & Hovering Vinyl) */}
          {zone === "merch" && (
            <motion.div
              key="merch"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.04 : 0.15 }}
              className="pointer-events-none flex flex-col items-center justify-end pb-3 text-center"
            >
              <div className="pointer-events-auto max-w-md rounded-2xl border border-white/12 bg-black/55 px-7 py-5 backdrop-blur-md space-y-2">
                <div className="font-mono-quiet text-[10px] tracking-[0.24em] uppercase text-[#A29B95]">
                  Physical Pressings &amp; Apparel
                </div>
                <h1
                  className="font-inked text-4xl sm:text-5xl leading-tight"
                  style={{
                    color: "#A6847B",
                    textShadow: "0 4px 24px rgba(0,0,0,0.9)",
                  }}
                >
                  COMING SOON
                </h1>
                <p className="text-xs leading-relaxed text-[#BEB6AE]">
                  Snooty Records label merch &amp; darcy&apos;s basement drops are coming soon.
                  Jenny Rejects merch is out now:
                </p>
                <div className="pt-2">
                  <a
                    href={JENNY_REJECTS_MERCH_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-5 py-2 font-mono-quiet text-xs tracking-wider uppercase text-white hover:bg-white/22 transition-colors"
                  >
                    <span>SHOP JENNY REJECTS MERCH</span>
                    <span>&#8599;</span>
                  </a>
                </div>
              </div>
            </motion.div>
          )}

          {/* ZONE 4: NEWS */}
          {zone === "news" && (
            <motion.div
              key="news"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.04 : 0.15 }}
              className="pointer-events-auto my-auto mx-auto w-full max-w-2xl rounded-xl border border-white/12 bg-black/60 px-8 py-7 backdrop-blur-md max-h-[68vh] overflow-y-auto snooty-scroll"
            >
              <div className="mb-6 flex items-end justify-between border-b border-white/10 pb-4 pt-1">
                <div>
                  <div className="font-mono-quiet text-[11px] uppercase tracking-[0.2em] text-[#A29B95]">
                    Dispatches &amp; Live Dates
                  </div>
                  <h1 className="font-inked text-4xl mt-2 leading-tight" style={{ color: "#A6847B" }}>
                    NEWS
                  </h1>
                </div>
                <button
                  onClick={() => setZone("home")}
                  className="font-mono-quiet text-xs text-[#B6B0A9] hover:text-white cursor-pointer"
                >
                  &larr; HIGHWAY
                </button>
              </div>
              <div className="divide-y divide-white/10 space-y-6">
                {NEWS_ENTRIES.map((entry) => (
                  <article key={entry.id} className="pt-5 first:pt-0 space-y-1.5">
                    <div
                      className="font-mono-quiet text-[11px] tracking-widest"
                      style={{ color: entry.accentHex }}
                    >
                      {entry.date} // {entry.tag}
                    </div>
                    <h2 className="font-instrument text-3xl text-[#F2ECE6]">{entry.title}</h2>
                    <p className="text-xs leading-relaxed text-[#B2AAA3]">{entry.body}</p>
                  </article>
                ))}
              </div>
            </motion.div>
          )}

          {/* ZONE 5: MGMT & DEMO DROP */}
          {zone === "mgmt" && (
            <motion.div
              key="mgmt"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.04 : 0.15 }}
              className="pointer-events-auto my-auto mx-auto w-full max-w-3xl grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
            >
              <div className="md:col-span-5 rounded-xl border border-white/12 bg-black/60 p-7 backdrop-blur-md space-y-4">
                <div className="pt-1">
                  <div className="font-mono-quiet text-[11px] uppercase tracking-[0.2em] text-[#A29B95]">
                    Label Desk
                  </div>
                  <h1 className="font-inked text-4xl mt-2 leading-tight" style={{ color: "#A6847B" }}>
                    MGMT
                  </h1>
                </div>
                <p className="text-xs leading-relaxed text-[#B2AAA3]">
                  Snooty Records is an independent record label &amp; artist collective home to
                  alternative, indie emo, and genre-agnostic nocturnal music.
                </p>
                <div className="space-y-2 border-t border-white/10 pt-3 font-mono-quiet text-xs text-[#D5CDC6]">
                  <div>MGMT // mgmt@snootyrecords.com</div>
                  <div>PRESS // press@snootyrecords.com</div>
                  <div>BOOKING // live@snootyrecords.com</div>
                  <div className="pt-1 text-[11px] text-[#A6847B]">
                    INFRA // Fracital Services (Snooty Services)
                  </div>
                </div>
                <div className="space-y-1.5 border-t border-white/10 pt-3 font-mono-quiet text-[10px] leading-relaxed text-[#9A928C]">
                  <div className="uppercase tracking-widest text-[#B5AAA2]">3D Asset Credits</div>
                  <div>
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/old-rusty-car-2-544aa41de67b48cf89f8fcc2bb06e8f4"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-white"
                    >
                      Old Rusty Car 2
                    </a>
                    &rdquo; (Renafox) &middot; &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/recluse-spider-8a712f1ebaba430080a0c444899d4adc"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-white"
                    >
                      Recluse Spider
                    </a>
                    &rdquo; (Borealopelta) &middot; &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/hoodie-black-f49c50a56e7b4d42a86d1f24d095a51b"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-white"
                    >
                      Hoodie Black
                    </a>
                    &rdquo; (ioptic) &middot; &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/simple-casette-8e03622c7be14f4abb24aa0c01170551"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-white"
                    >
                      Simple Casette
                    </a>
                    &rdquo; (S.Design101) &middot; &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/vinyl-record-1bbf5d34cae24d3d9cfa460022aaebc6"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-white"
                    >
                      Vinyl Record
                    </a>
                    &rdquo; (Patrick Matthew) &middot; &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/tree-stump-with-moss-66d60d67536d4d0d92474ab12231fca5"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-white"
                    >
                      Tree stump with moss
                    </a>
                    &rdquo; (Delf295) on Sketchfab.
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 rounded-xl border border-white/12 bg-black/60 p-6 backdrop-blur-md space-y-4">
                <div className="font-instrument text-3xl text-[#F2ECE6]">Submit a Demo</div>
                <p className="text-xs text-[#A59D96] leading-relaxed">
                  Send one private streaming link (SoundCloud, Bandcamp, or Untitled) to the track
                  you&apos;d defend at a dinner party. No giant WAV attachments.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setDemoSubmitted(true);
                    showToast("DEMO TRANSMITTED TO NIGHT DESK");
                  }}
                  className="space-y-3 font-mono-quiet text-xs"
                >
                  <input
                    type="text"
                    required
                    placeholder="ARTIST / PROJECT NAME"
                    className="w-full rounded-lg border border-white/15 bg-black/45 px-3.5 py-2.5 text-white placeholder:text-[#78706B] focus:border-white/35 focus:outline-none"
                  />
                  <input
                    type="url"
                    required
                    placeholder="PRIVATE LINK (SOUNDCLOUD / BANDCAMP)"
                    className="w-full rounded-lg border border-white/15 bg-black/45 px-3.5 py-2.5 text-white placeholder:text-[#78706B] focus:border-white/35 focus:outline-none"
                  />
                  <textarea
                    rows={3}
                    placeholder="TWO-SENTENCE NOTE..."
                    className="w-full rounded-lg border border-white/15 bg-black/45 px-3.5 py-2.5 text-white placeholder:text-[#78706B] focus:border-white/35 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg border border-white/25 bg-white/12 py-2.5 tracking-widest uppercase text-white hover:bg-white/20 transition-colors cursor-pointer"
                  >
                    SEND INTO THE NIGHT
                  </button>
                  {demoSubmitted && (
                    <p className="text-[#D69B8F] pt-1">RECEIVED. WE LISTEN AFTER MIDNIGHT.</p>
                  )}
                </form>
              </div>
            </motion.div>
          )}

          {/* ZONE 6: SNOOTY RADIO (2003 NB2 MIATA NARDI TORINO PASSENGER CRUISE) */}
          {zone === "radio" && (
            <motion.div
              key="radio"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: reducedMotion ? 0.04 : 0.16 }}
              className="pointer-events-none flex flex-col items-center justify-end pb-5 gap-2 text-center"
            >
              {/* Quiet FM Station Tuner Strip tucked neatly above the adaptive audio bar */}
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[#EE2B30]/25 bg-[#0D0607]/75 px-3 py-1.5 backdrop-blur-md shadow-xl">
                <div className="hidden sm:flex items-center gap-1.5 pr-2 mr-1 border-r border-white/12 font-mono-quiet text-[10px] tracking-[0.18em] uppercase text-[#EA6E6E]">
                  <Radio className="h-3 w-3" />
                  <span>{radioStation.freq}</span>
                </div>

                {RADIO_STATIONS.map((st, idx) => {
                  const active = idx === radioStationIdx;
                  return (
                    <button
                      key={st.id}
                      onClick={() => selectRadioStation(idx)}
                      className={`rounded-full px-2.5 py-1 font-mono-quiet text-[10px] tracking-wider uppercase transition-all cursor-pointer ${
                        active
                          ? "bg-[#DD0D10]/30 text-white border border-[#EE2B30]/55"
                          : "text-[#B8A2A0] border border-transparent hover:text-white hover:bg-white/8"
                      }`}
                    >
                      {st.name}
                    </button>
                  );
                })}

                <div className="flex items-center gap-1 pl-1.5 ml-0.5 border-l border-white/12">
                  <button
                    onClick={toggleRadioShuffle}
                    title={radioShuffle ? "Shuffle: ON" : "Shuffle: OFF"}
                    className={`rounded-full p-1 transition-colors cursor-pointer ${
                      radioShuffle ? "text-[#FF686B]" : "text-[#8E7D7B] hover:text-white"
                    }`}
                    aria-label="Toggle radio shuffle"
                  >
                    <Shuffle className="h-3 w-3" />
                  </button>
                  <button
                    onClick={toggleFmStatic}
                    title={fmStaticEnabled ? "FM Static FX: ON" : "FM Static FX: OFF"}
                    className={`rounded-full p-1 transition-colors cursor-pointer ${
                      fmStaticEnabled ? "text-[#FF686B]" : "text-[#8E7D7B] hover:text-white"
                    }`}
                    aria-label="Toggle FM tuning static"
                  >
                    <Waves className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="font-mono-quiet text-[9px] tracking-[0.22em] uppercase text-[#C99B99]/70 drop-shadow">
                2003 MX-5 NARDI TORINO &middot; PASSENGER SEAT &middot; CLICK STEREO TO PLAY
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ==================== PERSISTENT ADAPTIVE AUDIO PLAYER (SEEKBAR ON TOP) ==================== */}
      <footer
        className={`pointer-events-auto fixed bottom-3.5 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1.5rem)] transition-[max-width] duration-300 ease-out ${
          isPlaying
            ? "max-w-[420px] sm:max-w-[460px] md:max-w-[520px] lg:max-w-[580px]"
            : "max-w-[290px] sm:max-w-[330px] md:max-w-[360px]"
        }`}
      >
        {/* Expandable EP Track Picker */}
        <AnimatePresence>
          {queueOpen && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.18 }}
              className="mb-2.5 rounded-2xl border border-white/15 bg-[#0D0A09]/92 p-3 backdrop-blur-xl shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between px-2 font-mono-quiet text-[10px] tracking-widest uppercase text-[#9A928C]">
                <span>{activeRelease.title} // TRACKLIST</span>
                <button
                  onClick={() => setQueueOpen(false)}
                  className="hover:text-white cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
              <div className="space-y-1">
                {activeRelease.tracklist.map((trk, idx) => {
                  const current = idx === activeTrackIdx;
                  return (
                    <button
                      key={trk.num + trk.title}
                      onClick={() => {
                        selectTrack(idx, true);
                        setQueueOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                        current
                          ? "bg-white/12 text-white"
                          : "text-[#C5BDB6] hover:bg-white/6 hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-quiet text-[11px] text-[#9A928C] w-5 shrink-0">
                          {trk.num}
                        </span>
                        <span className="font-instrument text-lg leading-none truncate">
                          {trk.title}
                        </span>
                      </div>
                      <span className="font-mono-quiet text-[10px] text-[#9A928C] shrink-0 ml-3">
                        {trk.duration}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Adaptive Player Card: Seekbar sits cleanly on TOP of track details & controls,
            shrinking compactly when idle/paused and expanding smoothly when playing */}
        <div
          className={`flex flex-col rounded-2xl border bg-[#0D0A09]/88 backdrop-blur-xl shadow-2xl transition-all duration-300 ease-out ${
            isPlaying
              ? isContemplateMode
                ? "border-[#DD0D10]/45 px-4 pt-2.5 pb-2.5 gap-2 shadow-[0_10px_38px_rgba(221,13,16,0.22)]"
                : "border-white/22 px-4 pt-2.5 pb-2.5 gap-2 shadow-[0_10px_34px_rgba(0,0,0,0.65)]"
              : "border-white/14 px-3.5 pt-1.5 pb-2 gap-1.5"
          }`}
        >
          {/* TOP ROW: Interactive Seekbar above all track details */}
          <div className="flex items-center gap-2 w-full">
            {isPlaying && (
              <span className="font-mono-quiet text-[10px] text-[#ABA29B] tabular-nums shrink-0">
                {fmtTime(currentTime)}
              </span>
            )}
            <div
              role="slider"
              aria-label="Seek track"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(progressPct)}
              tabIndex={0}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                seekTo((e.clientX - rect.left) / rect.width);
              }}
              className={`group relative flex flex-1 items-center cursor-pointer transition-all duration-300 ${
                isPlaying ? "h-4" : "h-2.5"
              }`}
            >
              <div
                className={`w-full overflow-hidden rounded-full bg-white/18 transition-all duration-200 ${
                  isPlaying ? "h-[3px] group-hover:h-[5px]" : "h-[2px] group-hover:h-[3px]"
                }`}
              >
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: isContemplateMode ? "#EE2B30" : "#E8DAD0",
                  }}
                />
              </div>
              {isPlaying && (
                <span
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-2.5 w-2.5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow"
                  style={{
                    left: `${progressPct}%`,
                    backgroundColor: isContemplateMode ? "#FF474C" : "#FFF6F0",
                  }}
                />
              )}
            </div>
            {isPlaying && (
              <span className="font-mono-quiet text-[10px] text-[#ABA29B] tabular-nums shrink-0">
                {duration > 0 ? fmtTime(duration) : activeTrack.duration}
              </span>
            )}
          </div>

          {/* BOTTOM ROW: Play/Pause, Track Info, Transport, Adaptive Volume & Tracklist */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={togglePlay}
                className={`flex shrink-0 items-center justify-center rounded-full border text-white transition-all duration-300 cursor-pointer ${
                  isPlaying
                    ? "h-8 w-8 border-white/30 bg-white/14 hover:bg-white/22"
                    : "h-7 w-7 border-white/22 bg-white/8 hover:bg-white/18"
                }`}
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3 w-3 ml-0.5" />}
              </button>
              <button
                onClick={() => setQueueOpen((o) => !o)}
                className="min-w-0 text-left cursor-pointer group"
                title="Open tracklist"
              >
                <div
                  className={`font-instrument leading-none tracking-wide text-[#F2ECE6] group-hover:text-white truncate transition-all duration-300 ${
                    isPlaying ? "text-lg sm:text-[19px]" : "text-base"
                  }`}
                >
                  {activeTrack.title}
                </div>
                <div className="font-mono-quiet text-[10px] text-[#9A928C] truncate mt-0.5">
                  {activeRelease.artist}
                  {isPlaying ? ` · ${activeRelease.id}` : ""}
                </div>
              </button>
            </div>

            <div className="flex items-center gap-1 text-[#B6B0A9] shrink-0">
              <button
                onClick={() => stepTrack(-1)}
                className="p-1 hover:text-white cursor-pointer"
                aria-label="Previous track"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => stepTrack(1)}
                className="p-1 hover:text-white cursor-pointer"
                aria-label="Next track"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>

              {/* Volume Control expands smoothly when playing on sm+ screens */}
              <div
                className={`hidden sm:flex items-center gap-1.5 border-l border-white/12 transition-all duration-300 overflow-hidden ${
                  isPlaying ? "pl-2 ml-0.5 max-w-[110px] opacity-100" : "pl-0 ml-0 max-w-0 border-transparent opacity-0"
                }`}
              >
                <button
                  onClick={toggleMute}
                  className="p-1 hover:text-white cursor-pointer shrink-0"
                  aria-label={muted || volume === 0 ? "Unmute" : "Mute"}
                  title={muted || volume === 0 ? "Unmute" : "Mute"}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={muted ? 0 : volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  aria-label="Volume"
                  className="w-16 h-1 accent-[#D8CEC6] bg-white/20 rounded-full cursor-pointer"
                />
              </div>

              <button
                onClick={() => setQueueOpen((o) => !o)}
                className={`p-1 cursor-pointer transition-colors ${
                  queueOpen ? "text-white" : "hover:text-white"
                }`}
                aria-label="Toggle tracklist"
                title="Tracklist"
              >
                <ListMusic className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* ==================== SUBTLE LITE / REDUCED MOTION + CREDITS CONTROLS ==================== */}
      <div className="pointer-events-auto fixed bottom-24 right-4 lg:bottom-4 lg:right-5 z-30 flex items-center gap-2">
        <button
          onClick={toggleReducedMotion}
          aria-pressed={reducedMotion}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-quiet text-[10px] tracking-widest uppercase backdrop-blur-md transition-all cursor-pointer ${
            reducedMotion
              ? "border-[#A6847B]/60 bg-[#A6847B]/20 text-white"
              : "border-white/12 bg-[#0D0A09]/75 text-[#A29A94] hover:border-white/30 hover:text-white"
          }`}
          title="Toggle Reduced Motion & Low-End Device Lite Mode"
        >
          <Gauge className="h-3 w-3" />
          <span>{reducedMotion ? "LITE: ON" : "LITE"}</span>
        </button>

        <button
          onClick={() => setCreditsOpen(true)}
          className="flex items-center gap-1.5 rounded-full border border-white/12 bg-[#0D0A09]/75 px-3 py-1.5 font-mono-quiet text-[10px] tracking-widest uppercase text-[#A29A94] backdrop-blur-md hover:border-white/30 hover:text-white transition-all cursor-pointer"
          title="Website & 3D Asset Credits"
        >
          <Info className="h-3 w-3" />
          <span>CREDITS</span>
        </button>
      </div>

      {/* ==================== WEBSITE CREDITS MODAL ==================== */}
      <AnimatePresence>
        {creditsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCreditsOpen(false)}
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0F0C0B]/95 p-6 backdrop-blur-xl shadow-2xl space-y-5"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <div className="font-mono-quiet text-[10px] tracking-[0.2em] uppercase text-[#9A928C]">
                    Snooty Records
                  </div>
                  <h2 className="font-inked text-3xl mt-0.5" style={{ color: "#A6847B" }}>
                    CREDITS
                  </h2>
                </div>
                <button
                  onClick={() => setCreditsOpen(false)}
                  className="p-1 text-[#A29B95] hover:text-white cursor-pointer"
                  aria-label="Close credits"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 font-mono-quiet text-xs text-[#C6BEB7]">
                <div className="space-y-2">
                  <div className="text-[10px] tracking-widest uppercase text-[#A6847B]">
                    3D Models (Sketchfab)
                  </div>
                  <p className="leading-relaxed">
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/old-rusty-car-2-544aa41de67b48cf89f8fcc2bb06e8f4"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Old Rusty Car 2
                    </a>
                    &rdquo; by{" "}
                    <a
                      href="https://sketchfab.com/kryik1023"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Renafox
                    </a>
                    .
                  </p>
                  <p className="leading-relaxed">
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/recluse-spider-8a712f1ebaba430080a0c444899d4adc"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Recluse Spider
                    </a>
                    &rdquo; by{" "}
                    <a
                      href="https://sketchfab.com/spuma"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Borealopelta
                    </a>
                    .
                  </p>
                  <p className="leading-relaxed">
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/hoodie-black-f49c50a56e7b4d42a86d1f24d095a51b"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Hoodie Black
                    </a>
                    &rdquo; by{" "}
                    <a
                      href="https://sketchfab.com/iluapodk"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      ioptic
                    </a>{" "}
                    (CC-BY-4.0).
                  </p>
                  <p className="leading-relaxed">
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/simple-casette-8e03622c7be14f4abb24aa0c01170551"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Simple Casette
                    </a>
                    &rdquo; by{" "}
                    <a
                      href="https://sketchfab.com/S.Design101"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      S.Design101
                    </a>{" "}
                    (CC-BY-4.0).
                  </p>
                  <p className="leading-relaxed">
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/vinyl-record-1bbf5d34cae24d3d9cfa460022aaebc6"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Vinyl Record
                    </a>
                    &rdquo; by{" "}
                    <a
                      href="https://sketchfab.com/patrickmatthew"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Patrick Matthew
                    </a>{" "}
                    (CC-BY-4.0).
                  </p>
                  <p className="leading-relaxed">
                    &ldquo;
                    <a
                      href="https://sketchfab.com/3d-models/tree-stump-with-moss-66d60d67536d4d0d92474ab12231fca5"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Tree stump with moss
                    </a>
                    &rdquo; by{" "}
                    <a
                      href="https://sketchfab.com/delf295"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-white underline underline-offset-4 hover:opacity-80"
                    >
                      Delf295
                    </a>{" "}
                    (CC-BY-4.0).
                  </p>
                </div>

                <div className="space-y-1 border-t border-white/10 pt-3">
                  <div className="text-[10px] tracking-widest uppercase text-[#A6847B]">
                    Label &amp; Infrastructure
                  </div>
                  <p className="leading-relaxed">
                    Snooty Records &mdash; Jenny Rejects &amp; darcy&apos;s basement. Hosted &amp;
                    powered by Fracital Services (Snooty Services).
                  </p>
                </div>

                <div className="space-y-1 border-t border-white/10 pt-3">
                  <div className="text-[10px] tracking-widest uppercase text-[#A6847B]">
                    Typography
                  </div>
                  <p className="leading-relaxed">iNked God &amp; Instrument Serif.</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== SLIDE-OVER BAG DRAWER ==================== */}
      <AnimatePresence>
        {bagOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-auto fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end"
            onClick={() => setBagOpen(false)}
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-sm border-l border-white/15 bg-[#0F0C0B]/95 p-6 backdrop-blur-xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <h2 className="font-inked text-3xl" style={{ color: "#A6847B" }}>
                    BAG
                  </h2>
                  <button
                    onClick={() => setBagOpen(false)}
                    className="p-1 text-[#A29B95] hover:text-white cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-5 space-y-4">
                  {bag.length === 0 ? (
                    <p className="font-mono-quiet text-xs text-[#9A928C]">YOUR BAG IS EMPTY.</p>
                  ) : (
                    bag.map((line) => (
                      <div
                        key={line.id}
                        className="flex items-center justify-between gap-3 border-b border-white/10 pb-3"
                      >
                        <div className="min-w-0">
                          <div className="font-instrument text-xl text-[#F2ECE6] truncate">
                            {line.title}
                          </div>
                          <div className="font-mono-quiet text-xs text-[#9E968F]">
                            ${line.price} each
                          </div>
                        </div>
                        <div className="flex items-center gap-2 font-mono-quiet text-xs">
                          <button
                            onClick={() => updateBagQty(line.id, -1)}
                            className="h-6 w-6 rounded border border-white/20 hover:bg-white/10 cursor-pointer"
                          >
                            -
                          </button>
                          <span>{line.qty}</span>
                          <button
                            onClick={() => updateBagQty(line.id, 1)}
                            className="h-6 w-6 rounded border border-white/20 hover:bg-white/10 cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center justify-between font-mono-quiet text-sm">
                  <span className="text-[#A29B95]">TOTAL</span>
                  <span className="text-white">${totalBagPrice}</span>
                </div>
                <button
                  onClick={() => {
                    showToast("CONNECT STRIPE / SHOPIFY / BANDCAMP TO CHECKOUT");
                    setBagOpen(false);
                  }}
                  className="w-full rounded-full border border-white/25 bg-white/15 py-2.5 font-mono-quiet text-xs tracking-widest uppercase text-white hover:bg-white/25 transition-colors cursor-pointer"
                >
                  PROCEED TO CHECKOUT
                </button>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==================== TOAST ==================== */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-28 right-6 z-50 rounded-lg border border-white/15 bg-[#151110]/90 px-4 py-2 font-mono-quiet text-xs text-[#F2ECE6] backdrop-blur-md shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
