import { useState } from "react";
import { Header } from "./Header";

// Contenido provisional de la fase 1: sirve para comprobar clics y teclado.
export default function App() {
  const [clicks, setClicks] = useState(0);
  const [text, setText] = useState("");

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-bg font-sans text-ink">
      <Header />
      <main className="backdrop flex flex-1 flex-col items-center justify-center gap-6 px-6">
        <p className="label-mono text-muted">Prueba de interacción</p>
        <p className="text-6xl font-semibold tracking-tighter tabular-nums">{clicks}</p>
        <button
          type="button"
          onClick={() => setClicks((n) => n + 1)}
          className="rounded-full bg-white px-5 py-2 text-sm font-medium text-black transition-opacity hover:opacity-85"
        >
          Sumar
        </button>
      </main>
      <footer className="border-t border-line p-4">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Prueba de teclado"
          placeholder="Escribe aquí"
          className="w-full rounded-full border border-line bg-transparent px-4 py-2 text-sm placeholder:text-muted"
        />
      </footer>
    </div>
  );
}
