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

export default function MapaLive() {
  const [tecnicos, setTecnicos] = useState<TecnicoMap[]>([]);
  const [solicitudes, setSolicitudes] = useState<any[]>([]);

  async function cargarDatos() {
    const { data: tecs } = await supabase
      .from('tecnicos')
      .select('telegram_id, especialidades, avales_count, certificado, rating, usuarios(nombre, lat, lng, telefono)');
    if (tecs) setTecnicos(tecs as any);

    const { data: sols } = await supabase
      .from('solicitudes')
      .select('*')
      .order('creado_en', { ascending: false })
      .limit(5);
    if (sols) setSolicitudes(sols);
  }

  useEffect(() => {
    cargarDatos();

    const canal = supabase
      .channel('reparadora-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tecnicos' }, cargarDatos)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'solicitudes' }, cargarDatos)
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4 h-[85vh]">
      {/* Mapa de Santo Domingo */}
      <div className="lg:col-span-2 rounded-xl overflow-hidden border border-slate-700 shadow-lg">
        <MapContainer
          center={[-0.253, -79.175]}
          zoom={13}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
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
                    <p>{t.certificado ? '✅ Certificado' : '⏳ En verificación'} ({t.avales_count}/3 avales)</p>
                    <p className="text-xs text-slate-600">{t.especialidades?.join(', ')}</p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
        </MapContainer>
      </div>

      {/* Feed en tiempo real */}
      <div className="bg-slate-900 text-slate-100 rounded-xl p-4 border border-slate-700 overflow-y-auto">
        <h2 className="text-lg font-bold mb-3">Actividad en Vivo — ReparaDORA</h2>
        <div className="space-y-3">
          {solicitudes.length === 0 ? (
            <p className="text-sm text-slate-400">Esperando reportes desde @ReparaDoraSD_bot...</p>
          ) : (
            solicitudes.map((s) => (
              <div key={s.id} className="p-3 rounded-lg bg-slate-800 border border-slate-700">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs font-semibold uppercase text-emerald-400">
                    {s.electrodomestico || 'Diagnóstico'}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-700">
                    {s.urgencia}
                  </span>
                </div>
                <p className="text-sm">{s.descripcion}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}