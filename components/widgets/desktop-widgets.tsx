import BatteryWidget from "@/components/widgets/battery-widget";
import CalendarWidget from "@/components/widgets/calendar-widget";
import ClockWidget from "@/components/widgets/clock-widget";
import WeatherWidget from "@/components/widgets/weather-widget";
import type { AppId } from "@/constants/apps";

export default function DesktopWidgets({ onOpenApp }: { onOpenApp?: (id: AppId) => void }) {
  return (
    <div className="desktop-widget-grid" aria-label="Desktop widgets">
      <CalendarWidget compact onOpen={onOpenApp && (() => onOpenApp("calendar"))} />
      <ClockWidget compact />
      <WeatherWidget compact />
      <BatteryWidget compact />
    </div>
  );
}
