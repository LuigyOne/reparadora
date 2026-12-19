'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface TecnicoMap {
  telegram_id: number;
  especialidades: string[];
  avales_count: number;
  certificado: boolean;
  rating: number;
  usuarios: {
    nombre: string;
    lat: number;
    lng: number;
    telefono: string | null;
  };
}

function tiempoRelativo(fecha?: string) {
  if (!fecha) return 'Sin registros';
  const diffMin = Math.max(
    0,
    Math.floor((Date.now() - new Date(fecha).getTime()) / 60000)
  );
  if (diffMin < 1) return 'Hace segundos';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `Hace ${diffHrs} h`;
  return `Hace ${Math.floor(diffHrs / 24)} d`;
}

export default function MapaLive() {
  const [tecnicos, setTecnicos] = useState<TecnicoMap[]>([]);
  const [solicitudes, setSolicitudes] = useState<any[]>([]);
  const [totalSolicitudes, setTotalSolicitudes] = useState<number>(0);

  async function cargarDatos() {
    const { data: tecs } = await supabase
      .from('tecnicos')
      .select(
        'telegram_id, especialidades, avales_count, certificado, rating, usuarios(nombre, lat, lng, telefono)'
      );
    if (tecs) setTecnicos(tecs as any);

    const { data: sols, count } = await supabase
      .from('solicitudes')
      .select('*', { count: 'exact' })
      .order('creado_en', { ascending: false })
      .limit(10);
    if (sols) setSolicitudes(sols);
    if (typeof count === 'number') setTotalSolicitudes(count);
  }

  useEffect(() => {
    cargarDatos();

    const canal = supabase
      .channel('reparadora-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tecnicos' },
        cargarDatos
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'solicitudes' },
        cargarDatos
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calificaciones' },
        cargarDatos
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, []);

  const certificados = tecnicos.filter((t) => t.certificado).length;
  const enVerificacion = tecnicos.filter((t) => !t.certificado).length;
  const ultimaSolicitud = solicitudes[0];

  const podio = [...tecnicos]
    .filter((t) => t.certificado)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.avales_count - a.avales_count)
    .slice(0, 3);
  const medallas = ['🥇', '🥈', '🥉'];

  return (
    <div className="flex flex-col gap-4 p-4 h-[88vh]">
      {/* Barra de KPIs en vivo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow">
          <p className="text-xs text-slate-400">Técnicos certificados</p>
          <p className="text-2xl font-bold text-emerald-400">{certificados}</p>
          <p className="text-[11px] text-slate-500">Con ≥ 3 avales reales</p>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow">
          <p className="text-xs text-slate-400">En verificación</p>
          <p className="text-2xl font-bold text-amber-400">{enVerificacion}</p>
          <p className="text-[11px] text-slate-500">Pendientes de avales</p>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow">
          <p className="text-xs text-slate-400">Solicitudes registradas</p>
          <p className="text-2xl font-bold text-sky-400">{totalSolicitudes}</p>
          <p className="text-[11px] text-slate-500">Actualización en vivo</p>
        </div>

        <div className="bg-slate-900 border border-slate-700 rounded-xl p-3 shadow">
          <p className="text-xs text-slate-400">Última solicitud</p>
          <p className="text-lg font-bold text-white uppercase truncate">
            {ultimaSolicitud?.electrodomestico || '—'}
          </p>
          <p className="text-[11px] text-slate-500">
            {tiempoRelativo(ultimaSolicitud?.creado_en)}
          </p>
        </div>
      </div>

      {/* Mapa + Feed en tiempo real */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-0">
        {/* Mapa de Santo Domingo */}
        <div className="lg:col-span-2 flex flex-col gap-2 min-h-[320px]">
          <div className="flex-1 rounded-xl overflow-hidden border border-slate-700 shadow-lg">
            <MapContainer
              center={[-0.253, -79.175]}
              zoom={13}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              {tecnicos
                .filter((t) => t.usuarios?.lat && t.usuarios?.lng)
                .map((t) => (
                  <CircleMarker
                    key={t.telegram_id}
                    center={[t.usuarios.lat, t.usuarios.lng]}
                    radius={t.certificado ? 10 : 7}
                    pathOptions={{
                      color: t.certificado ? '#16a34a' : '#eab308',
                      fillColor: t.certificado ? '#22c55e' : '#facc15',
                      fillOpacity: 0.85,
                    }}
                  >
                    <Popup>
                      <div className="text-sm">
                        <p className="font-bold">{t.usuarios.nombre}</p>
                        <p>
                          {t.certificado ? '✅ Certificado' : '⏳ En verificación'}{' '}
                          ({t.avales_count}/3 avales)
                        </p>
                        <p className="font-semibold text-amber-600">
                          ⭐ {Number(t.rating || 0).toFixed(1)} / 5
                        </p>
                        <p className="text-xs text-slate-600">
                          {t.especialidades?.join(', ')}
                        </p>
                      </div>
                    </Popup>
                  </CircleMarker>
                ))}
            </MapContainer>
          </div>

          {/* Leyenda rápida */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 px-1">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              Técnico certificado (≥ 3 avales)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
              En verificación (&lt; 3 avales)
            </span>
          </div>
        </div>

        {/* Feed en tiempo real */}
        <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-slate-700 overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Actividad en Vivo — ReparaDORA</h2>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 bg-emerald-950/60 border border-emerald-700/60 px-2 py-0.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              EN VIVO
            </span>
          </div>

          {/* Podio Top 3 Técnicos */}
          <div className="mb-4 p-3 rounded-lg bg-slate-800/90 border border-amber-500/40">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-400 mb-2">
              🏆 Podio de Técnicos (Top 3)
            </p>
            <div className="space-y-1.5">
              {podio.length === 0 ? (
                <p className="text-xs text-slate-400">Sin técnicos certificados aún.</p>
              ) : (
                podio.map((t, idx) => (
                  <div
                    key={t.telegram_id}
                    className="flex items-center justify-between text-xs bg-slate-900/70 px-2.5 py-1.5 rounded border border-slate-700"
                  >
                    <span className="font-medium truncate">
                      {medallas[idx]} {t.usuarios?.nombre || 'Técnico'}
                    </span>
                    <span className="text-amber-400 font-bold whitespace-nowrap ml-2">
                      ⭐ {Number(t.rating || 0).toFixed(1)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-3">
            {solicitudes.length === 0 ? (
              <p className="text-sm text-slate-400">
                Esperando reportes desde @ReparaDoraSD_bot...
              </p>
            ) : (
              solicitudes.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-lg bg-slate-800 border border-slate-700"
                >
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs font-semibold uppercase text-emerald-400">
                      {s.electrodomestico || 'Diagnóstico'}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-700">
                      {s.urgencia}
                    </span>
                  </div>
                  <p className="text-sm">{s.descripcion}</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {tiempoRelativo(s.creado_en)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}