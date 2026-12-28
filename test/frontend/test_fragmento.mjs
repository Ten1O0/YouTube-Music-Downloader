// La muestra de Apple Music (plan 42): solo vale si es la misma canción
import assert from 'node:assert/strict';
import test from 'node:test';
import { elegirFragmento } from '../../frontend/src/features/nube/fragmento.js';

const apple = (trackName, artistName, segundos, n = 'x') => ({ trackName, artistName, trackTimeMillis: segundos * 1000, previewUrl: `https://audio-ssl.itunes.apple.com/${n}.m4a` });
const url = (n) => `https://audio-ssl.itunes.apple.com/${n}.m4a`;

test('salta el directo y el remix, y se queda con la original', () => {
    const resultados = [apple('Radioactive (Live in Vegas)', 'Imagine Dragons', 328, 'vivo'), apple('Radioactive (Remix)', 'Imagine Dragons', 187, 'remix'), apple('Radioactive', 'Imagine Dragons', 187, 'buena')];
    assert.equal(elegirFragmento({ title: 'Imagine Dragons - Radioactive', channel: 'ImagineDragonsVEVO', duration: 187 }, resultados), url('buena'));
});

test('un vídeo oficial más largo que la canción también vale', () => {
    assert.equal(elegirFragmento({ title: 'Rema, Selena Gomez - Calm Down (Official Music Video)', channel: 'RemaVEVO', duration: 270 }, [apple('Calm Down', 'Rema & Selena Gomez', 239, 'b')]), url('b'));
});

test('otra canción del mismo artista, la misma de otro o ninguna: no hay muestra', () => {
    const cancion = { track: 'Paradise', artist: 'Coldplay', duration: 278 };
    assert.equal(elegirFragmento(cancion, [apple('Yellow', 'Coldplay', 278)]), null);
    assert.equal(elegirFragmento(cancion, [apple('Paradise', 'George Ezra', 278)]), null);
    assert.equal(elegirFragmento(cancion, []), null);
    assert.equal(elegirFragmento({ track: 'Paradise' }, [apple('Paradise', 'Coldplay', 278)]), null, 'sin artista no se sabe');
});

test('solo suena desde los servidores de Apple', () => {
    assert.equal(elegirFragmento({ track: 'Paradise', artist: 'Coldplay', duration: 278 }, [{ ...apple('Paradise', 'Coldplay', 278), previewUrl: 'https://otro.example/a.m4a' }]), null);
});
