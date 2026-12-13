/** 読み込み中（cacheComponents のため、リクエストごとの部分は Suspense の中で描く） */
export function Loading() {
  return <main className="content"><p className="muted" style={{ padding: 24 }} role="status">読み込み中…</p></main>;
}
