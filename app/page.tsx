'use client';

import dynamic from 'next/dynamic';

const MapaLive = dynamic(() => import('@/components/MapaLive'), {
  ssr: false,
  loading: () => <div className="p-8 text-center">Cargando mapa de Santo Domingo...</div>,
});

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="px-6 py-4 border-b border-slate-800 flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">ReparaDORA Santo Domingo</h1>
          <p className="text-sm text-slate-400">
            Red verificada por avales (≥ 3 clientes) • Bot: <span className="text-emerald-400">@ReparaDoraSD_bot</span>
          </p>
        </div>
      </header>
      <MapaLive />
    </main>
  );
}