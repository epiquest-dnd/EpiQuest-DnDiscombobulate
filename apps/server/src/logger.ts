import {
  pino,
  stdSerializers,
  type DestinationStream,
  type Logger,
  type LoggerOptions,
} from 'pino';

// Logger structuré du serveur (issue #25) : pino.
// - Développement : lignes lisibles et colorées (pino-pretty).
// - Production : une ligne JSON par événement, lue par `docker compose logs`.
// Niveau et format : LOG_LEVEL et LOG_FORMAT (.env.example).

export type { Logger };

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
export type LogFormat = 'pretty' | 'json';

export type LoggerConfig = { level: LogLevel; format: LogFormat };

// Jamais de secret dans les journaux, même au niveau debug.
const REDACT = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  '*.password',
  'token',
  '*.token',
];

// Une erreur de requête SQL (DrizzleQueryError) recopie les valeurs envoyées à la base dans son
// message et dans `params` : e-mail, hash de mot de passe, jeton… On garde la requête, pas les valeurs.
const SQL_PARAMS = /\nparams: [^\n]*/g;

/** Retire les valeurs d'une requête SQL d'un texte d'erreur. */
export function withoutSqlParams(text: string) {
  return text.replace(SQL_PARAMS, '');
}

/** Sérialiseur d'erreur : celui de pino, sans les valeurs des requêtes SQL (cause comprise). */
export function serializeError(err: Error) {
  // pino-http transmet parfois une erreur déjà sérialisée : on ne la resérialise pas (son type serait perdu).
  const serialized =
    err instanceof Error
      ? (stdSerializers.err(err) as unknown as Record<string, unknown>)
      : { ...(err as Record<string, unknown>) };
  const scrub = (value: Record<string, unknown>) => {
    for (const key of ['message', 'stack'] as const) {
      if (typeof value[key] === 'string') {
        value[key] = withoutSqlParams(value[key]);
      }
    }
    if ('params' in value) {
      value.params = '[redacted]';
    }
  };
  scrub(serialized);
  if (serialized.cause && typeof serialized.cause === 'object') {
    scrub(serialized.cause as Record<string, unknown>);
  }
  return serialized;
}

/** `destination` : flux de sortie au format json (tests) ; la sortie standard par défaut. */
export function createLogger(
  { level, format }: LoggerConfig,
  destination?: DestinationStream,
): Logger {
  const options: LoggerOptions = {
    level,
    redact: { paths: REDACT, censor: '[redacted]' },
    serializers: { err: serializeError },
  };
  if (format === 'pretty') {
    options.transport = {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:HH:MM:ss',
        // Une ligne par requête : méthode, URL, statut et durée sont déjà dans le message.
        ignore: 'pid,hostname,req,res,responseTime',
        messageFormat: '{msg}{if req.id} [{req.id}]{end}',
      },
    };
  }
  return destination && format === 'json' ? pino(options, destination) : pino(options);
}

/** Logger muet, par défaut dans les tests. */
export const silentLogger: Logger = pino({ level: 'silent' });

/** Lit LOG_LEVEL et LOG_FORMAT ; une valeur inconnue est une erreur explicite au démarrage. */
export function loggerConfigFromEnv(env: NodeJS.ProcessEnv = process.env): LoggerConfig {
  const level = (env.LOG_LEVEL ?? 'info').toLowerCase();
  if (!LOG_LEVELS.includes(level as LogLevel)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got "${env.LOG_LEVEL}"`);
  }
  const format = env.LOG_FORMAT ?? (env.NODE_ENV === 'production' ? 'json' : 'pretty');
  if (format !== 'pretty' && format !== 'json') {
    throw new Error(`LOG_FORMAT must be "pretty" or "json", got "${format}"`);
  }
  return { level: level as LogLevel, format };
}
