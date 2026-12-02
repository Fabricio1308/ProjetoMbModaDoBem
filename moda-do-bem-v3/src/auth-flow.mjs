
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { AppError, assert, passwordField } from './domain.mjs';

const flowLifetime = 1_200;
const cooldown = 60;
const maximumSends = 4;

export function matchingPassword(form) {
  const value = passwordField(form.password);
  if (value !== form.password_confirmation) {
    throw Object.assign(new AppError('As senhas precisam ser iguais.', 400), { field: 'password_confirmation' });
  }
  return value;
}

export function maskEmail(address) {
  const [local, domain] = address.split('@');
  return local.slice(0, 1) + '•••@' + domain;
}

export function authFlow(secret, digits = 6, clock = Date.now) {
  if (!secret) return null;
  const key = Buffer.from(secret, 'base64url');
  assert(/^[A-Za-z0-9_-]{43}$/.test(secret) && key.length === 32 && key.toString('base64url') === secret, 'Configuração do fluxo de autenticação inválida.', 503);
  assert(Number.isInteger(digits) && digits >= 6 && digits <= 10, 'Tamanho do código de autenticação inválido.', 503);
  const time = () => Math.floor(clock() / 1000);

  function seal(data, csrf) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('moda-auth-v1:' + csrf));
    return Buffer.concat([iv, cipher.update(JSON.stringify(data)), cipher.final(), cipher.getAuthTag()]).toString('base64url');
  }

  function open(value, csrf) {
    if (!value || !/^[A-Za-z0-9_-]{39,1024}$/.test(value)) return null;
    try {
      const bytes = Buffer.from(value, 'base64url');
      const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
      decipher.setAAD(Buffer.from('moda-auth-v1:' + csrf));
      decipher.setAuthTag(bytes.subarray(-16));
      const data = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString());
      return Number.isInteger(data.until) && data.until > time() ? data : null;
    } catch {
      return null;
    }
  }

  return {
    digits, seal, open,
    begin(kind, email, donate) {
      const now = time();
      return { kind, email, donate: Boolean(donate), until: now + flowLifetime, retry: now + cooldown, sends: 1 };
    },
    wait(state) { return Math.max(0, state.retry - time()); },
    next(state) {
      assert(state.sends < maximumSends, 'Você atingiu o limite desta solicitação. Aguarde e inicie novamente.', 429);
      assert(state.retry <= time(), 'Aguarde a contagem para solicitar outro código.', 429);
      return { ...state, retry: time() + cooldown, sends: state.sends + 1 };
    },
    code(value) {
      const code = typeof value === 'string' ? value.trim() : '';
      assert(code.length === digits && /^[0-9]+$/.test(code), 'Digite os ' + digits + ' números do código.', 400);
      return code;
    },
    reset(proof) { return { kind: 'reset', proof, until: time() + 600 }; }
  };
}
