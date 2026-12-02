/* =====================================================================
   CALENDARIO DE ADVIENTO
   =====================================================================
   Este archivo lo editas TÚ directamente en GitHub:
     1. Abre este archivo y pulsa el lápiz ✏️ (arriba a la derecha).
     2. Cambia los textos y premios de cada día.
     3. Pulsa "Commit changes". Vercel publica el cambio en un minuto.

   CÓMO FUNCIONA:
     - Hay una puertita por día, del 1 al 24 de diciembre.
     - Cada puerta solo se abre a partir de su fecha. Si un día se le
       olvida, la puede abrir después (hasta el 31 de diciembre).
     - La pestaña 🎄 Adviento solo aparece en diciembre del año de abajo.

   CADA DÍA LLEVA:
     dia      -> número del día (1 a 24)
     emoji    -> el dibujito que sale al abrir la puerta
     titulo   -> título corto
     mensaje  -> tu notita para ese día
     cancion  -> (opcional) { titulo, artista, url } para una tarjeta de canción.
     premio   -> (opcional) qué gana al abrir la puerta. Tres opciones:
                   { tipo: 'tickets', cantidad: 2 }
                   { tipo: 'cupon', emoji: '🍪', titulo: 'Vale por…', nota: 'Letra pequeña' }
                   (sin premio: borra la línea del premio y deja solo la nota)

   REGLAS (las mismas de siempre):
     - Los textos van entre comillas simples '...'. Si llevan apóstrofo, usa "...".
     - Cada día va entre llaves { } y termina con una coma.
     - No borres el corchete [ del inicio ni el ]; del final.

   Los textos de abajo son de EJEMPLO: cámbialos por los tuyos.
   ===================================================================== */

export const ADVIENTO = {
  anio: 2026,

  dias: [
    { dia: 1, emoji: '🎵', titulo: 'Para ti, Mati',
      mensaje: 'Hola guapo, te amo muchísimo. Te explico la dinámica, cada día vas a tener una puertita de estas por abrir, van a tener diferentes cosas como notitas, canciones, fotos o a veces sorpresas físicas como detallitos pequeños. Espero que lo disfrutes, te amo mucho mi vida y gracias por estar acá, me haces extremadamente feliz mati.',
      cancion: { titulo: 'Falling Like The Stars', artista: 'James Arthur', url: 'https://open.spotify.com/intl-es/track/395KzBy0bkb57dEvg6cfzJ?si=a7c0739f1dce425f' },
      premio: { tipo: 'tickets', cantidad: 2 } },

    { dia: 2, emoji: '☕', titulo: 'Cafecito virtual',
      mensaje: 'Hoy te invito un café imaginario. El de verdad te lo debo cuando nos veamos.' },

    { dia: 3, emoji: '♟️', titulo: 'Jugada del día',
      mensaje: 'Si hoy un tema se te pone difícil, piensa como en ajedrez: una jugada a la vez.',
      premio: { tipo: 'tickets', cantidad: 1 } },

    { dia: 4, emoji: '🐸', titulo: 'Grogu aprueba',
      mensaje: 'Grogu dice que estudiaste muy bien esta semana. Y Grogu nunca miente.' },

    { dia: 5, emoji: '🎵', titulo: 'Canción del día',
      mensaje: 'Pon nuestra canción mientras estudias hoy. Es una orden con cariño.',
      premio: { tipo: 'tickets', cantidad: 1 } },

    { dia: 6, emoji: '🍪', titulo: 'Cupón sorpresa',
      mensaje: 'Primer cupón del calendario. Ya está guardado en «Mis cupones».',
      premio: { tipo: 'cupon', emoji: '🍪', titulo: 'Vale por galletas navideñas hechas por mí', nota: 'Puede que salgan un poco quemadas. Igual cuentan.' } },

    { dia: 7, emoji: '💙', titulo: 'Recordatorio',
      mensaje: 'Eres mi persona favorita. Solo quería que lo leyeras hoy.' },

    { dia: 8, emoji: '🧠', titulo: 'Cerebro de ingeniero',
      mensaje: 'Hoy toca un pomodoro extra para el tema que más te cuesta. Tú puedes, cosi.',
      premio: { tipo: 'tickets', cantidad: 2 } },

    { dia: 9, emoji: '📸', titulo: 'Misión secreta',
      mensaje: 'Mándame una foto de tu escritorio ahorita mismo. Quiero ver dónde trabaja mi ingeniero.' },

    { dia: 10, emoji: '🌙', titulo: 'Descansa',
      mensaje: 'Hoy no te desveles. Dormir también es estudiar (lo dice la ciencia, búscalo).',
      premio: { tipo: 'tickets', cantidad: 1 } },

    { dia: 11, emoji: '🍫', titulo: 'Antojito',
      mensaje: 'Si terminas tus pomodoros de hoy, te mereces algo dulce. Y yo te lo voy a recordar.' },

    { dia: 12, emoji: '🎬', titulo: 'Cupón de cine',
      mensaje: 'Ya vamos a la mitad del calendario. Esto se celebra con peli.',
      premio: { tipo: 'cupon', emoji: '🎬', titulo: 'Vale por una peli navideña juntos', nota: 'Tú escoges la peli, yo llevo las palomitas.' } },

    { dia: 13, emoji: '✨', titulo: 'Dato curioso',
      mensaje: 'Dato curioso: llevas 13 días abriendo puertitas. Y yo llevo más que eso pensando en ti.' },

    { dia: 14, emoji: '🎟️', titulo: 'Lluvia de tickets',
      mensaje: 'Hoy toca premio gordo de tickets. Gástalos bien.',
      premio: { tipo: 'tickets', cantidad: 3 } },

    { dia: 15, emoji: '🧣', titulo: 'Abrígate',
      mensaje: 'Hace frío. Ponte un suéter y piensa que es un abrazo mío.' },

    { dia: 16, emoji: '📞', titulo: 'Llamada',
      mensaje: 'Hoy en la noche me llamas y me cuentas qué estudiaste. Quiero oírte explicar.',
      premio: { tipo: 'tickets', cantidad: 1 } },

    { dia: 17, emoji: '🍕', titulo: 'Antojo compartido',
      mensaje: 'Estaba pensando en la próxima vez que comamos juntos. Ya quiero.' },

    { dia: 18, emoji: '💆', titulo: 'Cupón de mimos',
      mensaje: 'Tanto estudio cansa la espalda. Esto lo arregla.',
      premio: { tipo: 'cupon', emoji: '💆', titulo: 'Vale por un masaje de espalda extra largo', nota: 'Válido la próxima vez que nos veamos. Sin límite de tiempo.' } },

    { dia: 19, emoji: '🏆', titulo: 'Orgullo',
      mensaje: 'Estoy muy orgullosa de todo lo que has logrado este año.',
      premio: { tipo: 'tickets', cantidad: 2 } },

    { dia: 20, emoji: '🎁', titulo: 'Casi, casi',
      mensaje: 'Faltan pocos días para Navidad. ¿Ya sabes qué me vas a regalar? (Es broma… o no).' },

    { dia: 21, emoji: '❄️', titulo: 'Solsticio',
      mensaje: 'Hoy es la noche más larga del año. Perfecta para una llamada larga conmigo.',
      premio: { tipo: 'tickets', cantidad: 1 } },

    { dia: 22, emoji: '🍪', titulo: 'Snack de estudio',
      mensaje: 'Prepárate tu snack favorito y haz un último pomodoro fuerte antes de las fiestas.' },

    { dia: 23, emoji: '⭐', titulo: 'Víspera de la víspera',
      mensaje: 'Mañana es Nochebuena. Hoy te toca descansar un poquito más.',
      premio: { tipo: 'tickets', cantidad: 2 } },

    { dia: 24, emoji: '💝', titulo: '¡Feliz Nochebuena!',
      mensaje: 'Última puertita. Gracias por estudiar tanto y por quererme tan bonito. Feliz Navidad, mi vida.',
      premio: { tipo: 'cupon', emoji: '💝', titulo: 'El Favor Absoluto de Navidad', nota: 'Úsalo cuando quieras, para lo que quieras. Sin preguntas.' } },
  ],
};
