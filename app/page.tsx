'use client';

import dynamic from 'next/dynamic';

const MapaLive = dynamic(() => import('@/components/MapaLive'), {
  ssr: false,
  loading: () => <div className="p-8 text-center">Cargando mapa de Santo Domingo...</div>,
});

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="px-6 py-4 border-b border-slate-800 flex justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">ReparaDORA Santo Domingo</h1>
          <p className="text-sm text-slate-400">
            Red verificada por avales (≥ 3 clientes) • Bot:{' '}
            <span className="text-emerald-400">@ReparaDoraSD_bot</span>
          </p>
        </div>

        {/* QR en vivo para el jurado y asistentes */}
        <div className="hidden sm:flex items-center gap-3 bg-slate-900 border border-slate-700 rounded-xl p-2 shrink-0">
          <img
            src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=https://t.me/ReparaDoraSD_bot"
            alt="QR @ReparaDoraSD_bot"
            className="w-14 h-14 rounded bg-white p-1"
          />
          <div className="text-xs pr-2">
            <p className="font-bold text-emerald-400">¡Pruébalo en vivo!</p>
            <p className="text-slate-300">@ReparaDoraSD_bot</p>
          </div>
        </div>
      </header>
      <MapaLive />
    </main>
  );
}