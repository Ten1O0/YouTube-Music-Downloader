/**
 * Aviso de cambio de dirección (música: music.dannarita.es → music.dannarita.com).
 *
 * Solo aparece en la web servida por la dirección antigua, que el VPS reenvía
 * al servidor nuevo hasta que se cierre (febrero de 2027). La APK no lo
 * necesita: guarda sus datos en el propio dispositivo y la versión nueva ya
 * apunta a la dirección nueva. En la dirección nueva no se muestra nunca.
 *
 * Qué se lleva cada quien: con cuenta, los datos vuelven al iniciar sesión;
 * sin cuenta, hay que exportar la copia en Ajustes e importarla allí, porque
 * el navegador guarda lo local por dirección.
 */

import { i18n, FALLBACK_LANG } from '../i18n/language-manager.js';
import './aviso-dominio.css';
import { CLAVE_CERRADO, DIRECCION_NUEVA, debeMostrarse } from './aviso-dominio-reglas.js';

/**
 * Los textos viven aquí y no en las tablas de idioma: el aviso se descarga solo
 * en la dirección antigua y desaparece en febrero de 2027; en las tablas
 * engordarían el arranque de todos (presupuesto de tamaño, plan 19, T16).
 */
const TEXTOS = {
    es: { titulo: 'Music Downloader cambia de dirección', cuerpo: 'Ahora es music.dannarita.com y esta dejará de funcionar en febrero de 2027. Con cuenta, tus datos te siguen al iniciar sesión; sin cuenta, exporta una copia en Ajustes e impórtala allí.', ir: 'Ir a la nueva dirección', luego: 'Más tarde' },
    en: { titulo: 'Music Downloader is changing address', cuerpo: 'It is now music.dannarita.com, and this one will stop working in February 2027. With an account, your data follows you when you sign in; without one, export a copy in Settings and import it there.', ir: 'Go to the new address', luego: 'Later' },
    fr: { titulo: 'Music Downloader change d’adresse', cuerpo: 'C’est désormais music.dannarita.com, et celle-ci cessera de fonctionner en février 2027. Avec un compte, tes données te suivent à la connexion ; sans compte, exporte une copie dans Réglages et importe-la là-bas.', ir: 'Aller à la nouvelle adresse', luego: 'Plus tard' },
    de: { titulo: 'Music Downloader zieht um', cuerpo: 'Die neue Adresse ist music.dannarita.com, diese hier funktioniert ab Februar 2027 nicht mehr. Mit Konto folgen dir deine Daten beim Anmelden; ohne Konto exportierst du in den Einstellungen eine Kopie und importierst sie dort.', ir: 'Zur neuen Adresse', luego: 'Später' },
    pt: { titulo: 'O Music Downloader muda de endereço', cuerpo: 'Agora é music.dannarita.com e este deixará de funcionar em fevereiro de 2027. Com conta, os teus dados seguem-te ao iniciar sessão; sem conta, exporta uma cópia nas Definições e importa-a lá.', ir: 'Ir para o novo endereço', luego: 'Mais tarde' },
    zh: { titulo: 'Music Downloader 更换了地址', cuerpo: '新地址是 music.dannarita.com，本地址将于 2027 年 2 月停止服务。有账号的话，登录后数据会跟着你；没有账号，请在设置中导出备份，再到新地址导入。', ir: '前往新地址', luego: '稍后' },
};

/** Los textos en el idioma de la app (el castellano si falta alguno). */
export function textosAviso(lang = i18n.currentLang) {
    return TEXTOS[lang] ?? TEXTOS[FALLBACK_LANG];
}

function leerCierre() {
    try { return localStorage.getItem(CLAVE_CERRADO); } catch { return null; }
}

function anotarCierre() {
    try { localStorage.setItem(CLAVE_CERRADO, String(Date.now())); } catch { /* sin almacenamiento: volverá a salir */ }
}

/** Pinta el aviso si procede. Devuelve el elemento, o null si no hacía falta. */
export function mostrarAvisoDominio({ hostname = location.hostname, nativa = false } = {}) {
    if (!globalThis.document?.body || document.getElementById('avisoDominio')) return null;
    if (!debeMostrarse({ hostname, nativa, cerradoEn: leerCierre() })) return null;

    const textos = textosAviso();
    const el = document.createElement('section');
    el.id = 'avisoDominio';
    el.className = 'aviso-dominio glass-thick';
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', textos.titulo);

    const texto = document.createElement('div');
    texto.className = 'aviso-dominio-texto';
    const titulo = document.createElement('strong');
    titulo.textContent = textos.titulo;
    const cuerpo = document.createElement('span');
    cuerpo.textContent = textos.cuerpo;
    texto.append(titulo, cuerpo);

    const acciones = document.createElement('div');
    acciones.className = 'aviso-dominio-acciones';
    const ir = document.createElement('a');
    ir.className = 'aviso-dominio-ir';
    ir.href = DIRECCION_NUEVA;
    ir.rel = 'noopener';
    ir.textContent = textos.ir;
    const luego = document.createElement('button');
    luego.type = 'button';
    luego.className = 'aviso-dominio-luego';
    luego.textContent = textos.luego;
    luego.addEventListener('click', () => { anotarCierre(); el.remove(); });
    acciones.append(ir, luego);

    el.append(texto, acciones);
    document.body.append(el);
    return el;
}
