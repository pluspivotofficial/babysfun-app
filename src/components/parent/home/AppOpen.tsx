"use client";
import { useEffect } from "react";
import { trackAppOpen } from "./track-actions";

/** app_open をブラウザのセッションごとに1回だけ記録する */
export default function AppOpen({ familyId, facilityId }: { familyId: string; facilityId: string }) {
  useEffect(() => {
    const key = `ouchi_open_${familyId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* プライベートモードなど */ }
    void trackAppOpen({ family_id: familyId, facility_id: facilityId });
  }, [familyId, facilityId]);
  return null;
}
