import { Routes, Route, NavLink } from "react-router-dom";
import HomePage from "./pages/HomePage";
import ReportPage from "./pages/ReportPage";
import MyReportsPage from "./pages/MyReportsPage";
import IncidentDetailPage from "./pages/IncidentDetailPage";
import DashboardPage from "./pages/admin/DashboardPage";
import IncidentsPage from "./pages/admin/IncidentsPage";
import StatsPage from "./pages/admin/StatsPage";
import HeatmapPage from "./pages/admin/HeatmapPage";
import HandlerWorkbenchPage from "./pages/handler/HandlerWorkbenchPage";

function App() {
  return (
    <div>
      <header className="app-header">
        <div style={{ display: "flex", alignItems: "center" }}>
          <span style={{ fontSize: "28px", marginRight: "8px" }}>🚸</span>
          <h1>斑马线隐患随手拍</h1>
          <span className="tagline">发现隐患 · 随手一拍 · 共同守护</span>
        </div>
        <nav className="nav-links">
          <NavLink to="/" end>
            首页
          </NavLink>
          <NavLink to="/report">我要上报</NavLink>
          <NavLink to="/my-reports">我的上报</NavLink>
          <NavLink to="/admin">工作台</NavLink>
          <NavLink to="/admin/incidents">隐患管理</NavLink>
          <NavLink to="/admin/heatmap">隐患热力图</NavLink>
          <NavLink to="/handler/workbench">处置人工作台</NavLink>
          <NavLink to="/admin/stats">数据统计</NavLink>
        </nav>
      </header>
      <main className="main-content">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/report" element={<ReportPage />} />
          <Route path="/my-reports" element={<MyReportsPage />} />
          <Route path="/incident/:id" element={<IncidentDetailPage />} />
          <Route path="/admin" element={<DashboardPage />} />
          <Route path="/admin/incidents" element={<IncidentsPage />} />
          <Route path="/admin/heatmap" element={<HeatmapPage />} />
          <Route path="/handler/workbench" element={<HandlerWorkbenchPage />} />
          <Route path="/admin/stats" element={<StatsPage />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
