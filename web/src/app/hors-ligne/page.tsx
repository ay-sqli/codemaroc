import { Offline } from "./Offline";

export const metadata = { title: "Hors ligne — Code Maroc" };

/** Servie par le service worker quand une page jamais ouverte est demandée sans réseau. */
export default function HorsLignePage() {
  return <Offline />;
}
