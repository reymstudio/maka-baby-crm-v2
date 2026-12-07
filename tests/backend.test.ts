import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  parsePriceInput,
  validateClientInput,
  validatePasswordPolicy,
  validateSaleInput,
} from '@/lib/validation';
import { getFriendlyFirebaseError } from '@/lib/firebase-errors';
import { verifyFirebaseJwtClaims } from '@/lib/session';
import {
  computeNextSaleSequence,
  normalizeClient,
  normalizeFirestoreDate,
  normalizeSale,
  normalizeUser,
} from '@/services/firebase.service';

function buildUnsignedJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature_placeholder`;
}

test('Fase 1 Backend — parsePriceInput evita multiplicación x100 con decimales y soporta miles COP', () => {
  assert.equal(parsePriceInput('15000.00'), 15000);
  assert.equal(parsePriceInput('15,000.00'), 15000);
  assert.equal(parsePriceInput('15.000,00'), 15000);
  assert.equal(parsePriceInput('15.000'), 15000);
  assert.equal(parsePriceInput('1.250.000'), 1250000);
  assert.equal(parsePriceInput('$ 45.000'), 45000);
  assert.equal(parsePriceInput('-5000'), 0);
  assert.equal(parsePriceInput(''), 0);
});

test('Fase 1 Backend — validateSaleInput protege invariantes financieros y fechas de pago', () => {
  const zeroSale = validateSaleInput({
    clientId: 'client-1',
    items: [{ id: '1', description: 'Cobija', quantity: 0, price: 20000 }],
  });
  assert.equal(zeroSale.ok, false);

  const blankDesc = validateSaleInput({
    clientId: 'client-1',
    items: [{ id: '1', description: '   ', quantity: 1, price: 20000 }],
  });
  assert.equal(blankDesc.ok, false);

  const excessiveDiscount = validateSaleInput({
    clientId: 'client-1',
    items: [{ id: '1', description: 'Cobija', quantity: 1, price: 20000 }],
    discount: 25000,
  });
  assert.equal(excessiveDiscount.ok, false);

  const paidWithoutDate = validateSaleInput({
    clientId: 'client-1',
    items: [{ id: '1', description: 'Cobija', quantity: 2, price: 30000 }],
    status: 'Pagado',
    paid: true,
    paymentDate: '',
  });
  assert.equal(paidWithoutDate.ok, false);

  const validPaidSale = validateSaleInput({
    clientId: 'client-1',
    items: [{ id: '1', description: '  Cobija térmica  ', quantity: 2, price: 30000 }],
    discount: 5000,
    status: 'Pagado',
    paid: true,
    paymentDate: '2026-12-07',
    notes: '  Entrega inmediata ',
  });
  assert.equal(validPaidSale.ok, true);
  if (validPaidSale.ok) {
    assert.equal(validPaidSale.data.subtotal, 60000);
    assert.equal(validPaidSale.data.discount, 5000);
    assert.equal(validPaidSale.data.grandTotal, 55000);
    assert.equal(validPaidSale.data.items[0]?.description, 'Cobija térmica');
    assert.equal(validPaidSale.data.notes, 'Entrega inmediata');
  }
});

test('Fase 1 Backend — validateClientInput y validatePasswordPolicy aplican reglas estrictas', () => {
  assert.notEqual(validatePasswordPolicy('123456'), null);
  assert.notEqual(validatePasswordPolicy('soloLetrasLargas'), null);
  assert.notEqual(validatePasswordPolicy('Segura2026'), null); // 10 caracteres: bajo el mínimo de 12
  assert.equal(validatePasswordPolicy('SeguraMaka2026'), null);

  const badPhone = validateClientInput({
    name: 'María',
    phone: '(30',
    createdAt: '2026-12-07T10:00:00.000Z',
  });
  assert.equal(badPhone.ok, false);

  const validClient = validateClientInput({
    name: '  María   Restrepo ',
    phone: '(300) 1234567',
    email: '  MARIA@CORREO.COM ',
    createdAt: '2026-12-07T10:00:00.000Z',
  });
  assert.equal(validClient.ok, true);
  if (validClient.ok) {
    assert.equal(validClient.data.name, 'María Restrepo');
    assert.equal(validClient.data.email, 'maria@correo.com');
  }
});

test('Fase 1 Backend — computeNextSaleSequence es monotónico incluso tras borrar última venta', () => {
  const initial = computeNextSaleSequence(null, ['2026-001', '2026-004'], 2026);
  assert.deepEqual(initial, { nextSeq: 5, saleNumber: '2026-005' });

  // Si 2026-005 se elimina físicamente, el contador monotónico en 5 debe emitir 2026-006 (nunca reutilizar 005)
  const afterDelete = computeNextSaleSequence(5, ['2026-001', '2026-004'], 2026);
  assert.deepEqual(afterDelete, { nextSeq: 6, saleNumber: '2026-006' });

  // Nuevo año arranca en 001
  const newYear = computeNextSaleSequence(null, ['2026-099'], 2027);
  assert.deepEqual(newYear, { nextSeq: 1, saleNumber: '2027-001' });
});

test('Fase 1 Backend — normalizadores no convierten fechas corruptas en HOY ni crashean con nulos', () => {
  assert.equal(normalizeFirestoreDate(null), '');
  assert.equal(normalizeFirestoreDate('fecha-invalida'), '');
  assert.equal(
    normalizeFirestoreDate({ seconds: 1735689600 }),
    '2025-01-01T00:00:00.000Z'
  );

  const dirtySale = normalizeSale('sale-x', { date: null, items: undefined, status: 'Cancelado', paid: true });
  assert.equal(dirtySale.date, '');
  assert.deepEqual(dirtySale.items, []);
  assert.equal(dirtySale.status, 'Cancelado');
  assert.equal(dirtySale.paid, false);

  const legacyGuest = normalizeUser('u-1', { role: 'Invitado', name: null });
  assert.equal(legacyGuest.role, 'Visita');
  assert.equal(legacyGuest.name, 'Usuario');

  const dirtyClient = normalizeClient('c-1', undefined);
  assert.equal(dirtyClient.name, '');
  assert.equal(dirtyClient.archived, false);
});

test('Fase 1 Backend — verifyFirebaseJwtClaims y getFriendlyFirebaseError blindan sesión y mensajes', () => {
  const now = 1_800_000_000;
  const validJwt = buildUnsignedJwt({
    sub: 'uid-123',
    aud: 'maka-project',
    iss: 'https://securetoken.google.com/maka-project',
    iat: now - 60,
    exp: now + 3600,
  });
  assert.equal(verifyFirebaseJwtClaims(validJwt, 'maka-project', now)?.sub, 'uid-123');
  assert.equal(verifyFirebaseJwtClaims(validJwt, 'otro-proyecto', now), null);
  assert.equal(verifyFirebaseJwtClaims(validJwt, 'maka-project', now + 5000), null);

  const msg = getFriendlyFirebaseError({
    code: 'auth/requires-recent-login',
    message: 'Firebase: Error (auth/requires-recent-login) internal details...',
  });
  assert.equal(msg.includes('Firebase:'), false);
  assert.equal(msg.includes('contraseña'), true);
});

test('Fase 1 Backend — firestore.rules versionado y sin firebase.config.ts hardcodeado', () => {
  const rootDir = process.cwd();
  assert.equal(fs.existsSync(path.join(rootDir, 'src/config/firebase.config.ts')), false);
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.equal(rules.includes("affectedKeys().hasOnly(['name', 'updatedAt'])"), true);
  assert.equal(rules.includes('data.grandTotal == data.subtotal - data.discount'), true);
  assert.equal(rules.includes('request.resource.data.lastSeq == resource.data.lastSeq + 1'), true);
});
