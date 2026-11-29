import { createContext, useContext } from "react";

// The composition point of the UI: components ask for ports (application/ports.js) here instead of importing adapters.
// main.jsx provides the real ones; a test can provide fakes.
const ServicesContext = createContext(null);

export const ServicesProvider = ServicesContext.Provider;

export function useServices() {
  const services = useContext(ServicesContext);
  if (!services) throw new Error("useServices needs a ServicesProvider (see main.jsx)");
  return services;
}
