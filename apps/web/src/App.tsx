import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout, NavBridge, RequireRecord } from "./components/Layout";
import { Landing } from "./pages/Landing";
import { AddPapers } from "./pages/AddPapers";
import { Working } from "./pages/Working";
import { Summary } from "./pages/Summary";
import { Home } from "./pages/Home";
import { Medicines } from "./pages/Medicines";
import { Ask } from "./pages/Ask";
import { Help } from "./pages/Help";
import { NotFound } from "./pages/NotFound";
import { Connect } from "./pages/Connect";

export function App() {
  return (
    <>
      <NavBridge />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<AppLayout />}>
          <Route path="/add" element={<AddPapers />} />
          <Route path="/working" element={<Working />} />
          <Route path="/connect" element={<Connect />} />
          <Route path="/summary" element={<RequireRecord><Summary /></RequireRecord>} />
          <Route path="/home" element={<RequireRecord><Home /></RequireRecord>} />
          <Route path="/medicines" element={<RequireRecord><Medicines /></RequireRecord>} />
          <Route path="/ask" element={<RequireRecord><Ask /></RequireRecord>} />
          <Route path="/help" element={<RequireRecord><Help /></RequireRecord>} />
          <Route path="/today" element={<Navigate to="/home" replace />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </>
  );
}
