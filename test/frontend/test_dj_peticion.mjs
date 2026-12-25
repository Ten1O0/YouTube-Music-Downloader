/**
 * Qué entiende el DJ (plan 32, fase 2): lo que sacan las reglas sin preguntar a
 * nadie, y lo que se queda de lo que contesta el modelo.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { juntar, leerPeticion, limpiarHabla, mismoNombre, seguirCon, sinRelleno } from '../../frontend/src/features/dj/peticion.js';
import { PETICIONES } from '../../frontend/src/features/dj/peticiones.js';

const TUYO = {
    artistas: ['Estopa', 'Izal', 'Rosalía', 'Los Suaves', 'Ana', 'C. Tangana'],
    canciones: ['La raja de tu falda', 'Copacabana', 'Bien'],
    listas: ['Gimnasio', 'Para el coche', 'Techno 2026', 'Canciones de papá'],
};
const NEUTRO = { accion: 'poner', estilo: '', cancion: '', artistas: [], lista: '', fuente: 'cualquiera', energia: 'igual', evitar: [], nuevas: false, olvidadas: false };
const leer = (t) => leerPeticion(t, TUYO);
const FICHA = { accion: 'poner', estilo: '', cancion: '', artistas: [], evitar: [] };
const con = (t, ficha) => juntar(leer(t), ficha && { ...FICHA, ...ficha });

describe('lo que se dice sin querer decir nada', () => {
    for (const [dicho, queda] of [
        ['Oye, DJ, pon algo de pon algo de no sé temas tristes', 'pon algo de temas tristes'],
        ['oye DJ, no sé, techno del rollo y demás', 'techno'],
        ['Pon Nicone, Nicone y las vainas del estilo.', 'Pon Nicone'],
        ['no sé', 'no sé'],
        ['O Dj pon algo de tecno', 'pon algo de tecno'],
        ['baby Jake, no sé, jazz', 'jazz'],
        ['Lady Jake,, no sé, jazz', 'jazz'],
        ['VJ, eh, pon jazz', 'pon jazz'],
        ['Hoy tengo ganas de rock', 'Hoy tengo ganas de rock'],
    ]) test(`«${dicho}»`, () => assert.equal(limpiarHabla(dicho), queda));

    test('las tildes y las mayúsculas del resto se respetan', () => {
        assert.equal(limpiarHabla('eh, La Canción Más Triste, por favor'), 'La Canción Más Triste');
        assert.equal(sinRelleno('ponme algo de música electrónica'), 'electrónica');
        assert.equal(sinRelleno('lo-fi para estudiar'), 'lo-fi para estudiar');
    });
});

describe('con las reglas basta', () => {
    const casos = [
        ['ponme algo más tranquilo', { energia: 'baja' }],
        ['con más caña!', { energia: 'alta' }],
        ['something calmer', { energia: 'baja' }],
        ['etwas neues', { nuevas: true }],
        ['来点新歌', { nuevas: true }],
        ['solo las mías', { fuente: 'mias' }],
        ['solo las que tengo descargadas', { fuente: 'descargadas' }],
        ['algo que pueda oír sin conexión', { fuente: 'descargadas' }],
        ['mis canciones favoritas', { fuente: 'favoritas' }],
        ['meine Lieblingslieder', { fuente: 'favoritas' }],
        ['Quiero escuchar a ROSALIA', { artistas: ['Rosalía'] }],
        ['los suaves', { artistas: ['Los Suaves'] }],
        ['pon la raja de tu falda', { cancion: 'La raja de tu falda' }],
        ['ponme la de gimnasio', { lista: 'Gimnasio' }],
        ['la lista del coche', { lista: 'Para el coche' }],
        ['techno de mi playlist', { lista: 'Techno 2026' }],
        ['más como esta', { accion: 'mas_como_esta' }],
        ['me encanta, sigue por ahí', { accion: 'mas_como_esta' }],
        ['more like this', { accion: 'mas_como_esta' }],
        ['sorpréndeme', { accion: 'cambiar_estilo' }],
        ['recomiéndame tú algo, lo que tú quieras, te lo dejo en tus manos', { accion: 'cambiar_estilo' }],
        ['temas tristes de ruptura', { estilo: 'tristes de ruptura', energia: 'baja' }],
        ['¿cuánto es doce por nueve?', { accion: 'no_musical' }],
        ['llama a mi madre', { accion: 'no_musical' }],
        ['que no suene Bad Bunny', { accion: 'cambiar_estilo', evitar: ['Bad Bunny'] }],
        ['nada de Maluma ni de reguetón', { accion: 'cambiar_estilo', evitar: ['Maluma', 'reguetón'] }],
    ];
    for (const [texto, esperado] of casos) {
        test(`«${texto}»`, () => {
            const l = leer(texto);
            assert.equal(l.resto, '', 'no debería hacer falta el modelo');
            assert.deepEqual(l.plan, { ...NEUTRO, ...esperado });
        });
    }

    test('los botones de un toque se entienden como lo que dicen, sin modelo', () => {
        const esperado = { tranquilo: { energia: 'baja' }, cana: { energia: 'alta' }, descubrir: { nuevas: true }, favoritas: { fuente: 'favoritas' }, soloMias: { fuente: 'mias' } };
        for (const [k, texto] of Object.entries(PETICIONES)) {
            assert.equal(leer(texto).resto, '', k);
            assert.deepEqual(leer(texto).plan, { ...NEUTRO, ...esperado[k] }, k);
        }
    });

    test('vacía o solo signos: nada', () => {
        assert.equal(leer('  ¿? '), null);
        assert.equal(leer(''), null);
        assert.equal(leer(undefined), null);
    });

    test('un nombre corto no aparece dentro de otra palabra, ni «Bien» es siempre la canción', () => {
        assert.deepEqual(leer('para mañana').plan.artistas, []);
        assert.equal(leer('ponme algo que suene bien').plan.cancion, '');
    });
});

describe('lo que se le pregunta al modelo', () => {
    test('la frase sin la fuente ni la lista, que ya se saben, y nunca los nombres de tus listas', () => {
        const l = leer('Oye DJ, algo de rumba de lo que tengo guardado');
        assert.equal(l.plan.fuente, 'mias');
        assert.equal(l.pregunta, 'algo de rumba');
        assert.doesNotMatch(JSON.stringify([l.pregunta, l.pistas]), /Gimnasio|papá/);
    });

    test('lo mal oído llega con una pista: «esto pa» suena como Estopa', () => {
        assert.deepEqual(leer('ponme canciones de esto pa').pistas, [{ tipo: 'artista', nombre: 'Estopa' }]);
        assert.ok(mismoNombre('Nikone', 'Nicone'));
        assert.ok(!mismoNombre('Izan', 'Izal'), 'los cortos, exactos');
    });
});

describe('lo que se acepta de lo que contesta', () => {
    test('una canción con su artista', () => {
        const p = con('el tema ese de Bailando de Enrique Iglesias', { cancion: 'Bailando', artistas: ['Enrique Iglesias'] });
        assert.deepEqual([p.cancion, p.artistas], ['Bailando', ['Enrique Iglesias']]);
    });

    test('nada que no se haya dicho: ni artistas, ni canciones, ni medio estilo', () => {
        const p = con('cumbia colombiana de la buena', { estilo: 'cumbia colombiana, tropical, 90s', cancion: 'La Buena', artistas: ['Carlos Vives'], evitar: ['vallenato'] });
        assert.deepEqual([p.estilo, p.cancion, p.artistas, p.evitar], ['cumbia colombiana', '', [], []]);
    });

    test('un estilo sacado de otra parte se cambia por lo que se dijo', () => {
        assert.equal(con('ponme zarzuela', { estilo: 'rock español' }).estilo, 'zarzuela');
    });

    test('lo que suena como algo tuyo vale aunque se oyera mal', () => {
        assert.deepEqual(con('ponme canciones de esto pa', { artistas: ['Estopa'] }).artistas, ['Estopa']);
    });

    test('un género no es un artista, y a quien no se quiere no se pone', () => {
        assert.deepEqual(con('algo de tecno', { estilo: 'tecno', artistas: ['Tecno'] }).artistas, []);
        assert.deepEqual(con('pop, quita a Shakira', { estilo: 'pop', artistas: ['Shakira'] }).artistas, []);
        assert.deepEqual(con('pop, quita a Shakira', { estilo: 'pop', artistas: ['Shakira'] }).evitar, ['Shakira']);
    });

    test('«algo como X» es de alguien, aunque lo apunte como estilo', () => {
        const p = con('algo como Extremoduro pero más movido', { estilo: 'Extremoduro' });
        assert.deepEqual([p.artistas, p.estilo, p.energia], [['Extremoduro'], '', 'alta']);
    });

    test('sin modelo, se busca la frase como se dijo', () => {
        assert.equal(con('ponme rock de los 90').estilo, 'rock de los 90');
        assert.equal(con('new york').estilo, 'new york');
        assert.deepEqual(con('algo de Izal en acústico').artistas, ['Izal']);
    });
});

describe('seguir con lo de antes', () => {
    const rock = { ...NEUTRO, estilo: 'rock' };
    test('«pero más movido» y «y de los 90» cambian lo pedido, no lo tiran', () => {
        const movido = leer('pero más movido');
        assert.ok(movido.sigue);
        assert.deepEqual(seguirCon(rock, movido.plan), { ...rock, energia: 'alta' });
        assert.equal(seguirCon(rock, { ...NEUTRO, estilo: 'de los 90' }).estilo, 'rock de los 90');
    });
    test('con un artista nuevo, o sin nada antes, es otra petición', () => {
        const p = { ...NEUTRO, artistas: ['Izal'] };
        assert.equal(seguirCon(rock, p), p);
        assert.equal(seguirCon(null, p), p);
    });
});
