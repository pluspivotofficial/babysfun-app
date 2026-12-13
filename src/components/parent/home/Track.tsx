"use client";
import { useEffect, useRef } from "react";
import { trackRecordView, trackScreen } from "./track-actions";

/**
 * 画面を開いたときに screen_view を1回記録する（同じ画面のまま ?kid= などが変わっても記録しない）。
 * records を渡すと、配信済みの記録がある子の record_view も記録する（家族・子・日付ごとに1回）。
 */
export default function Track({ screen, familyId, facilityId, records, date }: {
  screen: string; familyId: string; facilityId: string; records?: string[]; date?: string;
}) {
  const done = useRef(false);
  const ids = { family_id: familyId, facility_id: facilityId };
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void trackScreen(screen, { family_id: familyId, facility_id: facilityId });
  }, [screen, familyId, facilityId]);
  const key = (records ?? []).join(",") + "|" + (date ?? "");
  const lastKey = useRef("");
  useEffect(() => {
    if (!records?.length || !date || lastKey.current === key) return;
    lastKey.current = key;
    void trackRecordView(records, date, ids);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
