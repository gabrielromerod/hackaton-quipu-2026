import { createRoot } from "react-dom/client";
import { QuipuScene } from "./adapters/three/QuipuScene.js";
import { createQuipuApi } from "./adapters/http/quipuApi.js";
import { createThemeStore } from "./adapters/storage/themeStore.js";
import "./styles/index.css";
import App from "./ui/App.jsx";
import { ServicesProvider } from "./ui/services.jsx";

// The composition root: the only place that names concrete adapters.
const services = {
  api: createQuipuApi(),
  themeStore: createThemeStore(),
  createScene: (canvas, on) => new QuipuScene(canvas, on),
};

createRoot(document.getElementById("root")).render(
  <ServicesProvider value={services}>
    <App />
  </ServicesProvider>,
);
