import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Account from "./Account.jsx";
import Landing from "./Landing.jsx";
import App from "./App.jsx";
import { storeDemo } from "./lib/accountStorage.js";
import "./styles.css";
import "./portraits.css";
import "./intake.css";

async function start() {
  if (storeDemo) {
    const { seedMuestras, seedStoreDemo } = await import("./lib/storeDemos.js");
    seedStoreDemo(storeDemo);
    await seedMuestras(storeDemo);
  }
  createRoot(document.getElementById("root")).render(
    <StrictMode>{storeDemo
      ? <App accountAction={<a className="accountTrigger" href="/">Salir del ejemplo</a>} />
      : location.hash.startsWith("#/") || new URLSearchParams(location.search).get("vista") === "acceso"
        ? <Account /> : <Landing />}</StrictMode>
  );
}
void start();
