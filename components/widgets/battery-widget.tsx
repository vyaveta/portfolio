"use client";

import { BatteryCharging, BatteryWarning } from "lucide-react";
import { useBattery } from "@/components/widgets/use-battery";

export default function BatteryWidget({ compact = false }: { compact?: boolean }) {
  const battery = useBattery();

  const level = battery?.level;
  const tone = level !== undefined && level <= 20 ? "low" : "normal";
  const message = battery ? battery.charging ? "Charging" : level! <= 20 ? "Low battery" : "On battery" : "Status unavailable";

  return (
    <section className={`widget-card battery-widget${compact ? " compact" : ""}`} aria-label="Battery status">
      <div className="battery-glyph" aria-hidden="true"><span style={{ width: `${level ?? 0}%` }} className={tone} /><i /></div>
      <div className="battery-copy"><strong>{level === undefined ? "—" : `${level}%`}</strong><small>{message}</small></div>
      {battery?.charging && <BatteryCharging size={16} className="battery-charging" aria-label="Charging" />}
      {level !== undefined && level <= 20 && <BatteryWarning size={16} className="battery-warning" aria-label="Low battery" />}
    </section>
  );
}
