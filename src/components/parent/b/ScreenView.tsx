"use client";
import { useEffect } from "react";
import { logEvent } from "@/lib/events";

/** 画面が変わったときに screen_view を記録する（同じ画面のまま子どもや日付を変えても記録しない） */
export function ScreenView({ screen, familyId, facilityId, extra }: { screen: string; familyId: string; facilityId: string; extra?: Record<string, unknown> }) {
  useEffect(() => {
    void logEvent("screen_view", "parent", { family: familyId, screen, ...extra }, { family_id: familyId, facility_id: facilityId });
    // extra は最初の表示のときだけ使う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, familyId, facilityId]);
  return null;
}
