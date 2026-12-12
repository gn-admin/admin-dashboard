/**
 * Visor público: generación de archivos .ics para eventos.
 * Sin DOM ni red. Ejecutar: npm test (node --test tests/*.test.js)
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Publico = require('../src/js/publico.js');

describe('Publico._icsEvento: evento de todo el día', () => {
  it('genera DTSTART y DTEND de fecha con fin exclusivo', () => {
    const ev = {
      startDate: '2026-06-10',
      endDate: '2026-06-12',
      allDay: true,
      timezone: 'Europe/Madrid'
    };
    const ics = Publico._icsEvento(ev, 'Jornada de adopción');
    assert.match(ics, /BEGIN:VCALENDAR\r\n/);
    assert.match(ics, /DTSTART;VALUE=DATE:20260610\r\n/);
    assert.match(ics, /DTEND;VALUE=DATE:20260613\r\n/);
    assert.doesNotMatch(ics, /TZID=/);
    assert.ok(!ics.includes('\n') || ics.includes('\r\n'));
  });
});

describe('Publico._icsEvento: evento con horas', () => {
  it('genera DTSTART y DTEND con TZID y hora', () => {
    const ev = {
      startDate: '2026-06-10',
      endDate: '2026-06-10',
      startTime: '10:00',
      endTime: '13:00',
      timezone: 'Europe/Madrid'
    };
    const ics = Publico._icsEvento(ev, 'Charla informativa');
    assert.match(ics, /DTSTART;TZID=Europe\/Madrid:20260610T100000\r\n/);
    assert.match(ics, /DTEND;TZID=Europe\/Madrid:20260610T130000\r\n/);
  });
});

describe('Publico._icsEvento: evento con varias sesiones', () => {
  it('genera un VEVENT por sesión con sus fechas y horas', () => {
    const ev = {
      startDate: '2026-06-01',
      timezone: 'Europe/Madrid',
      sessions: [
        { startDate: '2026-06-10', startTime: '09:00', endTime: '11:00' },
        { startDate: '2026-06-11', allDay: true }
      ]
    };
    const ics = Publico._icsEvento(ev, 'Curso de voluntariado');
    assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
    assert.match(ics, /DTSTART;TZID=Europe\/Madrid:20260610T090000\r\n/);
    assert.match(ics, /DTEND;TZID=Europe\/Madrid:20260610T110000\r\n/);
    assert.match(ics, /DTSTART;VALUE=DATE:20260611\r\n/);
    assert.match(ics, /DTEND;VALUE=DATE:20260612\r\n/);
  });
});

describe('Publico._icsEvento: entrada no válida', () => {
  it('devuelve cadena vacía si no hay fecha de inicio', () => {
    assert.equal(Publico._icsEvento({}, 'Evento'), '');
    assert.equal(Publico._icsEvento(null, 'Evento'), '');
  });
});