import { useApp } from "./context/AppState.jsx";
import Sidebar from "./components/Sidebar.jsx";
import TabBar from "./components/TabBar.jsx";
import FileUploader from "./components/FileUploader.jsx";
import CodeEditor from "./components/CodeEditor.jsx";
import AIChat from "./components/AIChat.jsx";
import StatusBar from "./components/StatusBar.jsx";

/**
 * DexForge single-window dashboard.
 *
 * Three core zones + a status bar:
 *   ┌───────────┬──────────────────────────┬───────────┐
 *   │  Sidebar  │   TabBar                 │  AIChat   │
 *   │ (tree)    ├──────────────────────────┤ (Ollama)  │
 *   │           │   Upload / CodeEditor     │           │
 *   ├───────────┴──────────────────────────┴──────────┤
 *   │                   StatusBar                      │
 *   └──────────────────────────────────────────────────┘
 */
export default function App() {
  const { centerTab } = useApp();

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-dex-bg">
      <div className="flex min-h-0 flex-1">
        {/* Left: project file tree */}
        <Sidebar />

        {/* Center: tabbed upload / editor */}
        <main className="flex min-w-0 flex-1 flex-col">
          <TabBar />
          <div className="min-h-0 flex-1 overflow-hidden bg-dex-bg">
            {centerTab === "upload" ? <FileUploader /> : <CodeEditor />}
          </div>
        </main>

        {/* Right: AI explainer */}
        <AIChat />
      </div>

      {/* Bottom: status */}
      <StatusBar />
    </div>
  );
}
