/** 画面の読み込み中（Suspense の fallback） */
export default function Loading() {
  return (
    <main className="content" aria-busy="true" style={{ paddingTop: 24 }}>
      <p className="muted" role="status">読み込み中…</p>
    </main>
  );
}
