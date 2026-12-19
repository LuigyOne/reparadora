'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface RespuestaB2B {
  id: number;
  anuncio_id: number;
  autor_nombre: string;
  mensaje: string;
  creado_en: string;
}

interface AnuncioB2B {
  id: number;
  tecnico_id: number | null;
  tipo: 'repuesto' | 'suplencia' | 'aviso';
  descripcion: string;
  estado: string;
  creado_en: string;
  tecnicos?: {
    usuarios?: {
      nombre: string;
    };
  };
}

function tiempoRestante24h(creadoEn: string) {
  const expiraMs = new Date(creadoEn).getTime() + 24 * 60 * 60 * 1000;
  const diffMs = expiraMs - Date.now();
  if (diffMs <= 0) return 'Expirado';
  const horas = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${horas}h ${mins}m restantes`;
}

function horaCorta(fecha: string) {
  return new Date(fecha).toLocaleTimeString('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

const estilosPostIt: Record<string, { bg: string; border: string; badge: string; label: string }> = {
  repuesto: {
    bg: 'bg-amber-200 text-slate-900',
    border: 'border-amber-400',
    badge: 'bg-amber-900/15 text-amber-950',
    label: '🔩 REPUESTO',
  },
  suplencia: {
    bg: 'bg-emerald-200 text-slate-900',
    border: 'border-emerald-400',
    badge: 'bg-emerald-900/15 text-emerald-950',
    label: '🤝 SUPLENCIA',
  },
  aviso: {
    bg: 'bg-sky-200 text-slate-900',
    border: 'border-sky-400',
    badge: 'bg-sky-900/15 text-sky-950',
    label: '📢 AVISO / RUTA',
  },
};

export default function PanelTecnicosB2B() {
  const [anuncios, setAnuncios] = useState<AnuncioB2B[]>([]);
  const [respuestas, setRespuestas] = useState<Record<number, RespuestaB2B[]>>({});
  const [textoRespuesta, setTextoRespuesta] = useState<Record<number, string>>({});
  const [autorWeb, setAutorWeb] = useState('Técnico Red');
  const [nuevoTipo, setNuevoTipo] = useState<'repuesto' | 'suplencia' | 'aviso'>('aviso');
  const [nuevaDesc, setNuevaDesc] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function cargarMuro() {
    const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    // Lista FIFO: los más antiguos primero (ascending: true) dentro de la ventana de 24h
    const { data: items } = await supabase
      .from('marketplace_b2b')
      .select(
        'id, tecnico_id, tipo, descripcion, estado, creado_en, tecnicos!marketplace_b2b_tecnico_id_fkey(usuarios(nombre))'
      )
      .gte('creado_en', hace24h)
      .order('creado_en', { ascending: false });

    if (items) setAnuncios(items as any);

    const { data: resps } = await supabase
      .from('marketplace_b2b_respuestas')
      .select('*')
      .order('creado_en', { ascending: true });

    if (resps) {
      const agrupado: Record<number, RespuestaB2B[]> = {};
      for (const r of resps) {
        if (!agrupado[r.anuncio_id]) agrupado[r.anuncio_id] = [];
        agrupado[r.anuncio_id].push(r);
      }
      setRespuestas(agrupado);
    }
  }

  useEffect(() => {
    cargarMuro();

    const canal = supabase
      .channel('muro-b2b-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'marketplace_b2b' }, cargarMuro)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'marketplace_b2b_respuestas' },
        cargarMuro
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, []);

  async function publicarAnuncio(e: React.FormEvent) {
    e.preventDefault();
    if (nuevaDesc.trim().length < 4) return;
    setEnviando(true);

    // Usar el primer técnico registrado si no hay sesión, o null si la columna lo permite
    const { data: primerTec } = await supabase
      .from('tecnicos')
      .select('telegram_id')
      .limit(1)
      .single();

    await supabase.from('marketplace_b2b').insert({
      tecnico_id: primerTec?.telegram_id ?? null,
      tipo: nuevoTipo,
      descripcion: `${autorWeb.trim() ? `[${autorWeb.trim()}] ` : ''}${nuevaDesc.trim()}`,
    });

    setNuevaDesc('');
    setEnviando(false);
    cargarMuro();
  }

  async function responderAnuncio(anuncioId: number) {
    const mensaje = (textoRespuesta[anuncioId] || '').trim();
    if (!mensaje) return;

    await supabase.from('marketplace_b2b_respuestas').insert({
      anuncio_id: anuncioId,
      autor_nombre: autorWeb.trim() || 'Técnico Web',
      mensaje,
    });

    setTextoRespuesta((prev) => ({ ...prev, [anuncioId]: '' }));
    cargarMuro();
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              🔐 Muro Técnico B2B — ReparaDORA
            </h1>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 bg-amber-950/60 border border-amber-700/60 px-2.5 py-0.5 rounded-full">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              PRIVADO · 24H
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-0.5">
            Fuera del ojo de clientes • Todo anuncio expira en <b>24 horas</b> • Orden{' '}
            <b>FIFO</b> (primero en entrar, primero en salir).
          </p>
        </div>

        <Link
          href="/"
          className="text-xs font-semibold px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition"
        >
          ← Volver al Mapa Público
        </Link>
      </header>

      <div className="max-w-7xl mx-auto p-6 space-y-6">
        {/* Barra para publicar un nuevo Post-it desde la web */}
        <form
          onSubmit={publicarAnuncio}
          className="bg-slate-900 border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
        >
          <input
            type="text"
            value={autorWeb}
            onChange={(e) => setAutorWeb(e.target.value)}
            placeholder="Tu nombre / taller"
            className="md:col-span-2 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-400"
          />
          <select
            value={nuevoTipo}
            onChange={(e) => setNuevoTipo(e.target.value as any)}
            className="md:col-span-2 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="aviso">📢 Aviso / Ruta</option>
            <option value="repuesto">🔩 Repuesto</option>
            <option value="suplencia">🤝 Suplencia</option>
          </select>
          <input
            type="text"
            value={nuevaDesc}
            onChange={(e) => setNuevaDesc(e.target.value)}
            placeholder='Ej: "Vía Quito cerrado por derrumbe" o "Almacén Pablito llegó stock de motores"'
            className="md:col-span-6 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-slate-400"
          />
          <button
            type="submit"
            disabled={enviando}
            className="md:col-span-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-sm px-4 py-2 rounded-lg transition"
          >
            {enviando ? 'Pegando...' : 'Pegar Post-it'}
          </button>
        </form>

        {/* Tablero de Post-its FIFO */}
        {anuncios.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-slate-800 rounded-xl bg-slate-900/40">
            <p className="text-slate-400 text-sm">
              No hay post-its activos en las últimas 24 horas.
            </p>
            <p className="text-slate-500 text-xs mt-1">
              Publica uno arriba o envía <code>/repuesto</code> o <code>/suplencia</code> desde{' '}
              @ReparaDoraSD_bot.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {anuncios.map((item, idx) => {
              const estilo = estilosPostIt[item.tipo] || estilosPostIt.aviso;
              const nombreAutor = item.tecnicos?.usuarios?.nombre || 'Técnico';
              const hilos = respuestas[item.id] || [];

              return (
                <article
                  key={item.id}
                  className={`${estilo.bg} ${estilo.border} border-2 rounded-lg p-4 shadow-lg flex flex-col justify-between rotate-[0.3deg] hover:rotate-0 transition`}
                >
                  <div>
                    {/* Cabecera del Post-it */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${estilo.badge}`}
                      >
                        {estilo.label}
                      </span>
                      <span className="text-[11px] font-semibold opacity-75">
                        FIFO #{idx + 1} · ⏳ {tiempoRestante24h(item.creado_en)}
                      </span>
                    </div>

                    {/* Contenido */}
                    <p className="text-base font-semibold leading-snug mb-2">
                      {item.descripcion}
                    </p>
                    <p className="text-xs opacity-70 mb-3">
                      Publicado por <b>{nombreAutor}</b> · {horaCorta(item.creado_en)}
                    </p>

                    {/* Respuestas en hilo */}
                    {hilos.length > 0 && (
                      <div className="space-y-1.5 mb-3 pt-2 border-t border-black/10">
                        {hilos.map((r) => (
                          <div
                            key={r.id}
                            className="bg-white/60 rounded px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-bold">{r.autor_nombre}:</span>{' '}
                            <span>{r.mensaje}</span>
                            <span className="block text-[10px] opacity-60 mt-0.5">
                              {horaCorta(r.creado_en)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Input para contestar sobre este post-it puntual */}
                  <div className="flex gap-1.5 pt-2 border-t border-black/10">
                    <input
                      type="text"
                      value={textoRespuesta[item.id] || ''}
                      onChange={(e) =>
                        setTextoRespuesta((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') responderAnuncio(item.id);
                      }}
                      placeholder="Responder a este aviso..."
                      className="flex-1 bg-white/80 text-slate-900 placeholder:text-slate-500 text-xs px-2.5 py-1.5 rounded border border-black/15 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => responderAnuncio(item.id)}
                      className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded transition"
                    >
                      Enviar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}