import { useRoute } from "./hooks/useRoute.js";
import { useTheme } from "./hooks/useTheme.js";
import ArchitecturePage from "./pages/ArchitecturePage.jsx";
import HuanucoPage from "./pages/HuanucoPage.jsx";
import ViewerPage from "./viewer/ViewerPage.jsx";

// Three pages: the quipu viewer (always mounted, so its 3D scene survives), Huánuco comparison, and Architecture.
export default function App() {
  const route = useRoute();
  const theme = useTheme();
  return (
    <>
      <ViewerPage route={route} dark={theme.dark} onToggleTheme={theme.toggle} />
      {route.page === "huanuco" && (
        <HuanucoPage dark={theme.dark} onToggleTheme={theme.toggle} initialKey={route.huanucoKey} />
      )}
      {route.page === "architecture" && <ArchitecturePage dark={theme.dark} onToggleTheme={theme.toggle} />}
    </>
  );
}
