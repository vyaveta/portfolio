"use client";

import { useEffect, useState } from "react";

type BatteryManager = {
  level: number;
  charging: boolean;
  addEventListener: (event: string, listener: () => void) => void;
  removeEventListener: (event: string, listener: () => void) => void;
};
type BatteryNavigator = Navigator & { getBattery?: () => Promise<BatteryManager> };

export type BatteryState = { level: number; charging: boolean };

/** The device's battery, in percent, where the browser shares it (Chromium does; Safari and Firefox don't). */
export function useBattery(): BatteryState | null {
  const [battery, setBattery] = useState<BatteryState | null>(null);

  useEffect(() => {
    let manager: BatteryManager | null = null;
    let active = true;
    const update = () => {
      if (manager && active) setBattery({ level: Math.round(manager.level * 100), charging: manager.charging });
    };
    (navigator as BatteryNavigator).getBattery?.().then((result) => {
      if (!active) return;
      manager = result;
      update();
      manager.addEventListener("levelchange", update);
      manager.addEventListener("chargingchange", update);
    }).catch(() => setBattery(null));
    return () => {
      active = false;
      manager?.removeEventListener("levelchange", update);
      manager?.removeEventListener("chargingchange", update);
    };
  }, []);

  return battery;
}
