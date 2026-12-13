import { LoginForm } from "@/components/admin/LoginForm";

export default function AdminLogin() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div className="card" style={{ width: 380 }}>
        <div><div className="sub">Sketchbook 管理画面</div><h1 style={{ margin: "2px 0 0", fontSize: 22 }}>おうちごはん</h1></div>
        <LoginForm />
      </div>
    </div>
  );
}
