import { useRoute } from "./hooks/useRoute.js";
import { useTheme } from "./hooks/useTheme.js";
import HuanucoPage from "./pages/HuanucoPage.jsx";
import ViewerPage from "./viewer/ViewerPage.jsx";

// Two pages: the quipu viewer (always mounted, so its 3D scene survives) and the Huánuco comparison drawn over it.
export default function App() {
  const route = useRoute();
  const theme = useTheme();
  return (
    <>
      <ViewerPage route={route} dark={theme.dark} onToggleTheme={theme.toggle} />
      {route.page === "huanuco" && <HuanucoPage dark={theme.dark} onToggleTheme={theme.toggle} />}
    </>
  );
}
