import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');
// Levantar tsx en un proceso aparte tarda más en Windows y con la máquina
// ocupada (los tests corren en paralelo): 5 s, el límite por defecto, no alcanza.
const LENTO = 20_000;

/**
 * Corre env.ts en un proceso aparte, sin el .env del proyecto:
 * DOTENV_CONFIG_PATH apunta a un archivo que no existe. Así el resultado no
 * depende de lo que tenga tu .env.
 *
 * `undefined` borra la variable. En Windows, una variable con valor vacío no
 * llega al proceso hijo: «vacía» se vuelve «ausente», y antes dotenv la
 * rellenaba desde tu .env, el proceso terminaba con 0 y el test fallaba.
 */
const runEnv = (overrides: Record<string, string | undefined>) => {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DOTENV_CONFIG_PATH: path.join(ROOT, '.env.no-existe'),
  };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  return spawnSync(
    process.execPath,
    ['--import', 'tsx', 'src/platform/config/env.ts'],
    { cwd: ROOT, env, encoding: 'utf8' },
  );
};

describe('platform/config/env', () => {
  it.each([
    ['falta', undefined],
    ['está vacía', ''],
  ])(
    'termina con código 1 y nombra la variable si DATABASE_URL %s',
    (_caso, valor) => {
      const result = runEnv({ DATABASE_URL: valor });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('DATABASE_URL');
    },
    LENTO,
  );

  it(
    'nunca muestra el valor de la variable inválida',
    () => {
      const result = runEnv({
        DATABASE_URL: 'mysql://usuario:secreto@host/db',
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('DATABASE_URL');
      expect(result.stderr).not.toContain('secreto');
    },
    LENTO,
  );
});
