import { describe, expect, it } from 'vitest';
import { createLogger, loggerConfigFromEnv, serializeError, withoutSqlParams } from './logger.ts';

describe('loggerConfigFromEnv', () => {
  it('par défaut : niveau info, lisible en développement, JSON en production', () => {
    expect(loggerConfigFromEnv({})).toEqual({ level: 'info', format: 'pretty' });
    expect(loggerConfigFromEnv({ NODE_ENV: 'production' })).toEqual({
      level: 'info',
      format: 'json',
    });
  });

  it('lit LOG_LEVEL et LOG_FORMAT', () => {
    expect(loggerConfigFromEnv({ LOG_LEVEL: 'DEBUG', LOG_FORMAT: 'json' })).toEqual({
      level: 'debug',
      format: 'json',
    });
  });

  it('refuse une valeur inconnue avec un message qui liste les valeurs possibles', () => {
    expect(() => loggerConfigFromEnv({ LOG_LEVEL: 'verbose' })).toThrow(
      'LOG_LEVEL must be one of fatal, error, warn, info, debug, trace, silent, got "verbose"',
    );
    expect(() => loggerConfigFromEnv({ LOG_FORMAT: 'xml' })).toThrow('LOG_FORMAT');
  });
});

describe('données sensibles', () => {
  it('masque mots de passe et jetons dans ce qui est journalisé', () => {
    const lines: string[] = [];
    const logger = createLogger(
      { level: 'info', format: 'json' },
      { write: (l) => void lines.push(l) },
    );

    logger.info({ password: 'hunter2', body: { password: 'hunter2', token: 'abc' } }, 'login');

    expect(lines.join('')).not.toMatch(/hunter2|abc/);
    expect(JSON.parse(lines[0]!)).toMatchObject({
      password: '[redacted]',
      body: { password: '[redacted]', token: '[redacted]' },
    });
  });

  it('retire les valeurs d’une requête SQL d’une erreur, cause comprise', () => {
    const cause = new Error('Failed query: select 1\nparams: ana@example.com,hash');
    const error = Object.assign(
      new Error('Failed query: select * from app_user where email = $1\nparams: ana@example.com', {
        cause,
      }),
      { params: ['ana@example.com'] },
    );

    const serialized = serializeError(error);

    expect(JSON.stringify(serialized)).not.toContain('ana@example.com');
    expect(serialized).toMatchObject({
      message: 'Failed query: select * from app_user where email = $1',
      params: '[redacted]',
    });
  });

  it('laisse intact un message sans requête SQL', () => {
    expect(withoutSqlParams('Connection refused')).toBe('Connection refused');
  });
});
