"use client";

import React, { useRef } from "react";
import { RadioHighway, type RadioDriveState } from "./RadioHighway";
import { MiataNardiInterior } from "./MiataNardiInterior";

/**
 * Unified Snooty Radio 3D experience (/radio):
 * Combines the zero-allocation procedural red-moon highway treadmill with the
 * 2003 Mazda MX-5 Miata (NB2) Nardi Torino trim passenger-seat cabin.
 */
export function SnootyRadioScene() {
  const driveStateRef = useRef<RadioDriveState>({
    travel: 0,
    speed: 24,
    steerAngle: 0,
    roadRoll: 0,
    bobY: 0,
  });

  return (
    <group>
      <RadioHighway driveStateRef={driveStateRef} />
      <MiataNardiInterior driveStateRef={driveStateRef} />
    </group>
  );
}
