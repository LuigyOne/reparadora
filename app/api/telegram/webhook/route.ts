import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const TELEGRAM_API = `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

async function sendMessage(chatId: number, text: string, extra: Record<string, any> = {}) {
  await fetch(`${TELEGRAM_API}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      ...extra,
    }),
  });
}

async function clasificarFallaConIA(texto: string) {
  const textoLower = texto.toLowerCase();
  let electroFallback = 'lavadora';
  if (textoLower.includes('refrig') || textoLower.includes('nevera') || textoLower.includes('hielo') || textoLower.includes('enfr')) {
    electroFallback = 'refrigeradora';
  } else if (textoLower.includes('secad')) {
    electroFallback = 'secadora';
  } else if (textoLower.includes('cocina') || textoLower.includes('hornilla') || textoLower.includes('gas')) {
    electroFallback = 'cocina';
  } else if (textoLower.includes('aire') || textoLower.includes('ac')) {
    electroFallback = 'aire_acondicionado';
  } else if (textoLower.includes('microond')) {
    electroFallback = 'microondas';
  } else if (textoLower.includes('licuad')) {
    electroFallback = 'licuadora';
  }

  const fallback = {
    electrodomestico: electroFallback,
    posible_falla: 'Revisión técnica general requerida',
    urgencia: 'media',
  };

  if (!GEMINI_API_KEY) return fallback;

  const modelos = [
    'gemini-2.5-flash',
    'gemini-2.0-flash',
    'gemini-1.5-flash-latest',
  ];

  const prompt = `Eres un asistente técnico de línea blanca (ReparaDORA) en Ecuador.
Clasifica este problema de un cliente en JSON estricto sin markdown:
"${texto}"

Devuelve exactamente estas llaves:
- electrodomestico: uno de ["lavadora", "secadora", "refrigeradora", "congelador", "aire_acondicionado", "cocina", "horno", "microondas", "licuadora"]
- posible_falla: explicación corta en 1 frase
- urgencia: "baja", "media" o "alta"`;

  for (const modelo of modelos) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );

      if (!res.ok) {
        console.warn(`Modelo ${modelo} falló (HTTP ${res.status}), probando el siguiente...`);
        continue;
      }

      const data = await res.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!raw) continue;

      const parsed = JSON.parse(raw);
      return {
        electrodomestico: parsed.electrodomestico || fallback.electrodomestico,
        posible_falla: parsed.posible_falla || fallback.posible_falla,
        urgencia: parsed.urgencia || fallback.urgencia,
      };
    } catch (e) {
      console.warn(`Error con ${modelo}, probando siguiente:`, e);
    }
  }

  return fallback;
}

export async function POST(req: Request) {
  try {
    const update = await req.json();
    const message = update.message;
    if (!message) return NextResponse.json({ ok: true });

    const chatId = message.chat.id;
    const from = message.from;
    const text = message.text?.trim() || '';

    // 1. Registrar/actualizar usuario automáticamente en Supabase
    await supabase.from('usuarios').upsert(
      {
        telegram_id: from.id,
        username: from.username || null,
        nombre: [from.first_name, from.last_name].filter(Boolean).join(' ') || 'Usuario',
      },
      { onConflict: 'telegram_id' }
    );

    // 2. Comando /start (con o sin enlace profundo de aval)
    if (text.startsWith('/start')) {
      const parts = text.split(' ');
      if (parts[1] && parts[1].startsWith('aval_')) {
        const tecnicoId = Number(parts[1].replace('aval_', ''));
        if (tecnicoId === from.id) {
          await sendMessage(chatId, 'No puedes auto-avalarte. Comparte este enlace con un cliente real.');
          return NextResponse.json({ ok: true });
        }

        const { error } = await supabase.from('avales').insert({
          tecnico_id: tecnicoId,
          cliente_id: from.id,
          comentario: 'Aval verificado vía Telegram',
        });

        if (error) {
          await sendMessage(chatId, 'Ya habías avalado a este técnico o el enlace no es válido.');
        } else {
          await sendMessage(
            chatId,
            '¡Gracias por tu respaldo! Tu aval ha sido registrado en el grafo de confianza de <b>ReparaDORA</b>.'
          );
          const { data: tec } = await supabase
            .from('tecnicos')
            .select('avales_count, certificado')
            .eq('telegram_id', tecnicoId)
            .single();

          if (tec) {
            const msg = tec.certificado
              ? `¡Felicidades! Ya alcanzaste <b>${tec.avales_count}/3 avales</b>. Tu perfil ahora está <b>CERTIFICADO</b> y visible en el mapa de Santo Domingo.`
              : `Recibiste un nuevo aval. Progreso actual: <b>${tec.avales_count}/3 avales</b> para certificarte.`;
            await sendMessage(tecnicoId, msg);
          }
        }
        return NextResponse.json({ ok: true });
      }

      await sendMessage(
        chatId,
        `¡Hola <b>${from.first_name}</b>! Bienvenido a <b>ReparaDORA Santo Domingo</b>.\n\n` +
          `<b>¿Qué necesitas hoy?</b>\n` +
          `• Escríbeme la falla de tu equipo (ej: <i>"mi lavadora no centrifuga"</i>) y nuestra IA te diagnosticará.\n` +
          `• Califica a un técnico (ej: <i>"Carlos 5 estrellas"</i>).\n` +
          `• Envía /tecnico si quieres registrarte o ver tu enlace para conseguir tus 3 avales.`
      );
      return NextResponse.json({ ok: true });
    }

    // 3. Comando /tecnico (Perfil y enlace de avales)
    if (text === '/tecnico') {
      await supabase.from('tecnicos').upsert(
        {
          telegram_id: from.id,
          especialidades: ['lavadora', 'refrigeradora'],
          descripcion: 'Técnico registrado vía Telegram',
        },
        { onConflict: 'telegram_id' }
      );

      const { data: tec } = await supabase
        .from('tecnicos')
        .select('avales_count, certificado')
        .eq('telegram_id', from.id)
        .single();

      const botUser = process.env.TELEGRAM_BOT_USERNAME || 'ReparaDoraSD_bot';
      const linkAval = `https://t.me/${botUser}?start=aval_${from.id}`;

      await sendMessage(
        chatId,
        `<b>Tu Perfil Técnico ReparaDORA</b>\n` +
          `Estado: ${tec?.certificado ? '✅ CERTIFICADO' : '⏳ En verificación'}\n` +
          `Avales: <b>${tec?.avales_count ?? 0}/3</b>\n\n` +
          `Comparte este enlace con 3 clientes anteriores para que te avalen:\n${linkAval}\n\n` +
          `<b>🔐 Zona Privada B2B (solo técnicos):</b>\n` +
          `• <code>/repuesto detalle</code> — pedir un repuesto\n` +
          `• <code>/suplencia detalle</code> — ceder un cliente\n` +
          `• <code>/aviso detalle</code> — alertas de ruta o stock\n` +
          `• <code>/muro</code> — ver pedidos abiertos (24h FIFO)`
      );
      return NextResponse.json({ ok: true });
    }

    // 3.5 Marketplace B2B privado (solo técnicos registrados)
    if (
      text.startsWith('/repuesto') ||
      text.startsWith('/suplencia') ||
      text.startsWith('/aviso') ||
      text === '/muro'
    ) {
      const { data: esTecnico } = await supabase
        .from('tecnicos')
        .select('telegram_id, certificado')
        .eq('telegram_id', from.id)
        .single();

      if (!esTecnico) {
        await sendMessage(
          chatId,
          '🔒 Esta zona es exclusiva para técnicos registrados en <b>ReparaDORA</b>. Envía /tecnico para crear tu perfil.'
        );
        return NextResponse.json({ ok: true });
      }

      const iconosB2B: Record<string, string> = {
        repuesto: '🔩',
        suplencia: '🤝',
        aviso: '📢',
      };

      // Ver muro privado de necesidades B2B (últimas 24h, orden FIFO)
      if (text === '/muro') {
        const hace24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: items } = await supabase
          .from('marketplace_b2b')
          .select('id, tipo, descripcion, creado_en, tecnicos!marketplace_b2b_tecnico_id_fkey(usuarios(nombre))')
          .eq('estado', 'abierto')
          .gte('creado_en', hace24h)
          .order('creado_en', { ascending: true })
          .limit(10);

        if (!items || items.length === 0) {
          await sendMessage(chatId, 'No hay anuncios B2B activos en las últimas 24 horas.');
          return NextResponse.json({ ok: true });
        }

        let muroMsg = `<b>🔐 Muro Privado B2B (24h · FIFO)</b>\n\n`;
        for (const item of items) {
          const icono = iconosB2B[item.tipo] || '📢';
          const autor = (item as any).tecnicos?.usuarios?.nombre || 'Técnico';
          muroMsg += `${icono} <b>#${item.id} [${item.tipo.toUpperCase()}]</b> — ${autor}\n${item.descripcion}\n\n`;
        }
        muroMsg += `🌐 Panel de post-its: https://reparadora.vercel.app/tecnicos`;
        await sendMessage(chatId, muroMsg);
        return NextResponse.json({ ok: true });
      }

      // Publicar repuesto, suplencia o aviso y notificar a otros técnicos
      const matchCmd = text.match(/^\/(repuesto|suplencia|aviso)\s*/i);
      const tipo = (matchCmd?.[1]?.toLowerCase() || 'aviso') as 'repuesto' | 'suplencia' | 'aviso';
      const descripcion = text.replace(/^\/(repuesto|suplencia|aviso)\s*/i, '').trim();

      if (descripcion.length < 4) {
        const ejemplos: Record<string, string> = {
          repuesto: 'bomba de desagüe LG 16kg',
          suplencia: 'refrigeradora en Av. Chone hoy 4pm',
          aviso: 'Vía Quito cerrado por derrumbe',
        };
        await sendMessage(
          chatId,
          `Escribe el detalle después del comando.\nEjemplo:\n<code>/${tipo} ${ejemplos[tipo]}</code>`
        );
        return NextResponse.json({ ok: true });
      }

      const { data: nuevo } = await supabase
        .from('marketplace_b2b')
        .insert({
          tecnico_id: from.id,
          tipo,
          descripcion,
        })
        .select('id')
        .single();

      await sendMessage(
        chatId,
        `✅ Publicado en el <b>Muro Privado B2B</b> (<b>#${nuevo?.id}</b>).\n` +
          `Vigente por 24 horas en orden FIFO.\n` +
          `🌐 https://reparadora.vercel.app/tecnicos`
      );

      // Notificar por privado a los demás técnicos certificados (fuera del ojo de clientes)
      const { data: otrosTecs } = await supabase
        .from('tecnicos')
        .select('telegram_id')
        .eq('certificado', true)
        .neq('telegram_id', from.id);

      const icono = iconosB2B[tipo] || '📢';
      const alerta =
        `${icono} <b>Alerta Red Técnica B2B (#${nuevo?.id})</b>\n` +
        `Tipo: <b>${tipo.toUpperCase()}</b>\n` +
        `Colega: <b>${from.first_name}</b>\n` +
        `Detalle: ${descripcion}\n\n` +
        `Responde en el muro: https://reparadora.vercel.app/tecnicos o usa /muro.`;

      for (const tec of otrosTecs || []) {
        await sendMessage(tec.telegram_id, alerta);
      }

      return NextResponse.json({ ok: true });
    }

    // 4. Recepción de ubicación GPS nativa de Telegram
    if (message.location) {
      const { latitude, longitude } = message.location;

      await supabase
        .from('usuarios')
        .update({ lat: latitude, lng: longitude })
        .eq('telegram_id', from.id);

      const { data: ultimaSol } = await supabase
        .from('solicitudes')
        .select('id, electrodomestico')
        .eq('usuario_id', from.id)
        .order('creado_en', { ascending: false })
        .limit(1)
        .single();

      if (ultimaSol) {
        await supabase
          .from('solicitudes')
          .update({ lat: latitude, lng: longitude })
          .eq('id', ultimaSol.id);
      }

      const { data: tecnicos } = await supabase.rpc('buscar_tecnicos_cercanos', {
        user_lat: latitude,
        user_lng: longitude,
        esp_filtro: ultimaSol?.electrodomestico || null,
      });

      if (!tecnicos || tecnicos.length === 0) {
        await sendMessage(
          chatId,
          'No encontré técnicos certificados cerca para esa especialidad. Intenta de nuevo en unos minutos.'
        );
        return NextResponse.json({ ok: true });
      }

      let respuesta = `<b>Técnicos certificados más cercanos a ti:</b>\n\n`;
      for (const t of tecnicos) {
        respuesta +=
          `<b>${t.nombre}</b> (${t.distancia_km} km)\n` +
          `Avales: ${t.avales_count} | Rating: ⭐ ${t.rating}\n` +
          `Tel: ${t.telefono || 'Vía Telegram'}\n\n`;
      }

      await sendMessage(chatId, respuesta, {
        reply_markup: { remove_keyboard: true },
      });
      return NextResponse.json({ ok: true });
    }

    // 4.5 Detección de calificaciones: ej. "Aníbal servicio 5 estrellas" o "Carlos 4 estrellas"
    const matchEstrellas = text.match(/\b([1-5])\s*estrella/i);
    if (matchEstrellas) {
      const estrellas = parseInt(matchEstrellas[1], 10);

      const { data: listaTecs } = await supabase
        .from('tecnicos')
        .select('telegram_id, rating, usuarios(nombre)');

      const textoNorm = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const tecnicoEncontrado = (listaTecs || []).find((t: any) => {
        const nombreRaw = t.usuarios?.nombre || '';
        const primerNombre = nombreRaw.split(' ')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        return primerNombre.length >= 3 && textoNorm.includes(primerNombre);
      });

      if (tecnicoEncontrado) {
        await supabase.from('calificaciones').insert({
          tecnico_telegram_id: tecnicoEncontrado.telegram_id,
          cliente_telegram_id: from.id,
          estrellas,
          comentario: text,
        });

        const { data: actualizado } = await supabase
          .from('tecnicos')
          .select('rating')
          .eq('telegram_id', tecnicoEncontrado.telegram_id)
          .single();

        await sendMessage(
          chatId,
          `⭐ ¡Gracias! Registraste <b>${estrellas} estrella(s)</b> para <b>${(tecnicoEncontrado as any).usuarios.nombre}</b>.\n` +
            `Nuevo promedio: <b>${actualizado?.rating ?? estrellas}/5</b>`
        );
        return NextResponse.json({ ok: true });
      }
    }

    // 5. Texto libre: Diagnóstico con IA y solicitud de ubicación
    if (text.length > 5) {
      const diag = await clasificarFallaConIA(text);

      await supabase.from('solicitudes').insert({
        usuario_id: from.id,
        tipo: 'cliente_reparacion',
        electrodomestico: diag.electrodomestico,
        descripcion: text,
        diagnostico_ia: diag,
        urgencia: diag.urgencia,
      });

      await sendMessage(
        chatId,
        `<b>Diagnóstico preliminar IA</b>\n` +
          `Equipo: <b>${diag.electrodomestico}</b>\n` +
          `Posible falla: ${diag.posible_falla}\n` +
          `Urgencia: <b>${diag.urgencia}</b>\n\n` +
          `Toca el botón de abajo para enviarme tu ubicación y mostrarte a los técnicos certificados más cercanos.`,
        {
          reply_markup: {
            keyboard: [[{ text: 'Compartir mi ubicación', request_location: true }]],
            resize_keyboard: true,
            one_time_keyboard: true,
          },
        }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Error en webhook Telegram:', err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}